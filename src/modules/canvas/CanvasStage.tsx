import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import {
  ANCHOR_SIDES,
  anchorPoint,
  edgeMidpoint,
  edgePath,
  nearestAnchor,
  nodesBounds,
  type Point,
} from '../../lib/geometry'
import { snapBounds, unionBounds, type GuideLine } from '../../lib/guides'
import { NODE_SHAPES } from '../../types'
import type { AnchorSide, CanvasDoc, CanvasEdge, CanvasNode, NodeShape } from '../../types'
import { uid } from '../../lib/id'
import { Icon } from '../../components/Icon'
import { Menu, type MenuItemSpec } from '../../components/Menu'
import { getCanvasViewport, rememberCanvasViewport } from '../../lib/prefs'
import { CanvasContextMenu, type CanvasMenuTarget } from './CanvasContextMenu'
import { GuideLayer } from './GuideLayer'
import { MiniMap } from './MiniMap'
import { SelectionToolbar } from './SelectionToolbar'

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
const MIN_ZOOM = 0.1
const MAX_ZOOM = 4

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
  const updateEdge = useStore((state) => state.updateEdge)
  const splitEdge = useStore((state) => state.splitEdge)
  const deleteSelected = useStore((state) => state.deleteSelected)
  const duplicateSelected = useStore((state) => state.duplicateSelected)
  const createNoteForNode = useStore((state) => state.createNoteForNode)
  const pushHistory = useStore((state) => state.pushHistory)
  const undo = useStore((state) => state.undo)
  const redo = useStore((state) => state.redo)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setView = useStore((state) => state.setView)
  const openShortcuts = useStore((state) => state.openShortcuts)

  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragState | null>(null)
  const spaceRef = useRef(false)
  const lastClickRef = useRef<{ time: number; nodeId: string | null; x: number; y: number } | null>(
    null,
  )
  const zoomAnchorRef = useRef<HTMLButtonElement | null>(null)
  const editingRef = useRef<string | null>(null)

  const [transform, setTransform] = useState<Transform>(
    () => getCanvasViewport(canvas.id) ?? { x: 160, y: 120, scale: 1 },
  )
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const [connectPreview, setConnectPreview] = useState<ConnectPreview | null>(null)
  const [spaceDown, setSpaceDown] = useState(false)
  const [menu, setMenu] = useState<CanvasMenuTarget | null>(null)
  const [zoomMenu, setZoomMenu] = useState(false)
  const [guides, setGuides] = useState<GuideLine[]>([])
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null)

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
      MIN_ZOOM,
      MAX_ZOOM,
    )
    setTransform({
      scale,
      x: rect.width / 2 - (bounds.minX + width / 2) * scale,
      y: rect.height / 2 - (bounds.minY + height / 2) * scale,
    })
  }, [canvas.nodes])

  // 切换画布时重置编辑态；优先恢复上次视口，没有记录再自动适配。
  useEffect(() => {
    setEditingNodeId(null)
    setConnectPreview(null)
    setMenu(null)
    setGuides([])
    const saved = getCanvasViewport(canvas.id)
    if (saved) {
      setTransform(saved)
      return
    }
    const frame = requestAnimationFrame(() => fitView())
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas.id])

  // 视口记忆：平移/缩放停下来后写回 UI 偏好，重启回到上次位置。
  useEffect(() => {
    const timer = setTimeout(() => rememberCanvasViewport(canvas.id, transform), 600)
    return () => clearTimeout(timer)
  }, [canvas.id, transform])

  // 视口尺寸变化（窗口缩放、侧栏/检查器开合）后重新适配，避免节点被裁切。
  const fitViewRef = useRef(fitView)
  useEffect(() => {
    fitViewRef.current = fitView
  }, [fitView])

  useEffect(() => {
    const element = viewportRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    let width = element.clientWidth
    let height = element.clientHeight
    let timer: ReturnType<typeof setTimeout> | null = null
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (!rect) return
      const nextWidth = Math.round(rect.width)
      const nextHeight = Math.round(rect.height)
      if (nextWidth === 0 || nextHeight === 0) return
      if (Math.abs(nextWidth - width) < 40 && Math.abs(nextHeight - height) < 40) {
        width = nextWidth
        height = nextHeight
        return
      }
      width = nextWidth
      height = nextHeight
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => fitViewRef.current(), 180)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      if (timer) clearTimeout(timer)
    }
  }, [])

  // 滚轮：默认平移（触控板双指），⌘/Ctrl + 滚轮才缩放；缩放围绕指针。
  useEffect(() => {
    const element = viewportRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.metaKey || event.ctrlKey) {
        const rect = element.getBoundingClientRect()
        const mx = event.clientX - rect.left
        const my = event.clientY - rect.top
        const factor = Math.exp(-event.deltaY * 0.0022)
        setTransform((previous) => {
          const scale = clamp(previous.scale * factor, MIN_ZOOM, MAX_ZOOM)
          const ratio = scale / previous.scale
          return {
            scale,
            x: mx - (mx - previous.x) * ratio,
            y: my - (my - previous.y) * ratio,
          }
        })
        return
      }
      setTransform((previous) => ({
        ...previous,
        x: previous.x - event.deltaX,
        y: previous.y - event.deltaY,
      }))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  // 空格键：按住进入平移模式。
  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      const element = target as HTMLElement | null
      return Boolean(element && (element.closest('input, textarea, select') || element.isContentEditable))
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || isTyping(event.target)) return
      if (!spaceRef.current) {
        spaceRef.current = true
        setSpaceDown(true)
      }
      if (!editingNodeId) event.preventDefault()
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
      spaceRef.current = false
      setSpaceDown(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [editingNodeId])

  // 结束就地编辑后把焦点交还给节点，保证键盘可以继续移动/删除。
  useEffect(() => {
    const previous = editingRef.current
    editingRef.current = editingNodeId
    if (!editingNodeId && previous) {
      viewportRef.current
        ?.querySelector<HTMLElement>(`[data-node-id="${previous}"]`)
        ?.focus({ preventScroll: true })
    }
  }, [editingNodeId])

  const zoomAtCenter = (nextScale: number) => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = rect.width / 2
    const my = rect.height / 2
    setTransform((previous) => {
      const scale = clamp(nextScale, MIN_ZOOM, MAX_ZOOM)
      const ratio = scale / previous.scale
      return { scale, x: mx - (mx - previous.x) * ratio, y: my - (my - previous.y) * ratio }
    })
  }

  const zoomBy = (factor: number) => zoomAtCenter(transform.scale * factor)

  const viewportCenter = (): Point => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2)
  }

  /** 缩放到选中节点：单选时靠近查看，多选时一屏装下整个选区。 */
  const zoomToSelection = () => {
    const rect = viewportRef.current?.getBoundingClientRect()
    const bounds = nodesBounds(canvas.nodes.filter((node) => selectedSet.has(node.id)))
    if (!rect || !bounds) return
    const padding = 96
    const width = Math.max(bounds.maxX - bounds.minX, 120)
    const height = Math.max(bounds.maxY - bounds.minY, 80)
    const scale = clamp(
      Math.min((rect.width - padding * 2) / width, (rect.height - padding * 2) / height, 1.8),
      MIN_ZOOM,
      MAX_ZOOM,
    )
    setTransform({
      scale,
      x: rect.width / 2 - (bounds.minX + width / 2) * scale,
      y: rect.height / 2 - (bounds.minY + height / 2) * scale,
    })
  }

  /** 小地图跳转：把点击的世界坐标移到视口中心（保持当前缩放）。 */
  const jumpToWorld = (world: Point) => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    setTransform((previous) => ({
      ...previous,
      x: rect.width / 2 - world.x * previous.scale,
      y: rect.height / 2 - world.y * previous.scale,
    }))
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

  const startPan = (event: React.PointerEvent<HTMLDivElement>) => {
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

  const onViewportPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return
    event.preventDefault()
    if (menu) setMenu(null)
    if (event.button === 1 || spaceRef.current) {
      startPan(event)
      return
    }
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
      const result = addNodeAt('sticky', screenToWorld(event.clientX, event.clientY))
      if (result) {
        // 双击创建后立即进入输入态，符合「双击→打字」的肌肉记忆。
        window.setTimeout(() => setEditingNodeId(result.nodeId), 0)
      }
      return
    }
    startPan(event)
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
      const movingIds = new Set(drag.origins.map((origin) => origin.id))
      const movingRects = drag.origins.map((origin) => {
        const node = nodeById.get(origin.id)
        const width = node?.width ?? 0
        const height = node?.height ?? 0
        return {
          minX: origin.x + dx,
          minY: origin.y + dy,
          maxX: origin.x + dx + width,
          maxY: origin.y + dy + height,
        }
      })
      let snapX = 0
      let snapY = 0
      if (!event.altKey) {
        const union = unionBounds(movingRects)
        const targets = canvas.nodes
          .filter((node) => !movingIds.has(node.id))
          .map((node) => ({
            minX: node.x,
            minY: node.y,
            maxX: node.x + node.width,
            maxY: node.y + node.height,
          }))
        if (union && targets.length > 0) {
          // 阈值按屏幕像素换算，缩放到 20% 时依然在 8px 内吸附。
          const snap = snapBounds(union, targets, 8 / transform.scale)
          snapX = snap.dx
          snapY = snap.dy
          setGuides(snap.guides)
        } else if (guides.length > 0) {
          setGuides([])
        }
      } else if (guides.length > 0) {
        setGuides([])
      }
      moveNodes(
        drag.origins.map((origin) => ({
          id: origin.id,
          x: origin.x + dx + snapX,
          y: origin.y + dy + snapY,
        })),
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
    setGuides([])
    try {
      viewportRef.current?.releasePointerCapture(event.pointerId)
    } catch {
      // 指针可能已被浏览器释放。
    }
  }

  const pasteClipboard = () => {
    if (!nodeClipboard || nodeClipboard.nodes.length === 0) return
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
  }

  // 画布快捷键。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.closest('input, textarea, select') || target.isContentEditable)) {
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
        event.preventDefault()
        pasteClipboard()
        return
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        deleteSelected()
        return
      }
      if (event.key === 'Escape') {
        setEditingNodeId(null)
        setMenu(null)
        clearSelection()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [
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

  const commitEdgeLabel = (edgeId: string, value: string) => {
    const edge = canvas.edges.find((item) => item.id === edgeId)
    setEditingEdgeId(null)
    if (!edge) return
    const next = value.trim()
    if (next === edge.label) return
    updateEdge(edgeId, { label: next }, true)
  }

  const onViewportContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    const target = event.target as Element
    const nodeEl = target.closest<HTMLElement>('[data-node-id]')
    const edgeEl = target.closest<HTMLElement>('[data-edge-id]')
    if (nodeEl?.dataset.nodeId) {
      selectNodes([nodeEl.dataset.nodeId])
      setMenu({ kind: 'node', nodeId: nodeEl.dataset.nodeId, x: event.clientX, y: event.clientY })
      return
    }
    if (edgeEl?.dataset.edgeId) {
      selectEdge(edgeEl.dataset.edgeId)
      setMenu({ kind: 'edge', edgeId: edgeEl.dataset.edgeId, x: event.clientX, y: event.clientY })
      return
    }
    setMenu({ kind: 'canvas', x: event.clientX, y: event.clientY })
  }

  const menuItems = (): MenuItemSpec[] => {
    if (!menu) return []
    if (menu.kind === 'node') {
      const node = nodeById.get(menu.nodeId)
      const linkedNote = node?.noteId ? notes.find((note) => note.id === node.noteId) : null
      const items: MenuItemSpec[] = [
        {
          label: '编辑文本',
          icon: 'edit',
          hint: 'Enter',
          onSelect: () => setEditingNodeId(menu.nodeId),
        },
        { label: '复制节点', icon: 'copy', hint: '⌘D', onSelect: () => duplicateSelected() },
      ]
      if (linkedNote) {
        items.push({
          label: `打开笔记「${linkedNote.title}」`,
          icon: 'file',
          onSelect: () => {
            setActiveNote(linkedNote.id)
            setView('notes')
          },
        })
      } else {
        items.push({
          label: '以此创建笔记',
          icon: 'file',
          onSelect: () => createNoteForNode(menu.nodeId),
        })
      }
      items.push({
        label: '删除节点',
        icon: 'trash',
        hint: 'Delete',
        danger: true,
        separated: true,
        onSelect: () => deleteSelected(),
      })
      return items
    }
    if (menu.kind === 'edge') {
      return [
        { label: '删除连线', icon: 'trash', hint: 'Delete', danger: true, onSelect: () => deleteSelected() },
        { label: '取消选择', icon: 'x', onSelect: () => clearSelection() },
      ]
    }
    const world = screenToWorld(menu.x, menu.y)
    const items: MenuItemSpec[] = [
      { label: '新建便签', icon: 'sticky', onSelect: () => addNodeAt('sticky', world) },
      { label: '新建圆角矩形', icon: 'rounded', onSelect: () => addNodeAt('rounded', world) },
      { label: '新建文本', icon: 'text', onSelect: () => addNodeAt('text', world) },
      {
        label: '全选',
        icon: 'square',
        hint: '⌘A',
        separated: true,
        onSelect: () => selectNodes(canvas.nodes.map((node) => node.id)),
      },
      { label: '适配内容', icon: 'fit', onSelect: fitView },
    ]
    if (nodeClipboard && nodeClipboard.nodes.length > 0) {
      items.push({ label: '粘贴', icon: 'copy', hint: '⌘V', onSelect: pasteClipboard })
    }
    return items
  }

  const zoomItems: MenuItemSpec[] = [0.5, 1, 2].map((value) => ({
    label: `${value * 100}%`,
    icon: 'fit',
    onSelect: () => zoomAtCenter(value),
  }))
  zoomItems.push({
    label: '缩放到选中',
    icon: 'fit',
    disabled: selectedNodeIds.length === 0,
    separated: true,
    onSelect: zoomToSelection,
  })
  zoomItems.push({ label: '适配内容', icon: 'fit', onSelect: fitView })

  return (
    <div className="canvas-stage">
      <div
        className={`canvas-viewport${spaceDown ? ' is-panning' : ''}${
          transform.scale < 0.6 ? ' is-zoomed-out' : ''
        }`}
        ref={viewportRef}
        onPointerDown={onViewportPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onContextMenu={onViewportContextMenu}
        style={{
          backgroundSize: `${24 * transform.scale}px ${24 * transform.scale}px`,
          backgroundPosition: `${transform.x}px ${transform.y}px`,
          ['--zoom' as string]: transform.scale,
        }}
      >
        <div
          className="canvas-world"
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            ['--zoom' as string]: transform.scale,
          }}
        >
          <GuideLayer guides={guides} />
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
                <path className="edge-arrow-head" d="M 0 0 L 10 5 L 0 10 z" />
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
                <g
                  key={edge.id}
                  className={`canvas-edge${selected ? ' is-selected' : ''}`}
                  onPointerEnter={() => setHoveredEdgeId(edge.id)}
                  onPointerLeave={() =>
                    setHoveredEdgeId((current) => (current === edge.id ? null : current))
                  }
                >
                  <path
                    className="edge-hit"
                    d={path}
                    data-edge-id={edge.id}
                    onPointerDown={(event) => {
                      event.stopPropagation()
                      selectEdge(edge.id)
                    }}
                  />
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

          {canvas.edges.map((edge) => {
            const from = nodeById.get(edge.from.nodeId)
            const to = nodeById.get(edge.to.nodeId)
            if (!from || !to) return null
            const selected = edge.id === selectedEdgeId
            const visible = Boolean(edge.label) || selected || hoveredEdgeId === edge.id
            if (!visible) return null
            const fromPoint = anchorPoint(from, edge.from.anchor)
            const toPoint = anchorPoint(to, edge.to.anchor)
            const middle = edgeMidpoint(fromPoint, edge.from.anchor, toPoint, edge.to.anchor)
            const editing = editingEdgeId === edge.id
            return (
              <div
                key={`edge-label-${edge.id}`}
                className={`edge-label-anchor${selected ? ' is-selected' : ''}`}
                style={{ left: middle.x, top: middle.y }}
                onPointerDown={(event) => event.stopPropagation()}
              >
                {editing ? (
                  <input
                    className="edge-label-input"
                    autoFocus
                    defaultValue={edge.label}
                    aria-label="连线标签"
                    onFocus={(event) => event.currentTarget.select()}
                    onBlur={(event) => commitEdgeLabel(edge.id, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitEdgeLabel(edge.id, event.currentTarget.value)
                      }
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        setEditingEdgeId(null)
                      }
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className={`edge-label${edge.label ? '' : ' is-empty'}`}
                    title="双击编辑标签"
                    onClick={() => selectEdge(edge.id)}
                    onDoubleClick={(event) => {
                      event.stopPropagation()
                      selectEdge(edge.id)
                      setEditingEdgeId(edge.id)
                    }}
                  >
                    {edge.label || <Icon name="edit" size={11} />}
                  </button>
                )}
                <button
                  type="button"
                  className="edge-add"
                  aria-label="在连线中点插入节点"
                  title="在连线中点插入节点"
                  onClick={(event) => {
                    event.stopPropagation()
                    splitEdge(edge.id)
                  }}
                >
                  <Icon name="plus" size={12} />
                </button>
              </div>
            )
          })}

          {canvas.nodes.map((node) => {
            const selected = selectedSet.has(node.id)
            const editing = editingNodeId === node.id
            const noteTitle = node.noteId ? noteTitles[node.noteId] : undefined
            const connecting =
              connectPreview?.hoverNodeId === node.id ||
              (dragRef.current?.type === 'connect' && dragRef.current.fromNodeId === node.id)
            const label = node.text.split('\n')[0] || '未命名节点'
            return (
              <div
                key={node.id}
                data-node-id={node.id}
                role="group"
                tabIndex={0}
                aria-label={`节点：${label}${selected ? '（已选中）' : ''}${
                  noteTitle ? `，关联笔记 ${noteTitle}` : ''
                }`}
                className={`canvas-node shape-${node.shape} color-${node.color}${
                  selected ? ' is-selected' : ''
                }${editing ? ' is-editing' : ''}${connecting ? ' is-connect-target' : ''}${
                  node.noteId && !noteTitle ? ' is-note-missing' : ''
                }`}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  height: node.height,
                }}
                onPointerDown={(event) => beginNodeDrag(event, node)}
                onKeyDown={(event) => {
                  if (editing) return
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    selectNodes([node.id])
                    setEditingNodeId(node.id)
                    return
                  }
                  if (event.key === 'Delete' || event.key === 'Backspace') {
                    event.preventDefault()
                    if (!selected) selectNodes([node.id])
                    deleteSelected()
                    return
                  }
                  const step = event.shiftKey ? 16 : 4
                  const deltas: Record<string, Point> = {
                    ArrowLeft: { x: -step, y: 0 },
                    ArrowRight: { x: step, y: 0 },
                    ArrowUp: { x: 0, y: -step },
                    ArrowDown: { x: 0, y: step },
                  }
                  const delta = deltas[event.key]
                  if (!delta) return
                  event.preventDefault()
                  if (!selected) selectNodes([node.id])
                  pushHistory(canvas.id)
                  updateNode(node.id, { x: node.x + delta.x, y: node.y + delta.y }, false)
                }}
              >
                {node.noteId && (
                  <button
                    className="node-note-badge"
                    aria-label={noteTitle ? `打开笔记 ${noteTitle}` : '关联的笔记已删除'}
                    title={noteTitle ? `打开笔记：${noteTitle}` : '关联的笔记已删除'}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation()
                      if (!node.noteId) return
                      if (!noteTitle) {
                        useStore.getState().notify('关联的笔记已被删除', { tone: 'danger' })
                        return
                      }
                      setActiveNote(node.noteId)
                      setView('notes')
                    }}
                  >
                    <Icon name="file" size={10} />
                    {noteTitle ?? '笔记'}
                  </button>
                )}

                {editing ? (
                  <textarea
                    className="node-textarea"
                    autoFocus
                    value={node.text}
                    aria-label="节点文本"
                    onFocus={(event) => event.currentTarget.select()}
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
                        aria-hidden="true"
                        onPointerDown={(event) => beginConnect(event, node, anchor)}
                      />
                    ))}
                    {selected && selectedNodeIds.length === 1 && (
                      <>
                        {(['nw', 'ne', 'sw', 'se'] as ResizeHandle[]).map((handle) => (
                          <span
                            key={handle}
                            className={`resize-handle handle-${handle}`}
                            aria-hidden="true"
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
      </div>

      <SelectionToolbar
        canvas={canvas}
        transform={transform}
        viewportRef={viewportRef}
        editing={Boolean(editingNodeId)}
      />

      {canvas.nodes.length > 30 && (
        <MiniMap
          nodes={canvas.nodes}
          transform={transform}
          viewportRef={viewportRef}
          onJump={jumpToWorld}
        />
      )}

      <div className="canvas-toolbar" role="toolbar" aria-label="画布工具">
        {NODE_SHAPES.map((item) => (
          <button
            key={item.shape}
            type="button"
            className="tool"
            title={`添加${item.label}`}
            aria-label={`添加${item.label}`}
            onClick={() => addShape(item.shape)}
          >
            <Icon
              name={
                item.shape === 'rect'
                  ? 'square'
                  : item.shape === 'rounded'
                    ? 'rounded'
                    : item.shape === 'ellipse'
                      ? 'circle'
                      : item.shape === 'sticky'
                        ? 'sticky'
                        : 'text'
              }
              size={18}
            />
          </button>
        ))}
        <span className="tool-sep" />
        <button
          type="button"
          className="tool"
          aria-label="撤销"
          title="撤销 (⌘Z)"
          disabled={!history || history.past.length === 0}
          onClick={() => undo(canvas.id)}
        >
          <Icon name="undo" size={18} />
        </button>
        <button
          type="button"
          className="tool"
          aria-label="重做"
          title="重做 (⌘⇧Z)"
          disabled={!history || history.future.length === 0}
          onClick={() => redo(canvas.id)}
        >
          <Icon name="redo" size={18} />
        </button>
      </div>

      <div className="zoom-control">
        <button
          type="button"
          className="icon-btn"
          aria-label="缩小"
          title="缩小"
          onClick={() => zoomBy(1 / 1.2)}
        >
          <Icon name="minus" />
        </button>
        <div className="menu-anchor">
          <button
            type="button"
            className="zoom-value"
            aria-label={`缩放 ${Math.round(transform.scale * 100)}%`}
            aria-expanded={zoomMenu}
            title="缩放选项"
            onClick={(event) => {
              zoomAnchorRef.current = event.currentTarget
              setZoomMenu((value) => !value)
            }}
          >
            {Math.round(transform.scale * 100)}%
          </button>
          {zoomMenu && (
            <Menu
              label="缩放"
              items={zoomItems}
              onClose={() => setZoomMenu(false)}
              anchorRef={zoomAnchorRef}
            />
          )}
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="放大"
          title="放大"
          onClick={() => zoomBy(1.2)}
        >
          <Icon name="plus" />
        </button>
        <span className="tool-sep" />
        <button
          type="button"
          className="icon-btn"
          aria-label="缩放到选中"
          title="缩放到选中"
          disabled={selectedNodeIds.length === 0}
          onClick={zoomToSelection}
        >
          <Icon name="search" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="适配内容"
          title="适配内容"
          onClick={fitView}
        >
          <Icon name="fit" />
        </button>
      </div>

      <div className="canvas-help">
        <button
          type="button"
          className="icon-btn"
          aria-label="画布快捷键"
          title="画布快捷键 (?)"
          onClick={openShortcuts}
        >
          <Icon name="help" />
        </button>
      </div>

      {menu && (
        <CanvasContextMenu target={menu} items={menuItems()} onClose={() => setMenu(null)} />
      )}
    </div>
  )
}
