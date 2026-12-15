import { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore'
import { Icon } from './Icon'
import { CANVAS_SHORTCUTS, GLOBAL_SHORTCUTS, GRAPH_SHORTCUTS, MINDMAP_SHORTCUTS } from '../lib/shortcuts'

const GROUPS: { title: string; rows: { label: string; keys: string[] }[] }[] = [
  { title: '全局', rows: GLOBAL_SHORTCUTS },
  { title: '画布', rows: CANVAS_SHORTCUTS },
  { title: '思维导图', rows: MINDMAP_SHORTCUTS },
  { title: '关系图谱', rows: GRAPH_SHORTCUTS },
]

/** 全局快捷键帮助浮层：`?` 或左下角帮助按钮打开，替代常驻长句提示。 */
export function ShortcutSheet() {
  const open = useStore((state) => state.shortcutsOpen)
  const close = useStore((state) => state.closeShortcuts)
  const closeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === '?') {
        event.preventDefault()
        close()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [close, open])

  if (!open) return null

  return (
    <div className="sheet-backdrop" onMouseDown={close}>
      <div
        className="shortcut-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcut-sheet-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="shortcut-sheet-head">
          <h2 id="shortcut-sheet-title">快捷键</h2>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn"
            aria-label="关闭快捷键面板"
            onClick={close}
          >
            <Icon name="x" size={14} />
          </button>
        </div>
        <div className="shortcut-grid">
          {GROUPS.map((group) => (
            <section key={group.title} className="shortcut-group" aria-label={group.title}>
              <h3>{group.title}</h3>
              {group.rows.map((row) => (
                <div key={row.label} className="help-row">
                  <span>{row.label}</span>
                  <span className="keys">
                    {row.keys.map((key) => (
                      <span key={key} className="kbd">
                        {key}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </section>
          ))}
        </div>
        <p className="shortcut-foot">
          按 <span className="kbd">?</span> 随时打开，<span className="kbd">Esc</span> 关闭
        </p>
      </div>
    </div>
  )
}
