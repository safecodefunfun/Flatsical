import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import {
  ANCHOR_SIDES,
  anchorPoint,
  edgePath,
  nearestAnchor,
  nodesBounds,
  type Point,
} from '../../lib/geometry'
import { NODE_SHAPES } from '../../types'
import type {
  AnchorSide,
  CanvasDoc,
  CanvasEdge,
  CanvasNode,
  NodeShape,
} from '../../types'
import { uid } from '../../lib/id'

interface Transform {
  x: number
  y: number
  scale: number
}

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se'

type DragState =
  | {
      type: 'pan'
      pointerId: number
      startX: number
      startY: number
      originX: number
      originY: number
      moved: boolean
    }
  | {
      type: 'move'
      pointerId: number
      startWorld: Point
      origins: { id: string; x: number; y: number }[]
      recorded: boolean
    }
  | {
      type: 'resize'
      pointerId: number
      nodeId: string
      handle: ResizeHandle
      startWorld: Point
      origin: { x: number; y: number; width: number; height: number }
      recorded: boolean
    }
  | {
      type: 'connect'
      pointerId: number
      fromNodeId: string
      fromAnchor: AnchorSide
      current: Point
    }

interface ConnectPreview {
  from: Point
  fromAnchor: AnchorSide
  to: Point
  hoverNodeId: string | null
}

function oppositeAnchor(anchor: AnchorSide): AnchorSide {
  switch (anchor) {
    case 'top':
      return 'bottom'
    case 'bottom':
      return 'top'
    case 'left':
      return 'right'
    case 'right':
      return 'left'
  }
}

let nodeClipboard: { nodes: CanvasNode[]; edges: CanvasEdge[] } | null = null

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

const MIN_WIDTH = 64
const MIN_HEIGHT = 44

