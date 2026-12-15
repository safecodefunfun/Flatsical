import { useStore } from '../../store/useStore'
import { formatDate } from '../../lib/download'
import { Icon } from '../../components/Icon'
import { InspectorSection } from '../../components/InspectorSection'
import type { MindMapDoc } from '../../types'

export function MindMapInspector({ mindmap }: { mindmap: MindMapDoc }) {
  const selectedNodeId = useStore((state) => state.selectedMindMapNodeId)
  const addChild = useStore((state) => state.addMindMapChild)
  const addSibling = useStore((state) => state.addMindMapSibling)
  const updateText = useStore((state) => state.updateMindMapNodeText)
  const toggleCollapse = useStore((state) => state.toggleMindMapCollapse)
  const deleteNode = useStore((state) => state.deleteMindMapNode)
  const toggleInspector = useStore((state) => state.toggleInspector)

  const node = mindmap.nodes.find((item) => item.id === selectedNodeId) ?? null
  const children = node ? mindmap.nodes.filter((item) => item.parentId === node.id) : []
  const root = mindmap.nodes.find((item) => item.id === mindmap.rootId)
  const firstLevelCount = root
    ? mindmap.nodes.filter((item) => item.parentId === root.id).length
    : 0

  return (
    <aside className="inspector" aria-label="导图属性">
      <div className="inspector-head">
        属性
        <span className="spacer" />
        <button
          type="button"
          className="icon-btn"
          aria-label="收起面板"
          onClick={() => toggleInspector('mindmap')}
        >
          <Icon name="x" size={14} />
        </button>
      </div>

      {node ? (
        <InspectorSection
          title="主题"
          badge={node.id === mindmap.rootId ? '中心主题' : '分支主题'}
        >
          <label className="field-label">文本</label>
          <textarea
            className="textarea"
            value={node.text}
            placeholder="输入主题…"
            aria-label="主题文本"
            onChange={(event) => updateText(node.id, event.target.value)}
            onBlur={() => {
              if (!node.text.trim()) updateText(node.id, '未命名主题')
            }}
          />
          <div className="meta-list">
            <div>
              <span>直接子主题</span>
              <b>{children.length}</b>
            </div>
            <div>
              <span>状态</span>
              <b>{node.collapsed ? '已折叠' : '展开'}</b>
            </div>
          </div>
          <button className="btn btn-block" onClick={() => addChild(node.id)}>
            新增子节点
            <span className="kbd">Tab</span>
          </button>
          <button
            className="btn btn-block"
            disabled={node.id === mindmap.rootId}
            onClick={() => addSibling(node.id)}
          >
            新增同级节点
            <span className="kbd">Enter</span>
          </button>
          <button
            className="btn btn-block"
            disabled={children.length === 0}
            onClick={() => toggleCollapse(node.id)}
          >
            {node.collapsed ? '展开分支' : '折叠分支'}
          </button>
          <button
            className="btn btn-block btn-danger"
            disabled={node.id === mindmap.rootId}
            onClick={() => deleteNode(node.id)}
          >
            删除节点及其子主题
          </button>
        </InspectorSection>
      ) : (
        <InspectorSection title="编辑">
          <p className="empty-hint">点击任意节点以编辑或增删分支。</p>
        </InspectorSection>
      )}

      <InspectorSection title="导图信息">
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
      </InspectorSection>

      <InspectorSection title="快捷键" defaultOpen={false}>
        <ul className="shortcut-list">
          <li>
            <span className="kbd">Tab</span> 新增子节点
          </li>
          <li>
            <span className="kbd">Enter</span> 新增同级节点
          </li>
          <li>
            <span className="kbd">F2</span> / 双击 编辑文本
          </li>
          <li>
            <span className="kbd">Delete</span> 删除节点（可撤销）
          </li>
        </ul>
      </InspectorSection>
    </aside>
  )
}
