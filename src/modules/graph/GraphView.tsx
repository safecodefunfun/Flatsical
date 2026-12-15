import { useMemo, useState } from 'react'
import { useStore } from '../../store/useStore'
import { buildNoteGraph, layoutGraph } from '../../lib/graph'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../components/Icon'

const WIDTH = 960
const HEIGHT = 620

export function GraphView() {
  const notes = useStore((state) => state.data.notes)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const createNote = useStore((state) => state.createNote)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setView = useStore((state) => state.setView)
  const [hovered, setHovered] = useState<string | null>(null)

  const graph = useMemo(() => {
    const built = buildNoteGraph(notes)
    return { ...built, nodes: layoutGraph(built.nodes, built.links, { width: WIDTH, height: HEIGHT }) }
  }, [notes])

  const byId = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes])
  const focusId = hovered ?? activeNoteId
  const neighbors = useMemo(() => {
    const set = new Set<string>()
    if (!focusId) return set
    set.add(focusId)
    for (const link of graph.links) {
      if (link.source === focusId) set.add(link.target)
      if (link.target === focusId) set.add(link.source)
    }
    return set
  }, [focusId, graph.links])

  const isolated = graph.nodes.filter((node) => node.degree === 0).length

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
      <div className="graph-bar">
        <span className="graph-stat">
          {graph.nodes.length} 篇笔记 · {graph.links.length} 条双链 · {isolated} 篇孤立
        </span>
        <span className="graph-hint">悬停高亮邻居，点击或按 Enter 打开笔记</span>
      </div>
      <div className="graph-canvas">
        {graph.links.length === 0 ? (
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
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="graph-svg"
            role="group"
            aria-label="笔记关系图谱"
          >
            <rect width={WIDTH} height={HEIGHT} className="graph-bg" />
            {graph.links.map((link) => {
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
            {graph.nodes.map((node) => {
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
                  onMouseEnter={() => setHovered(node.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(node.id)}
                  onBlur={() => setHovered(null)}
                  onClick={() => {
                    setActiveNote(node.id)
                    setView('notes')
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setActiveNote(node.id)
                      setView('notes')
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
          </svg>
        )}
      </div>
    </main>
  )
}
