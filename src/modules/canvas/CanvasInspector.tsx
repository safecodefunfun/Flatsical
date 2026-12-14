import { useStore } from '../../store/useStore'
import { NODE_COLORS, NODE_SHAPES, type CanvasDoc } from '../../types'
import { formatDate } from '../../lib/download'

const SHAPE_LABEL: Record<string, string> = {
  rect: '矩形',
  rounded: '圆角矩形',
  ellipse: '椭圆',
  sticky: '便签',
  text: '文本',
}

export function CanvasInspector({ canvas }: { canvas: CanvasDoc }) {
  const notes = useStore((state) => state.data.notes)
  const selectedNodeIds = useStore((state) => state.selectedNodeIds)
  const selectedEdgeId = useStore((state) => state.selectedEdgeId)
  const updateNode = useStore((state) => state.updateNode)
  const setNodeNote = useStore((state) => state.setNodeNote)
  const createNoteForNode = useStore((state) => state.createNoteForNode)
  const deleteSelected = useStore((state) => state.deleteSelected)
  const duplicateSelected = useStore((state) => state.duplicateSelected)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setView = useStore((state) => state.setView)

  const selectedNode = canvas.nodes.find((node) => node.id === selectedNodeIds[0]) ?? null
  const selectedEdge = canvas.edges.find((edge) => edge.id === selectedEdgeId) ?? null
  const linkedNotes = notes.filter((note) =>
    canvas.nodes.some((node) => node.noteId === note.id),
  )

  if (selectedNodeIds.length > 1) {
    return (
      <aside className="inspector">
        <section className="inspector-section">
          <h3>多选</h3>
          <p className="inspector-empty">已选择 {selectedNodeIds.length} 个节点。</p>
          <button className="btn full" onClick={() => duplicateSelected()}>
            复制选中节点
          </button>
          <button className="btn full danger" onClick={() => deleteSelected()}>
            删除选中节点
          </button>
        </section>
        <section className="inspector-section">
          <h3>提示</h3>
          <p className="inspector-hint">拖动任意一个选中节点会同时移动整组；按住 Shift 点击可增减选择。</p>
        </section>
      </aside>
    )
  }

  if (selectedEdge) {
    const from = canvas.nodes.find((node) => node.id === selectedEdge.from.nodeId)
    const to = canvas.nodes.find((node) => node.id === selectedEdge.to.nodeId)
    return (
      <aside className="inspector">
        <section className="inspector-section">
          <h3>连线</h3>
          <div className="meta-list">
            <div>
              <span>起点</span>
              <b>{from?.text.split('\n')[0] || '未知节点'}</b>
            </div>
            <div>
              <span>终点</span>
              <b>{to?.text.split('\n')[0] || '未知节点'}</b>
            </div>
            <div>
              <span>锚点</span>
              <b>
                {selectedEdge.from.anchor} → {selectedEdge.to.anchor}
              </b>
            </div>
          </div>
          <button className="btn full danger" onClick={() => deleteSelected()}>
            删除连线
          </button>
        </section>
        <section className="inspector-section">
          <h3>提示</h3>
          <p className="inspector-hint">
            连线会跟随节点移动。选择节点后拖动边缘的锚点圆点即可创建新的连线。
          </p>
        </section>
      </aside>
    )
  }

  if (selectedNode) {
    const linkedNote = notes.find((note) => note.id === selectedNode.noteId) ?? null
    const firstLine = selectedNode.text.split('\n')[0] || '未命名节点'
    return (
      <aside className="inspector">
        <section className="inspector-section">
          <h3>
            节点
            <span className="shape-badge">{SHAPE_LABEL[selectedNode.shape]}</span>
          </h3>
          <label className="field-label">文本</label>
          <textarea
            className="inspector-textarea"
            value={selectedNode.text}
            onFocus={() => useStore.getState().pushHistory(canvas.id)}
            onChange={(event) => updateNode(selectedNode.id, { text: event.target.value }, false)}
          />
          <label className="field-label">形状</label>
          <div className="shape-picker">
            {NODE_SHAPES.map((item) => (
              <button
                key={item.shape}
                className={selectedNode.shape === item.shape ? 'active' : ''}
                onClick={() => updateNode(selectedNode.id, { shape: item.shape }, true)}
                title={item.label}
              >
                <span className={`shape-preview shape-${item.shape}`} />
                {item.label}
              </button>
            ))}
          </div>
          <label className="field-label">颜色</label>
          <div className="color-picker">
            {NODE_COLORS.map((color) => (
              <button
                key={color}
                className={`color-swatch color-${color}${
                  selectedNode.color === color ? ' active' : ''
                }`}
                title={color}
                onClick={() => updateNode(selectedNode.id, { color }, true)}
              />
            ))}
          </div>
        </section>

        <section className="inspector-section">
          <h3>关联笔记</h3>
          <select
            className="wide-select"
            value={selectedNode.noteId ?? ''}
            onChange={(event) => setNodeNote(selectedNode.id, event.target.value || null)}
          >
            <option value="">不关联笔记</option>
            {notes.map((note) => (
              <option key={note.id} value={note.id}>
                {note.title}
              </option>
            ))}
          </select>
          {linkedNote ? (
            <>
              <button
                className="btn full"
                onClick={() => {
                  setActiveNote(linkedNote.id)
                  setView('notes')
                }}
              >
                打开笔记「{linkedNote.title}」
              </button>
              <button
                className="btn full subtle"
                onClick={() => setNodeNote(selectedNode.id, null)}
              >
                解除关联
              </button>
            </>
          ) : (
            <button className="btn full" onClick={() => createNoteForNode(selectedNode.id)}>
              以「{firstLine.slice(0, 14)}」创建笔记
            </button>
          )}
          <div className="meta-list compact">
            <div>
              <span>位置</span>
              <b>
                x={Math.round(selectedNode.x)}, y={Math.round(selectedNode.y)}
              </b>
            </div>
            <div>
              <span>尺寸</span>
              <b>
                {Math.round(selectedNode.width)} × {Math.round(selectedNode.height)}
              </b>
            </div>
          </div>
        </section>

        <section className="inspector-section">
          <div className="button-row">
            <button className="btn" onClick={() => duplicateSelected()}>
              复制
            </button>
            <button className="btn danger" onClick={() => deleteSelected()}>
              删除
            </button>
          </div>
        </section>
      </aside>
    )
  }

  return (
    <aside className="inspector">
      <section className="inspector-section">
        <h3>画布信息</h3>
        <div className="meta-list">
          <div>
            <span>节点</span>
            <b>{canvas.nodes.length}</b>
          </div>
          <div>
            <span>连线</span>
            <b>{canvas.edges.length}</b>
          </div>
          <div>
            <span>创建</span>
            <b>{formatDate(canvas.createdAt)}</b>
          </div>
          <div>
            <span>更新</span>
            <b>{formatDate(canvas.updatedAt)}</b>
          </div>
        </div>
      </section>
      <section className="inspector-section">
        <h3>画布中的笔记</h3>
        {linkedNotes.length === 0 && <p className="inspector-empty">还没有节点关联笔记。</p>}
        {linkedNotes.map((note) => (
          <button
            key={note.id}
            className="link-item"
            onClick={() => {
              setActiveNote(note.id)
              setView('notes')
            }}
          >
            <span className="link-arrow">◇</span>
            {note.title}
          </button>
        ))}
      </section>
      <section className="inspector-section">
        <h3>操作提示</h3>
        <p className="inspector-hint">
          选中节点后可在这里编辑文本、切换形状与颜色、关联知识库笔记。连线会自动跟随节点移动。
        </p>
      </section>
    </aside>
  )
}