export function CanvasStage({ canvas }: { canvas: CanvasDoc }) {
  const notes = useStore((state) => state.data.notes)
  const selectedNodeIds = useStore((state) => state.selectedNodeIds)
  const selectedEdgeId = useStore((state) => state.selectedEdgeId)
  const history = useStore((state) => state.history[canvas.id])
  const selectNodes = useStore((state) => state.selectNodes)
  const selectEdge = useStore((state) => state.selectEdge)
  const clearSelection = useStore((state) => state.clearSelection)
  const addNodeAt = useStore((state) => state.addNodeAt)
  const updateNode = useStore((state) => state.updateNode)
  const moveNodes = useStore((state) => state.moveNodes)
  const addEdge = useStore((state) => state.addEdge)
  const deleteSelected = useStore((state) => state.deleteSelected)
  const duplicateSelected = useStore((state) => state.duplicateSelected)
  const pushHistory = useStore((state) => state.pushHistory)
  const undo = useStore((state) => state.undo)
  const redo = useStore((state) => state.redo)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setView = useStore((state) => state.setView)

  const stageRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const lastClickRef = useRef<{ time: number; nodeId: string | null; x: number; y: number } | null>(
    null,
  )

  const [transform, setTransform] = useState<Transform>({ x: 160, y: 120, scale: 1 })
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const [connectPreview, setConnectPreview] = useState<ConnectPreview | null>(null)

  const noteTitles = useMemo(
    () => Object.fromEntries(notes.map((note) => [note.id, note.title])),
    [notes],
  )
  const nodeById = useMemo(
    () => new Map(canvas.nodes.map((node) => [node.id, node])),
    [canvas.nodes],
  )
  const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds])

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = viewportRef.current?.getBoundingClientRect()
      if (!rect) return { x: 0, y: 0 }
      return {
        x: (clientX - rect.left - transform.x) / transform.scale,
        y: (clientY - rect.top - transform.y) / transform.scale,
      }
    },
    [transform],
  )

  const fitView = useCallback(() => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    const bounds = nodesBounds(canvas.nodes)
    if (!bounds) {
      setTransform({ x: rect.width / 2, y: rect.height / 2, scale: 1 })
      return
    }
    const padding = 90
    const width = Math.max(bounds.maxX - bounds.minX, 100)
    const height = Math.max(bounds.maxY - bounds.minY, 100)
    const scale = clamp(
      Math.min((rect.width - padding * 2) / width, (rect.height - padding * 2) / height, 1.15),
      0.2,
      2.5,
    )
    setTransform({
      scale,
      x: rect.width / 2 - (bounds.minX + width / 2) * scale,
      y: rect.height / 2 - (bounds.minY + height / 2) * scale,
    })
  }, [canvas.nodes])

  // 切换画布时重置编辑态并自动适配视图。
  useEffect(() => {
    setEditingNodeId(null)
    setConnectPreview(null)
    const frame = requestAnimationFrame(() => fitView())
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas.id])

  // 原生 wheel 监听以便阻止页面滚动并围绕指针缩放。
  useEffect(() => {
    const element = viewportRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const mx = event.clientX - rect.left
      const my = event.clientY - rect.top
      const factor = Math.exp(-event.deltaY * 0.0016)
      setTransform((previous) => {
        const scale = clamp(previous.scale * factor, 0.2, 2.5)
        const ratio = scale / previous.scale
        return {
          scale,
          x: mx - (mx - previous.x) * ratio,
          y: my - (my - previous.y) * ratio,
        }
      })
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  const zoomBy = (factor: number) => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = rect.width / 2
    const my = rect.height / 2
    setTransform((previous) => {
      const scale = clamp(previous.scale * factor, 0.2, 2.5)
      const ratio = scale / previous.scale
      return {
        scale,
        x: mx - (mx - previous.x) * ratio,
        y: my - (my - previous.y) * ratio,
      }
    })
  }

  const viewportCenter = (): Point => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2)
  }

  const beginNodeDrag = (event: React.PointerEvent, node: CanvasNode) => {
    if (event.button !== 0 || editingNodeId === node.id) return
    event.stopPropagation()
    const now = performance.now()
    const last = lastClickRef.current
    lastClickRef.current = { time: now, nodeId: node.id, x: event.clientX, y: event.clientY }
    // 指针捕获会让 dblclick 的 target 变成画布容器，因此手动识别双击。
    if (last && last.nodeId === node.id && now - last.time < 320) {
      lastClickRef.current = null
      pushHistory(canvas.id)
      selectNodes([node.id])
      // 等双击的 click 事件派发完成后再挂载输入框，避免立即失焦。
      window.setTimeout(() => setEditingNodeId(node.id), 0)
      return
    }
    const additive = event.shiftKey || event.metaKey || event.ctrlKey
    let nextSelection = selectedNodeIds
    if (additive) {
      nextSelection = selectedNodeIds.includes(node.id)
        ? selectedNodeIds.filter((id) => id !== node.id)
        : [...selectedNodeIds, node.id]
      selectNodes(nextSelection)
      if (!nextSelection.includes(node.id)) return
    } else if (!selectedNodeIds.includes(node.id)) {
      nextSelection = [node.id]
      selectNodes(nextSelection)
    }
    const origins = canvas.nodes
      .filter((item) => nextSelection.includes(item.id))
      .map((item) => ({ id: item.id, x: item.x, y: item.y }))
    dragRef.current = {
      type: 'move',
      pointerId: event.pointerId,
      startWorld: screenToWorld(event.clientX, event.clientY),
      origins,
      recorded: false,
    }
    viewportRef.current?.setPointerCapture(event.pointerId)
  }

  const beginResize = (event: React.PointerEvent, node: CanvasNode, handle: ResizeHandle) => {
    if (event.button !== 0) return
    event.stopPropagation()
    dragRef.current = {
      type: 'resize',
      pointerId: event.pointerId,
      nodeId: node.id,
      handle,
      startWorld: screenToWorld(event.clientX, event.clientY),
      origin: { x: node.x, y: node.y, width: node.width, height: node.height },
      recorded: false,
    }
    viewportRef.current?.setPointerCapture(event.pointerId)
  }

  const beginConnect = (event: React.PointerEvent, node: CanvasNode, anchor: AnchorSide) => {
    if (event.button !== 0) return
    event.stopPropagation()
    const from = anchorPoint(node, anchor)
    dragRef.current = {
      type: 'connect',
      pointerId: event.pointerId,
      fromNodeId: node.id,
      fromAnchor: anchor,
      current: from,
    }
    setConnectPreview({ from, fromAnchor: anchor, to: from, hoverNodeId: null })
    viewportRef.current?.setPointerCapture(event.pointerId)
  }

  const onViewportPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return
    event.preventDefault()
    const now = performance.now()
    const last = lastClickRef.current
    lastClickRef.current = { time: now, nodeId: null, x: event.clientX, y: event.clientY }
    if (
      last &&
      last.nodeId === null &&
      now - last.time < 320 &&
      Math.hypot(event.clientX - last.x, event.clientY - last.y) < 8
    ) {
      lastClickRef.current = null
      addNodeAt('sticky', screenToWorld(event.clientX, event.clientY))
      return
    }
    dragRef.current = {
      type: 'pan',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: transform.x,
      originY: transform.y,
      moved: false,
    }
    viewportRef.current?.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (drag.type === 'pan') {
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        drag.moved = true
        lastClickRef.current = null
      }
      setTransform((previous) => ({
        ...previous,
        x: drag.originX + dx,
        y: drag.originY + dy,
      }))
      return
    }
    if (drag.type === 'move') {
      const world = screenToWorld(event.clientX, event.clientY)
      const dx = world.x - drag.startWorld.x
      const dy = world.y - drag.startWorld.y
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) lastClickRef.current = null
      if (!drag.recorded && (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5)) {
        drag.recorded = true
        pushHistory(canvas.id)
      }
      moveNodes(
        drag.origins.map((origin) => ({ id: origin.id, x: origin.x + dx, y: origin.y + dy })),
        false,
      )
      return
    }
    if (drag.type === 'resize') {
      const world = screenToWorld(event.clientX, event.clientY)
      const dx = world.x - drag.startWorld.x
      const dy = world.y - drag.startWorld.y
      if (!drag.recorded && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
        drag.recorded = true
        pushHistory(canvas.id)
      }
      const origin = drag.origin
      let x = origin.x
      let y = origin.y
      let width = origin.width
      let height = origin.height
      if (drag.handle.includes('e')) width = origin.width + dx
      if (drag.handle.includes('s')) height = origin.height + dy
      if (drag.handle.includes('w')) {
        width = origin.width - dx
        x = origin.x + dx
      }
      if (drag.handle.includes('n')) {
        height = origin.height - dy
        y = origin.y + dy
      }
      if (width < MIN_WIDTH) {
        if (drag.handle.includes('w')) x -= MIN_WIDTH - width
        width = MIN_WIDTH
      }
      if (height < MIN_HEIGHT) {
        if (drag.handle.includes('n')) y -= MIN_HEIGHT - height
        height = MIN_HEIGHT
      }
      updateNode(drag.nodeId, { x, y, width, height }, false)
      return
    }
    if (drag.type === 'connect') {
      const world = screenToWorld(event.clientX, event.clientY)
      drag.current = world
      const element = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>('[data-node-id]')
      const hoverNodeId = element?.dataset.nodeId ?? null
      const source = nodeById.get(drag.fromNodeId)
      if (source) {
        setConnectPreview({
          from: anchorPoint(source, drag.fromAnchor),
          fromAnchor: drag.fromAnchor,
          to: world,
          hoverNodeId: hoverNodeId === drag.fromNodeId ? null : hoverNodeId,
        })
      }
    }
  }

  const finishPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (drag.type === 'pan' && !drag.moved) {
      clearSelection()
    }
    if (drag.type === 'connect') {
      const element = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>('[data-node-id]')
      const targetId = element?.dataset.nodeId
      if (targetId && targetId !== drag.fromNodeId) {
        const targetNode = nodeById.get(targetId)
        if (targetNode) {
          const world = screenToWorld(event.clientX, event.clientY)
          const toAnchor = nearestAnchor(targetNode, world)
          addEdge(
            { nodeId: drag.fromNodeId, anchor: drag.fromAnchor },
            { nodeId: targetId, anchor: toAnchor },
          )
        }
      }
    }
    dragRef.current = null
    setConnectPreview(null)
    try {
      viewportRef.current?.releasePointerCapture(event.pointerId)
    } catch {
      // 指针可能已被浏览器释放。
    }
  }

  // 画布快捷键。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.closest('input, textarea, select') || target.isContentEditable)
      ) {
        return
      }
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (mod && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo(canvas.id)
        else undo(canvas.id)
        return
      }
      if (mod && key === 'y') {
        event.preventDefault()
        redo(canvas.id)
        return
      }
      if (mod && key === 'd') {
        event.preventDefault()
        duplicateSelected()
        return
      }
      if (mod && key === 'a') {
        event.preventDefault()
        selectNodes(canvas.nodes.map((node) => node.id))
        return
      }
      if (mod && key === 'c') {
        const state = useStore.getState()
        const selected = new Set(state.selectedNodeIds)
        if (selected.size === 0) return
        nodeClipboard = {
          nodes: canvas.nodes.filter((node) => selected.has(node.id)).map((node) => ({ ...node })),
          edges: canvas.edges
            .filter((edge) => selected.has(edge.from.nodeId) && selected.has(edge.to.nodeId))
            .map((edge) => ({ ...edge })),
        }
        state.notify(`已复制 ${selected.size} 个节点`)
        return
      }
      if (mod && key === 'v') {
        if (!nodeClipboard || nodeClipboard.nodes.length === 0) return
        event.preventDefault()
        const state = useStore.getState()
        const idMap = new Map<string, string>()
        const nodes = nodeClipboard.nodes.map((node) => {
          const id = uid('node')
          idMap.set(node.id, id)
          return { ...node, id, x: node.x + 36, y: node.y + 36 }
        })
        const edges = nodeClipboard.edges.map((edge) => ({
          ...edge,
          id: uid('edge'),
          from: { ...edge.from, nodeId: idMap.get(edge.from.nodeId)! },
          to: { ...edge.to, nodeId: idMap.get(edge.to.nodeId)! },
        }))
        state.updateCanvas(
          canvas.id,
          (current) => ({
            ...current,
            nodes: [...current.nodes, ...nodes],
            edges: [...current.edges, ...edges],
          }),
          true,
        )
        state.selectNodes(nodes.map((node) => node.id))
        state.notify(`已粘贴 ${nodes.length} 个节点`)
        return
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        deleteSelected()
        return
      }
      if (event.key === 'Escape') {
        setEditingNodeId(null)
        clearSelection()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [
    addEdge,
    canvas.edges,
    canvas.id,
    canvas.nodes,
    clearSelection,
    deleteSelected,
    duplicateSelected,
    redo,
    selectNodes,
    undo,
  ])

  const addShape = (shape: NodeShape) => {
    addNodeAt(shape, viewportCenter())
  }

  const cycleZoom = (factor: number) => zoomBy(factor)

  return (
    <div className="canvas-stage" ref={stageRef}>
      <div
        className="canvas-viewport"
        ref={viewportRef}
        onPointerDown={onViewportPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onContextMenu={(event) => event.preventDefault()}
        style={{
          backgroundSize: `${24 * transform.scale}px ${24 * transform.scale}px, ${
            120 * transform.scale
          }px ${120 * transform.scale}px`,
          backgroundPosition: `${transform.x}px ${transform.y}px, ${transform.x}px ${transform.y}px`,
        }}
      >
        <div
          className="canvas-world"
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          }}
        >
          <svg className="canvas-edges" width={1} height={1} aria-hidden="true">
            <defs>
              <marker
                id="edge-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#5d6d85" />
              </marker>
            </defs>
            {canvas.edges.map((edge) => {
              const from = nodeById.get(edge.from.nodeId)
              const to = nodeById.get(edge.to.nodeId)
              if (!from || !to) return null
              const fromPoint = anchorPoint(from, edge.from.anchor)
              const toPoint = anchorPoint(to, edge.to.anchor)
              const path = edgePath(fromPoint, edge.from.anchor, toPoint, edge.to.anchor)
              const selected = edge.id === selectedEdgeId
              return (
                <g key={edge.id} className={`canvas-edge${selected ? ' selected' : ''}`}>
                  <path className="edge-hit" d={path} onPointerDown={(event) => {
                    event.stopPropagation()
                    selectEdge(edge.id)
                  }} />
                  <path className="edge-line" d={path} markerEnd="url(#edge-arrow)" />
                </g>
              )
            })}
            {connectPreview && (
              <path
                className="edge-preview"
                d={edgePath(
                  connectPreview.from,
                  connectPreview.fromAnchor,
                  connectPreview.to,
                  oppositeAnchor(connectPreview.fromAnchor),
                )}
              />
            )}
          </svg>

          {canvas.nodes.map((node) => {
            const selected = selectedSet.has(node.id)
            const editing = editingNodeId === node.id
            const noteTitle = node.noteId ? noteTitles[node.noteId] : undefined
            const connecting =
              connectPreview?.hoverNodeId === node.id ||
              (dragRef.current?.type === 'connect' && dragRef.current.fromNodeId === node.id)
            return (
              <div
                key={node.id}
                data-node-id={node.id}
                className={`canvas-node shape-${node.shape} color-${node.color}${
                  selected ? ' selected' : ''
                }${editing ? ' editing' : ''}${connecting ? ' connect-target' : ''}${
                  node.noteId && !noteTitle ? ' note-missing' : ''
                }`}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  height: node.height,
                }}
                onPointerDown={(event) => beginNodeDrag(event, node)}
              >
                {node.noteId && (
                  <button
                    className="node-note-badge"
                    title={noteTitle ? `打开笔记：${noteTitle}` : '关联的笔记已删除'}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation()
                      if (!node.noteId) return
                      if (!noteTitle) {
                        useStore.getState().notify('关联的笔记已被删除')
                        return
                      }
                      setActiveNote(node.noteId)
                      setView('notes')
                    }}
                  >
                    ◇ {noteTitle ?? '笔记'}
                  </button>
                )}

                {editing ? (
                  <textarea
                    className="node-textarea"
                    autoFocus
                    value={node.text}
                    onPointerDown={(event) => event.stopPropagation()}
                    onChange={(event) => {
                      // 组合输入期间不回写，避免 Firefox 的拼音预览被重渲染清空。
                      if ((event.nativeEvent as InputEvent).isComposing) return
                      updateNode(node.id, { text: event.target.value }, false)
                    }}
                    onCompositionEnd={(event) => {
                      updateNode(node.id, { text: event.currentTarget.value }, false)
                    }}
                    onBlur={() => setEditingNodeId(null)}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return
                      if (event.key === 'Escape') {
                        event.currentTarget.blur()
                      }
                    }}
                  />
                ) : (
                  <div className="node-text">{node.text || '双击编辑'}</div>
                )}

                {!editing && (
                  <>
                    {ANCHOR_SIDES.map((anchor) => (
                      <span
                        key={anchor}
                        className={`anchor anchor-${anchor}`}
                        title="拖动以连线"
                        onPointerDown={(event) => beginConnect(event, node, anchor)}
                      />
                    ))}
                    {selected && selectedNodeIds.length === 1 && (
                      <>
                        {(['nw', 'ne', 'sw', 'se'] as ResizeHandle[]).map((handle) => (
                          <span
                            key={handle}
                            className={`resize-handle handle-${handle}`}
                            onPointerDown={(event) => beginResize(event, node, handle)}
                          />
                        ))}
                      </>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </div>

        {canvas.nodes.length === 0 && (
          <div className="canvas-empty-hint">
            <strong>空白画布</strong>
            <span>双击任意位置创建便签，或使用左上角形状工具</span>
          </div>
        )}
      </div>

      <div className="canvas-hud hud-shapes">
        {NODE_SHAPES.map((item) => (
          <button
            key={item.shape}
            className={`hud-shape shape-${item.shape}`}
            title={`添加${item.label}`}
            onClick={() => addShape(item.shape)}
          >
            <span />
            {item.label}
          </button>
        ))}
        <span className="hud-sep" />
        <button
          className="hud-btn"
          title="撤销 (Ctrl/Cmd+Z)"
          disabled={!history || history.past.length === 0}
          onClick={() => undo(canvas.id)}
        >
          ↶
        </button>
        <button
          className="hud-btn"
          title="重做 (Ctrl/Cmd+Shift+Z)"
          disabled={!history || history.future.length === 0}
          onClick={() => redo(canvas.id)}
        >
          ↷
        </button>
        <button
          className="hud-btn"
          title="复制选中节点 (Ctrl/Cmd+D)"
          disabled={selectedNodeIds.length === 0}
          onClick={() => duplicateSelected()}
        >
          ⧉
        </button>
        <button
          className="hud-btn danger"
          title="删除选中 (Delete)"
          disabled={selectedNodeIds.length === 0 && !selectedEdgeId}
          onClick={() => deleteSelected()}
        >
          ⌫
        </button>
      </div>

      <div className="canvas-hud hud-zoom">
        <button className="hud-btn" title="缩小" onClick={() => cycleZoom(1 / 1.2)}>
          −
        </button>
        <button className="zoom-label" title="重置为 100%" onClick={() => cycleZoom(1 / transform.scale)}>
          {Math.round(transform.scale * 100)}%
        </button>
        <button className="hud-btn" title="放大" onClick={() => cycleZoom(1.2)}>
          +
        </button>
        <span className="hud-sep" />
        <button className="hud-btn" title="适配内容" onClick={fitView}>
          ⤢
        </button>
      </div>

      <div className="canvas-hint">
        滚轮缩放 · 拖动空白平移 · 双击节点编辑 · 拖节点边缘圆点连线 · Shift 多选
      </div>
    </div>
  )
}
