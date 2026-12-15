import { useState } from 'react'
import { useStore } from '../store/useStore'
import type { ViewMode } from '../types'
import { Icon, type IconName } from './Icon'
import { HelpSheet } from './HelpSheet'
import { GLOBAL_SHORTCUTS } from '../lib/shortcuts'
import { resolveTheme } from '../lib/prefs'

const VIEWS: { view: ViewMode; label: string; icon: IconName }[] = [
  { view: 'notes', label: '知识库', icon: 'notes' },
  { view: 'canvas', label: '画布', icon: 'canvas' },
  { view: 'mindmap', label: '思维导图', icon: 'mindmap' },
  { view: 'graph', label: '关系图谱', icon: 'graph' },
]

export function ViewRail() {
  const view = useStore((state) => state.view)
  const setView = useStore((state) => state.setView)
  const theme = useStore((state) => state.theme)
  const setTheme = useStore((state) => state.setTheme)
  const [helpOpen, setHelpOpen] = useState(false)
  const resolved = resolveTheme(theme)

  return (
    <nav className="rail" aria-label="主视图导航">
      <div className="rail-logo" aria-hidden="true">
        F
      </div>
      {VIEWS.map((item, index) => {
        const active = view === item.view
        return (
          <button
            key={item.view}
            type="button"
            className={`rail-btn${active ? ' is-active' : ''}`}
            aria-label={item.label}
            aria-pressed={active}
            title={`${item.label} (Alt+${index + 1})`}
            onClick={() => setView(item.view)}
          >
            <Icon name={item.icon} size={18} />
          </button>
        )
      })}
      <div className="rail-bottom">
        <button
          type="button"
          className="rail-btn"
          aria-label={resolved === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
          title={resolved === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
          onClick={() => setTheme(resolved === 'dark' ? 'light' : 'dark')}
        >
          <Icon name={resolved === 'dark' ? 'sun' : 'moon'} size={18} />
        </button>
        <div className="rail-help">
          <button
            type="button"
            className={`rail-btn${helpOpen ? ' is-active' : ''}`}
            aria-label="快捷键帮助"
            aria-pressed={helpOpen}
            title="快捷键帮助 (?)"
            onClick={() => setHelpOpen((value) => !value)}
          >
            <Icon name="help" size={18} />
          </button>
          {helpOpen && (
            <>
              <div className="menu-backdrop" onClick={() => setHelpOpen(false)} />
              <HelpSheet title="快捷键" rows={GLOBAL_SHORTCUTS} className="rail-help-sheet" />
            </>
          )}
        </div>
      </div>
    </nav>
  )
}
