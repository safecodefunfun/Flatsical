import { useMemo, useState } from 'react'
import { useStore } from '../../store/useStore'
import { buildNoteGraph, layoutGraph } from '../../lib/graph'

const WIDTH = 960
const HEIGHT = 620

export function GraphView() {
  const notes = useStore((state) => state.data.notes)
  const activeNoteId = useStore((state) => state.activeNoteId)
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

  return (
    <div className="graph-view">
      <header className="graph-head">
        <div>
          <h2>笔记关系图谱</h2>
          <p>
            {graph.nodes.length} 篇笔记 · {graph.links.length} 条双链 · {isolated} 篇孤立笔记
          </p>
        </div>
        <span className="graph-hint">悬停高亮邻居，点击节点打开笔记</span>
      </header>
      <div className="graph-canvas">
        {notes.length === 0 ? (
          <div className="empty-state">
            <div className="empty-mark">◇</div>
            <h2>还没有笔记</h2>
            <p>先去知识库创建笔记，并用 [[双链]] 把它们连接起来。</p>
            <button className="btn primary" onClick={() => setView('notes')}>
              前往知识库
            </button>
          </div>
        ) : (
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="graph-svg" role="img" aria-label="笔记关系图谱">
            <defs>
              <radialGradient id="graph-bg" cx="50%" cy="45%" r="70%">
                <stop offset="0%" stopColor="#161d29" />
                <stop offset="100%" stopColor="#0d1117" />
              </radialGradient>
            </defs>
            <rect width={WIDTH} height={HEIGHT} fill="url(#graph-bg)" />
            {graph.links.map((link) => {
              const a = byId.get(link.source)
              const b = byId.get(link.target)
              if (!a || !b) return null
              const highlighted =
                focusId === null ||
                (neighbors.has(link.source) && neighbors.has(link.target))
              return (
                <line
                  key={`${link.source}-${link.target}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  className={`graph-link${highlighted ? ' highlighted' : ''}`}
                />
              )
            })}
            {graph.nodes.map((node) => {
              const radius = 7 + Math.min(node.degree, 12) * 1.1
              const highlighted = focusId === null || neighbors.has(node.id)
              return (
                <g
                  key={node.id}
                  className={`graph-node${highlighted ? '' : ' dimmed'}${
                    node.id === activeNoteId ? ' active' : ''
                  }`}
                  transform={`translate(${node.x} ${node.y})`}
                  onMouseEnter={() => setHovered(node.id)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    setActiveNote(node.id)
                    setView('notes')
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
    </div>
  )
}
