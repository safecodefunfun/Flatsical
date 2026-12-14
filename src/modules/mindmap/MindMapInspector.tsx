import { useStore } from '../../store/useStore'
import { formatDate } from '../../lib/download'
import type { MindMapDoc } from '../../types'

export function MindMapInspector({ mindmap }: { mindmap: MindMapDoc }) {
  const selectedNodeId = useStore((state) => state.selectedMindMapNodeId)
  const addChild = useStore((state) => state.addMindMapChild)
  const addSibling = useStore((state) => state.addMindMapSibling)
  const updateText = useStore((state) => state.updateMindMapNodeText)
  const toggleCollapse = useStore((state) => state.toggleMindMapCollapse)
  const deleteNode = useStore((state) => state.deleteMindMapNode)

  const node = mindmap.nodes.find((item) => item.id === selectedNodeId) ?? null
  const children = node ? mindmap.nodes.filter((item) => item.parentId === node.id) : []
  const root = mindmap.nodes.find((item) => item.id === mindmap.rootId)
  const firstLevelCount = root
    ? mindmap.nodes.filter((item) => item.parentId === root.id).length
    : 0

  return (
    <aside className="inspector">
      {node ? (
        <>
          <section className="inspector-section">
            <h3>
              主题
              <span className="shape-badge">
                {node.id === mindmap.rootId ? '中心主题' : '分支主题'}
              </span>
            </h3>
            <label className="field-label">文本</label>
            <textarea
              className="inspector-textarea"
              value={node.text}
              placeholder="输入主题…"
              onChange={(event) => updateText(node.id, event.target.value)}
              onBlur={() => {
                if (!node.text.trim()) updateText(node.id, '未命名主题')
              }}
            />
            <div className="meta-list compact">
              <div>
                <span>直接子主题</span>
                <b>{children.length}</b>
              </div>
              <div>
                <span>状态</span>
                <b>{node.collapsed ? '已折叠' : '展开'}</b>
              </div>
            </div>
            <button className="btn full" onClick={() => addChild(node.id)}>
              新增子节点（Tab）
            </button>
            <button
              className="btn full"
              disabled={node.id === mindmap.rootId}
              onClick={() => addSibling(node.id)}
            >
              新增同级节点（Enter）
            </button>
            <button
              className="btn full"
              disabled={children.length === 0}
              onClick={() => toggleCollapse(node.id)}
            >
              {node.collapsed ? '展开分支' : '折叠分支'}
            </button>
            <button
              className="btn full danger"
              disabled={node.id === mindmap.rootId}
              onClick={() => deleteNode(node.id)}
            >
              删除节点及其子主题
            </button>
          </section>
          <section className="inspector-section">
            <h3>布局说明</h3>
            <p className="inspector-hint">
              节点位置由层级自动计算：中心主题居中，一级分支左右展开，更深的层级继续向外排列。
            </p>
          </section>
        </>
      ) : (
        <section className="inspector-section">
          <h3>思维导图</h3>
          <p className="inspector-empty">点击任意节点以编辑或增删分支。</p>
        </section>
      )}

      <section className="inspector-section">
        <h3>导图信息</h3>
        <div className="meta-list">
          <div>
            <span>主题总数</span>
            <b>{mindmap.nodes.length}</b>
          </div>
          <div>
            <span>一级分支</span>
            <b>{firstLevelCount}</b>
          </div>
          <div>
            <span>创建</span>
            <b>{formatDate(mindmap.createdAt)}</b>
          </div>
          <div>
            <span>更新</span>
            <b>{formatDate(mindmap.updatedAt)}</b>
          </div>
        </div>
      </section>

      <section className="inspector-section">
        <h3>快捷键</h3>
        <ul className="shortcut-list">
          <li>
            <kbd>Tab</kbd> 新增子节点
          </li>
          <li>
            <kbd>Enter</kbd> 新增同级节点
          </li>
          <li>
            <kbd>F2</kbd> / 双击 编辑文本
          </li>
          <li>
            <kbd>Delete</kbd> 删除节点
          </li>
          <li>
            <kbd>Esc</kbd> 取消选择
          </li>
        </ul>
      </section>
    </aside>
  )
}
