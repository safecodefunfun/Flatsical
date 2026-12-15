import { useMemo } from 'react'
import { useStore } from '../../store/useStore'
import { MindMapStage } from './MindMapStage'
import { MindMapInspector } from './MindMapInspector'
import { EmptyState } from '../../components/EmptyState'
import { Icon } from '../../components/Icon'
import { timeAgo } from '../../lib/download'

export function MindMapModule() {
  const mindmaps = useStore((state) => state.data.mindmaps)
  const activeMindMapId = useStore((state) => state.activeMindMapId)
  const inspectorOpen = useStore((state) => state.inspectorOpen.mindmap)
  const createMindMap = useStore((state) => state.createMindMap)
  const setActiveMindMap = useStore((state) => state.setActiveMindMap)

  const mindmap = mindmaps.find((item) => item.id === activeMindMapId) ?? mindmaps[0] ?? null
  const recent = useMemo(
    () => [...mindmaps].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5),
    [mindmaps],
  )

  if (!mindmap) {
    return (
      <main className="main-pane mindmap-main">
        <EmptyState
          icon="mindmap"
          title="用模板开始第一张导图"
          description="自动生成中心主题与 4 个分支，按层级自动布局，打开即可输入。"
          primary={
            <button className="btn btn-primary" onClick={() => createMindMap()}>
              <Icon name="plus" size={14} />
              使用导图模板
            </button>
          }
          hint="Tab 新增子主题 · Enter 新增同级 · F2 编辑"
        >
          {recent.length > 0 && (
            <div className="recent">
              <div className="recent-title">最近编辑</div>
              {recent.map((item) => (
                <button
                  key={item.id}
                  className="recent-row"
                  onClick={() => setActiveMindMap(item.id)}
                >
                  <Icon name="mindmap" size={14} />
                  <span className="recent-label">{item.title}</span>
                  <span className="time">{timeAgo(item.updatedAt)}</span>
                </button>
              ))}
            </div>
          )}
        </EmptyState>
      </main>
    )
  }

  return (
    <>
      <main className="main-pane mindmap-main">
        <MindMapStage mindmap={mindmap} />
      </main>
      {inspectorOpen && <MindMapInspector mindmap={mindmap} />}
    </>
  )
}
