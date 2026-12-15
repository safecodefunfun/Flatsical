import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import { buildNoteGraph, extractSubgraph, layoutGraph } from '../../lib/graph'
import { collectVaultTags, extractTags } from '../../lib/markdown'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../components/Icon'

const WIDTH = 960
const HEIGHT = 620
const MIN_ZOOM = 0.35
const MAX_ZOOM = 2.4

type Scope = 'all' | 'current1' | 'current2' | 'orphans'

const SCOPES: { value: Scope; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'current1', label: '当前 1 跳' },
  { value: 'current2', label: '当前 2 跳' },
  { value: 'orphans', label: '孤立' },
]

interface Transform {
  x: number
  y: number
  k: number
}

type DragState =
  | { type: 'pan'; startX: number; startY: number; originX: number; originY: number }
  | {
      type: 'node'
      id: string
      startX: number
      startY: number
      originX: number
      originY: number
      moved: boolean
    }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function GraphView() {
  const notes = useStore((state) => state.data.notes)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const createNote = useStore((state) => state.createNote)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setView = useStore((state) => state.setView)
  const [hovered, setHovered] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [scope, setScope] = useState<Scope>('all')
  const [transform, setTransform] = useState<Transform>({ x: 0, y: 0, k: 1 })
  const [overrides, setOverrides] = useState<Record<string, { x: number; y: number }>>({})
  const dragRef = useRef<DragState | null>(null)
  const movedRef = useRef(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)

  const allTags = useMemo(() => collectVaultTags(notes), [notes])

  const filteredNotes = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return notes.filter((note) => {
      if (needle) {
        const haystack = `${note.title}\n${note.content}`.toLowerCase()
        if (!haystack.includes(needle)) return false
      }
      if (selectedTags.length > 0) {
        const noteTags = extractTags(note.content).map((tag) => tag.toLowerCase())
        if (!selectedTags.every((tag) => noteTags.includes(tag.toLowerCase()))) return false
      }
      return true
    })
  }, [notes, query, selectedTags])

  const graphBase = useMemo(() => buildNoteGraph(filteredNotes), [filteredNotes])
  const baseNodes = useMemo(
    () => layoutGraph(graphBase.nodes, graphBase.links, { width: WIDTH, height: HEIGHT }),
    [graphBase],
  )

  const subgraph = useMemo(() => {
    const mapped = extractSubgraph(
      { nodes: baseNodes, links: graphBase.links },
      {
        scope: scope === 'all' ? 'all' : scope === 'orphans' ? 'orphans' : 'current',
        activeNoteId,
        hops: scope === 'current2' ? 2 : 1,
      },
    )
    return mapped
  }, [activeNoteId, baseNodes, graphBase.links, scope])

  const nodes = useMemo(
    () =>
      subgraph.nodes.map((node) =>
        overrides[node.id] ? { ...node, ...overrides[node.id] } : node,
      ),
    [overrides, subgraph.nodes],
  )

  useEffect(() => {
    setOverrides({})
  }, [baseNodes, scope])

  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const focusId = hovered ?? activeNoteId
  const neighbors = useMemo(() => {
    const set = new Set<string>()
    if (!focusId) return set
    set.add(focusId)
    for (const link of subgraph.links) {
      if (link.source === focusId) set.add(link.target)
      if (link.target === focusId) set.add(link.source)
    }
    return set
  }, [focusId, subgraph.links])

  const isolated = nodes.filter((node) => node.degree === 0).length

  const toView = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: ((clientX - rect.left) / rect.width) * WIDTH,
      y: ((clientY - rect.top) / rect.height) * HEIGHT,
    }
  }

  // 滚轮缩放（围绕指针），与画布一致；平移用拖拽背景。
  useEffect(() => {
    const element = canvasRef.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      const svg = svgRef.current
      if (!svg) return
      event.preventDefault()
      const rect = svg.getBoundingClientRect()
      const px = ((event.clientX - rect.left) / rect.width) * WIDTH
      const py = ((event.clientY - rect.top) / rect.height) * HEIGHT
      const factor = Math.exp(-event.deltaY * 0.0015)
      setTransform((previous) => {
        const k = clamp(previous.k * factor, MIN_ZOOM, MAX_ZOOM)
        const ratio = k / previous.k
        return {
          k,
          x: px - (px - previous.x) * ratio,
          y: py - (py - previous.y) * ratio,
        }
      })
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  const zoomBy = (factor: number) => {
    setTransform((previous) => {
      const k = clamp(previous.k * factor, MIN_ZOOM, MAX_ZOOM)
      const ratio = k / previous.k
      const cx = WIDTH / 2
      const cy = HEIGHT / 2
      return { k, x: cx - (cx - previous.x) * ratio, y: cy - (cy - previous.y) * ratio }
    })
  }

  const resetView = () => setTransform({ x: 0, y: 0, k: 1 })

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    const point = toView(event.clientX, event.clientY)
    dragRef.current = {
      type: 'pan',
      startX: point.x,
      startY: point.y,
      originX: transform.x,
      originY: transform.y,
    }
    movedRef.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onNodePointerDown = (event: React.PointerEvent, nodeId: string) => {
    if (event.button !== 0) return
    event.stopPropagation()
    const node = byId.get(nodeId)
    if (!node) return
    const point = toView(event.clientX, event.clientY)
    dragRef.current = {
      type: 'node',
      id: nodeId,
      startX: point.x,
      startY: point.y,
      originX: node.x,
      originY: node.y,
      moved: false,
    }
    movedRef.current = false
    svgRef.current?.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const point = toView(event.clientX, event.clientY)
    if (drag.type === 'pan') {
      const dx = point.x - drag.startX
      const dy = point.y - drag.startY
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) movedRef.current = true
      setTransform((previous) => ({ ...previous, x: drag.originX + dx, y: drag.originY + dy }))
      return
    }
    const dx = (point.x - drag.startX) / transform.k
    const dy = (point.y - drag.startY) / transform.k
    if (!drag.moved && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
      drag.moved = true
      movedRef.current = true
    }
    setOverrides((previous) => ({
      ...previous,
      [drag.id]: { x: drag.originX + dx, y: drag.originY + dy },
    }))
  }

  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = null
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // 指针可能已被浏览器释放。
    }
  }

  const openNote = (noteId: string) => {
    if (movedRef.current) return
    setActiveNote(noteId)
    setView('notes')
  }

  const filtersActive = Boolean(query) || selectedTags.length > 0 || scope !== 'all'

  if (notes.length === 0) {
    return (
      <main className="graph-view">
        <EmptyState
          icon="graph"
          title="图谱由 [[双链]] 生成"
          description="写第一篇笔记，用 [[另一篇笔记]] 建立关联，这里就会出现节点与连线。"
          primary={
            <button className="btn btn-primary" onClick={() => createNote()}>
              <Icon name="plus" size={14} />
              新建笔记
            </button>
          }
          hint="所有关系都来自笔记正文，本地计算，不上传"
        />
      </main>
    )
  }

  return (
    <main className="graph-view">
      <div className="graph-filters">
        <div className="graph-search">
          <Icon name="search" size={14} />
          <input
            value={query}
            aria-label="搜索图谱笔记"
            placeholder="搜索笔记…"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              aria-label="清除搜索"
              onClick={() => setQuery('')}
            >
              <Icon name="x" size={12} />
            </button>
          )}
        </div>
        {allTags.length > 0 && (
          <div className="graph-tags" role="group" aria-label="按标签筛选">
            {allTags.slice(0, 8).map((tag) => {
              const active = selectedTags.some((item) => item.toLowerCase() === tag.tag.toLowerCase())
              return (
                <button
                  key={tag.tag}
                  type="button"
                  className={`chip${active ? ' chip-accent' : ''}`}
                  aria-pressed={active}
                  onClick={() =>
                    setSelectedTags((previous) =>
                      active
                        ? previous.filter((item) => item.toLowerCase() !== tag.tag.toLowerCase())
                        : [...previous, tag.tag],
                    )
                  }
                >
                  #{tag.tag}
                </button>
              )
            })}
          </div>
        )}
        <div className="segmented graph-scope" role="group" aria-label="图谱范围">
          {SCOPES.map((item) => (
            <button
              key={item.value}
              type="button"
              className={scope === item.value ? 'is-active' : ''}
              aria-pressed={scope === item.value}
              onClick={() => setScope(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="graph-stat">
          {nodes.length} 篇 · {subgraph.links.length} 条双链 · {isolated} 篇孤立
        </span>
      </div>

      <div className="graph-canvas" ref={canvasRef}>
        {filtersActive && nodes.length === 0 ? (
          <EmptyState
            icon="graph"
            title="没有符合条件的笔记"
            description={
              scope === 'all'
                ? '换个关键词或标签，或者清除筛选看看全部关系。'
                : '当前范围没有连接；切回「全部」可以查看完整图谱。'
            }
            primary={
              <button
                className="btn btn-primary"
                onClick={() => {
                  setQuery('')
                  setSelectedTags([])
                  setScope('all')
                }}
              >
                清除筛选
              </button>
            }
          />
        ) : !filtersActive && graphBase.links.length === 0 ? (
          <EmptyState
            icon="graph"
            title="还没有双链"
            description="在任意笔记里输入 [[另一篇笔记标题]]，关系图谱就会自动出现连线。"
            primary={
              <button className="btn btn-primary" onClick={() => setView('notes')}>
                去写第一篇笔记
              </button>
            }
          />
        ) : (
          <>
            <svg
              ref={svgRef}
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              className={`graph-svg${transform.k < 0.8 ? ' is-far' : ''}`}
              role="group"
              aria-label="笔记关系图谱"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <rect width={WIDTH} height={HEIGHT} className="graph-bg" />
              <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
                {subgraph.links.map((link) => {
                  const a = byId.get(link.source)
                  const b = byId.get(link.target)
                  if (!a || !b) return null
                  const highlighted =
                    focusId === null || (neighbors.has(link.source) && neighbors.has(link.target))
                  return (
                    <line
                      key={`${link.source}-${link.target}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      className={`graph-link${highlighted ? ' is-highlighted' : ''}`}
                    />
                  )
                })}
                {nodes.map((node) => {
                  const radius = 7 + Math.min(node.degree, 12) * 1.1
                  const highlighted = focusId === null || neighbors.has(node.id)
                  return (
                    <g
                      key={node.id}
                      className={`graph-node${highlighted ? '' : ' is-dimmed'}${
                        node.id === activeNoteId ? ' is-active' : ''
                      }`}
                      transform={`translate(${node.x} ${node.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.title}，${node.degree} 条连接`}
                      onPointerDown={(event) => onNodePointerDown(event, node.id)}
                      onMouseEnter={() => setHovered(node.id)}
                      onMouseLeave={() => setHovered(null)}
                      onFocus={() => setHovered(node.id)}
                      onBlur={() => setHovered(null)}
                      onClick={() => openNote(node.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          movedRef.current = false
                          openNote(node.id)
                        }
                      }}
                    >
                      <circle r={radius + 14} className="graph-node-hit" />
                      <circle r={radius + 7} className="graph-node-halo" />
                      <circle r={radius} className="graph-node-dot" />
                      <text y={radius + 18} textAnchor="middle" className="graph-node-label">
                        {node.title.length > 14 ? `${node.title.slice(0, 14)}…` : node.title}
                      </text>
                      <title>
                        {node.title} · {node.degree} 条连接
                      </title>
                    </g>
                  )
                })}
              </g>
            </svg>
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
                aria-label="重置缩放"
                title="重置为 100%"
                onClick={resetView}
              >
                {Math.round(transform.k * 100)}%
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
            </div>
          </>
        )}
      </div>
    </main>
  )
}
