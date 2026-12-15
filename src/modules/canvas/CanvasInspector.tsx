import { useStore } from '../../store/useStore'
import { NODE_COLORS, NODE_SHAPES, type CanvasDoc } from '../../types'
import { formatDate } from '../../lib/download'
import { Icon } from '../../components/Icon'
import { InspectorSection } from '../../components/InspectorSection'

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
  const toggleInspector = useStore((state) => state.toggleInspector)

  const selectedNode = canvas.nodes.find((node) => node.id === selectedNodeIds[0]) ?? null
  const selectedEdge = canvas.edges.find((edge) => edge.id === selectedEdgeId) ?? null
  const linkedNotes = notes.filter((note) => canvas.nodes.some((node) => node.noteId === note.id))

  const head = (
    <div className="inspector-head">
      属性
      <span className="spacer" />
      <button
        type="button"
        className="icon-btn"
        aria-label="收起面板"
        onClick={() => toggleInspector('canvas')}
      >
        <Icon name="x" size={14} />
      </button>
    </div>
  )

  if (selectedNodeIds.length > 1) {
    return (
      <aside className="inspector" aria-label="画布属性">
        {head}
        <InspectorSection title="多选" badge={`${selectedNodeIds.length} 个`}>
          <p className="empty-hint">已选择 {selectedNodeIds.length} 个节点。</p>
          <button className="btn btn-block" onClick={() => duplicateSelected()}>
            <Icon name="copy" size={14} />
            复制选中节点
          </button>
          <button className="btn btn-block btn-danger" onClick={() => deleteSelected()}>
            <Icon name="trash" size={14} />
            删除选中节点
          </button>
        </InspectorSection>
        <InspectorSection title="提示">
          <p className="empty-hint">拖动任意一个选中节点会同时移动整组；Shift 点击可增减选择。</p>
        </InspectorSection>
      </aside>
    )
  }

  if (selectedEdge) {
    const from = canvas.nodes.find((node) => node.id === selectedEdge.from.nodeId)
    const to = canvas.nodes.find((node) => node.id === selectedEdge.to.nodeId)
    return (
      <aside className="inspector" aria-label="画布属性">
        {head}
        <InspectorSection title="连线">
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
          <button className="btn btn-block btn-danger" onClick={() => deleteSelected()}>
            <Icon name="trash" size={14} />
            删除连线
          </button>
        </InspectorSection>
        <InspectorSection title="提示">
          <p className="empty-hint">连线会跟随节点移动；拖动节点边缘的锚点即可创建新的连线。</p>
        </InspectorSection>
      </aside>
    )
  }

  if (selectedNode) {
    const linkedNote = notes.find((note) => note.id === selectedNode.noteId) ?? null
    const firstLine = selectedNode.text.split('\n')[0] || '未命名节点'
    return (
      <aside className="inspector" aria-label="画布属性">
        {head}
        <InspectorSection title="节点" badge={SHAPE_LABEL[selectedNode.shape]}>
          <label className="field-label">文本</label>
          <textarea
            className="textarea"
            value={selectedNode.text}
            aria-label="节点文本"
            onFocus={() => useStore.getState().pushHistory(canvas.id)}
            onChange={(event) => updateNode(selectedNode.id, { text: event.target.value }, false)}
          />
          <label className="field-label">形状</label>
          <div className="shape-picker">
            {NODE_SHAPES.map((item) => (
              <button
                key={item.shape}
                type="button"
                className={selectedNode.shape === item.shape ? 'is-active' : ''}
                aria-pressed={selectedNode.shape === item.shape}
                onClick={() => updateNode(selectedNode.id, { shape: item.shape }, true)}
                title={item.label}
              >
                <span className={`s s-${item.shape}`} />
                {item.label}
              </button>
            ))}
          </div>
          <label className="field-label">颜色</label>
          <div className="color-picker">
            {NODE_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={`swatch sw-${color}${selectedNode.color === color ? ' is-active' : ''}`}
                aria-label={`颜色 ${color}`}
                aria-pressed={selectedNode.color === color}
                title={color}
                onClick={() => updateNode(selectedNode.id, { color }, true)}
              />
            ))}
          </div>
        </InspectorSection>

        <InspectorSection title="关联笔记">
          <select
            className="select"
            value={selectedNode.noteId ?? ''}
            aria-label="关联笔记"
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
                className="btn btn-block"
                onClick={() => {
                  setActiveNote(linkedNote.id)
                  setView('notes')
                }}
              >
                <Icon name="file" size={14} />
                打开笔记「{linkedNote.title}」
              </button>
              <button
                className="btn btn-block btn-ghost"
                onClick={() => setNodeNote(selectedNode.id, null)}
              >
                解除关联
              </button>
            </>
          ) : (
            <button className="btn btn-block" onClick={() => createNoteForNode(selectedNode.id)}>
              <Icon name="file" size={14} />
              以「{firstLine.slice(0, 14)}」创建笔记
            </button>
          )}
          <div className="meta-list">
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
        </InspectorSection>

        <InspectorSection title="操作">
          <div className="button-row">
            <button className="btn" onClick={() => duplicateSelected()}>
              复制
            </button>
            <button className="btn btn-danger" onClick={() => deleteSelected()}>
              删除
            </button>
          </div>
        </InspectorSection>
      </aside>
    )
  }

  return (
    <aside className="inspector" aria-label="画布属性">
      {head}
      <InspectorSection title="画布信息">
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
      </InspectorSection>
      <InspectorSection title="画布中的笔记" badge={linkedNotes.length}>
        {linkedNotes.length === 0 ? (
          <p className="empty-hint">还没有节点关联笔记。</p>
        ) : (
          <div className="link-list">
            {linkedNotes.map((note) => (
              <button
                key={note.id}
                className="link-item"
                onClick={() => {
                  setActiveNote(note.id)
                  setView('notes')
                }}
              >
                <Icon name="file" size={12} />
                <span className="link-item-label">{note.title}</span>
              </button>
            ))}
          </div>
        )}
      </InspectorSection>
      <InspectorSection title="操作提示" defaultOpen={false}>
        <p className="empty-hint">
          选中节点后可在这里编辑文本、切换形状与颜色、关联知识库笔记。滚轮平移，⌘ + 滚轮缩放。
        </p>
      </InspectorSection>
    </aside>
  )
}
