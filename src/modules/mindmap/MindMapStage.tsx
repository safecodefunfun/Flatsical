import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import { layoutMindMap } from '../../lib/mindmap'
import { Icon } from '../../components/Icon'
import { HelpSheet } from '../../components/HelpSheet'
import { Menu, type MenuItemSpec } from '../../components/Menu'
import { MINDMAP_SHORTCUTS } from '../../lib/shortcuts'
import type { MindMapDoc } from '../../types'

interface Transform {
  x: number
  y: number
  scale: number
}

interface PanState {
  pointerId: number
  startX: number
  startY: number
  originX: number
  originY: number
  moved: boolean
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function MindMapStage({ mindmap }: { mindmap: MindMapDoc }) {
  const selectedNodeId = useStore((state) => state.selectedMindMapNodeId)
  const selectNode = useStore((state) => state.selectMindMapNode)
  const addChild = useStore((state) => state.addMindMapChild)
  const addSibling = useStore((state) => state.addMindMapSibling)
  const updateText = useStore((state) => state.updateMindMapNodeText)
  const toggleCollapse = useStore((state) => state.toggleMindMapCollapse)
  const deleteNode = useStore((state) => state.deleteMindMapNode)
  const pushHistory = useStore((state) => state.pushMindMapHistory)
  const undo = useStore((state) => state.undoMindMap)
  const redo = useStore((state) => state.redoMindMap)
  const history = useStore((state) => state.mindmapHistory[mindmap.id])
  const direction = useStore((state) => state.mindmapDirection)
  const setDirection = useStore((state) => state.setMindmapDirection)

  const viewportRef = useRef<HTMLDivElement>(null)
  const panRef = useRef<PanState | null>(null)
  const directionAnchor = useRef<HTMLButtonElement | null>(null)
  const [transform, setTransform] = useState<Transform>({ x: 0, y: 0, scale: 1 })
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const [directionMenu, setDirectionMenu] = useState(false)

  const layout = useMemo(() => layoutMindMap(mindmap, { direction }), [mindmap, direction])
  const editingNode = layout.nodes.find((node) => node.id === editingNodeId) ?? null

  const fitView = useCallback(() => {
    const rect = viewportRef.current?.getBoundingClientRect()
    if (!rect) return
    const { bounds } = layout
    const width = Math.max(bounds.maxX - bounds.minX, 200)
    const height = Math.max(bounds.maxY - bounds.minY, 120)
    const padding = 40
    const scale = clamp(
      Math.min((rect.width - padding * 2) / width, (rect.height - padding * 2) / height, 1.15),
      0.2,
      2,
    )
    const centerX = (bounds.minX + bounds.maxX) / 2
    const centerY = (bounds.minY + bounds.maxY) / 2
    setTransform({
      scale,
      x: rect.width / 2 - centerX * scale,
      y: rect.height / 2 - centerY * scale,
    })
  }, [layout])

  useEffect(() => {
    setEditingNodeId(null)
    const timer = window.setTimeout(() => fitView(), 60)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mindmap.id])

  useEffect(() => {
    if (selectedNodeId && !layout.nodes.some((node) => node.id === selectedNodeId)) {
      selectNode(mindmap.rootId)
    }
  }, [layout, mindmap.rootId, selectNode, selectedNodeId])

  useEffect(() => {
    const element = viewportRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (!(event.metaKey || event.ctrlKey)) {
        setTransform((previous) => ({
          ...previous,
          x: previous.x - event.deltaX,
          y: previous.y - event.deltaY,
        }))
        return
      }
      const rect = element.getBoundingClientRect()
      const mx = event.clientX - rect.left
      const my = event.clientY - rect.top
      const factor = Math.exp(-event.deltaY * 0.0022)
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

  const startEditing = (nodeId: string) => {
    // 文本编辑整段作为一步历史，避免逐字符入栈。
    if (editingNodeId !== nodeId) pushHistory(mindmap.id)
    selectNode(nodeId)
    setEditingNodeId(nodeId)
  }

  const addChildAndEdit = () => {
    if (!selectedNodeId) return
    const id = addChild(selectedNodeId)
    if (id) setEditingNodeId(id)
  }

  const addSiblingAndEdit = () => {
    if (!selectedNodeId) return
    const id = addSibling(selectedNodeId)
    if (id) setEditingNodeId(id)
  }

  const directionItems: MenuItemSpec[] = [
    { label: '左右分支', icon: 'split', onSelect: () => setDirection('both') },
    { label: '仅右侧', icon: 'arrow-right', onSelect: () => setDirection('right') },
    { label: '仅左侧', icon: 'arrow-left', onSelect: () => setDirection('left') },
  ]

  const selectedNode = layout.nodes.find((node) => node.id === selectedNodeId) ?? null

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (helpOpen) {
        if (event.key === 'Escape') setHelpOpen(false)
        return
      }
      const target = event.target as HTMLElement | null
      if (target && (target.closest('input, textarea, select') || target.isContentEditable)) {
        return
      }
      const mod = event.metaKey || event.ctrlKey
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo(mindmap.id)
        else undo(mindmap.id)
        return
      }
      if (editingNodeId) return
      if (event.key === 'Tab') {
        if (!selectedNodeId) return
        event.preventDefault()
        addChildAndEdit()
        return
      }
      if (event.key === 'Enter') {
        if (!selectedNodeId) return
        event.preventDefault()
        addSiblingAndEdit()
        return
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (!selectedNodeId) return
        event.preventDefault()
        deleteNode(selectedNodeId)
        return
      }
      if (event.key === 'F2') {
        event.preventDefault()
        if (selectedNodeId) startEditing(selectedNodeId)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        selectNode(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const onBackgroundPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return
    event.preventDefault()
    panRef.current = {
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
    const pan = panRef.current
    if (!pan || pan.pointerId !== event.pointerId) return
    const dx = event.clientX - pan.startX
    const dy = event.clientY - pan.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) pan.moved = true
    setTransform((previous) => ({ ...previous, x: pan.originX + dx, y: pan.originY + dy }))
  }

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current
    if (!pan || pan.pointerId !== event.pointerId) return
    if (!pan.moved) selectNode(null)
    panRef.current = null
    try {
      viewportRef.current?.releasePointerCapture(event.pointerId)
    } catch {
      // 浏览器可能已自动释放指针。
    }
  }

  return (
    <div className="canvas-stage mindmap-stage">
      <div
        className={`canvas-viewport mindmap-viewport${
          transform.scale < 0.6 ? ' is-zoomed-out' : ''
        }`}
        ref={viewportRef}
        onPointerDown={onBackgroundPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={(event) => event.preventDefault()}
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
          <svg className="canvas-edges mindmap-edges" width={1} height={1} aria-hidden="true">
            {layout.edges.map((edge) => (
              <path
                key={edge.childId}
                d={edge.path}
                className={`mindmap-edge branch-${Math.max(edge.branchIndex, 0) % 5}`}
              />
            ))}
          </svg>

          {layout.nodes.map((node) => {
            const selected = node.id === selectedNodeId
            const editing = node.id === editingNodeId
            const branch = node.branchIndex < 0 ? 'root' : `branch-${node.branchIndex % 5}`
            return (
              <div
                key={node.id}
                data-mindmap-node={node.id}
                role="button"
                tabIndex={0}
                aria-label={`主题：${node.text || '未命名主题'}`}
                aria-pressed={selected}
                className={`mindmap-node depth-${Math.min(node.depth, 2)} ${branch}${
                  node.side === 'root' ? ' mindmap-root' : ''
                }${selected ? ' is-selected' : ''}${editing ? ' is-editing' : ''}${
                  node.collapsed ? ' is-collapsed' : ''
                }`}
                style={{
                  left: node.x,
                  top: node.y,
                  width: node.width,
                  height: node.height,
                }}
                onPointerDown={(event) => {
                  event.stopPropagation()
                  selectNode(node.id)
                }}
                onDoubleClick={(event) => {
                  event.stopPropagation()
                  startEditing(node.id)
                }}
                onKeyDown={(event) => {
                  if (editing) return
                  if (event.key === 'Enter' || event.key === 'F2') {
                    event.preventDefault()
                    startEditing(node.id)
                  }
                }}
              >
                {editing && editingNode ? (
                  <textarea
                    className="mindmap-textarea"
                    autoFocus
                    value={editingNode.text}
                    aria-label="主题文本"
                    onFocus={(event) => event.currentTarget.select()}
                    onPointerDown={(event) => event.stopPropagation()}
                    onChange={(event) => {
                      // 组合输入期间不回写，避免 Firefox 的拼音预览被重渲染清空。
                      if ((event.nativeEvent as InputEvent).isComposing) return
                      updateText(node.id, event.target.value)
                    }}
                    onCompositionEnd={(event) => {
                      updateText(node.id, event.currentTarget.value)
                    }}
                    onBlur={() => {
                      setEditingNodeId(null)
                      if (!editingNode.text.trim()) updateText(node.id, '未命名主题')
                    }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        event.currentTarget.blur()
                      }
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        setEditingNodeId(null)
                        window.setTimeout(() => {
                          const id = addSibling(node.id)
                          if (id) setEditingNodeId(id)
                        }, 0)
                      }
                      if (event.key === 'Tab') {
                        event.preventDefault()
                        setEditingNodeId(null)
                        window.setTimeout(() => {
                          const id = addChild(node.id)
                          if (id) setEditingNodeId(id)
                        }, 0)
                      }
                    }}
                  />
                ) : (
                  <span className="mindmap-node-text">{node.text || '未命名主题'}</span>
                )}
                {node.hasChildren && !editing && (
                  <button
                    type="button"
                    className={`mindmap-collapse side-${node.side}`}
                    aria-label={node.collapsed ? `展开 ${node.childCount} 个分支` : '折叠分支'}
                    aria-expanded={!node.collapsed}
                    title={node.collapsed ? `展开 ${node.childCount} 个分支` : '折叠分支'}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => {
                      event.stopPropagation()
                      toggleCollapse(node.id)
                    }}
                  >
                    {node.collapsed ? `+${node.childCount}` : '−'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="canvas-toolbar mindmap-toolbar" role="toolbar" aria-label="导图工具">
        <button
          type="button"
          className="tool"
          aria-label="添加子主题"
          title="添加子主题 (Tab)"
          disabled={!selectedNodeId}
          onClick={addChildAndEdit}
        >
          <Icon name="plus" size={18} />
        </button>
        <button
          type="button"
          className="tool"
          aria-label="添加同级主题"
          title="添加同级主题 (Enter)"
          disabled={!selectedNodeId}
          onClick={addSiblingAndEdit}
        >
          <Icon name="arrow-right" size={18} />
        </button>
        <button
          type="button"
          className="tool"
          aria-label={selectedNode?.collapsed ? '展开分支' : '折叠分支'}
          aria-pressed={Boolean(selectedNode?.collapsed)}
          title={selectedNode?.collapsed ? '展开分支' : '折叠分支'}
          disabled={!selectedNode?.hasChildren}
          onClick={() => selectedNodeId && toggleCollapse(selectedNodeId)}
        >
          <Icon name={selectedNode?.collapsed ? 'chevron-right' : 'chevron-down'} size={18} />
        </button>
        <span className="tool-sep" />
        <div className="menu-anchor">
          <button
            type="button"
            className="tool"
            aria-label="布局方向"
            aria-haspopup="menu"
            aria-expanded={directionMenu}
            title="布局方向"
            onClick={(event) => {
              directionAnchor.current = event.currentTarget
              setDirectionMenu((value) => !value)
            }}
          >
            <Icon name="split" size={18} />
          </button>
          {directionMenu && (
            <Menu
              label="布局方向"
              items={directionItems}
              onClose={() => setDirectionMenu(false)}
              anchorRef={directionAnchor}
            />
          )}
        </div>
        <span className="tool-sep" />
        <button
          type="button"
          className="tool"
          aria-label="撤销"
          title="撤销 (⌘Z)"
          disabled={!history || history.past.length === 0}
          onClick={() => undo(mindmap.id)}
        >
          <Icon name="undo" size={18} />
        </button>
        <button
          type="button"
          className="tool"
          aria-label="重做"
          title="重做 (⌘⇧Z)"
          disabled={!history || history.future.length === 0}
          onClick={() => redo(mindmap.id)}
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
        <button
          type="button"
          className="zoom-value"
          aria-label="重置为 100%"
          title="重置为 100%"
          onClick={() => zoomBy(1 / transform.scale)}
        >
          {Math.round(transform.scale * 100)}%
        </button>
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
          aria-label="导图快捷键"
          aria-pressed={helpOpen}
          title="导图快捷键"
          onClick={() => setHelpOpen((value) => !value)}
        >
          <Icon name="help" />
        </button>
        {helpOpen && (
          <>
            <div className="menu-backdrop" onClick={() => setHelpOpen(false)} />
            <HelpSheet title="导图快捷键" rows={MINDMAP_SHORTCUTS} className="canvas-help-sheet" />
          </>
        )}
      </div>

      {layout.hiddenCount > 0 && (
        <div className="mindmap-hidden-badge">已折叠 {layout.hiddenCount} 个主题</div>
      )}
    </div>
  )
}
