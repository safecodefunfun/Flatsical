import { useStore } from '../store/useStore'
import { Icon } from './Icon'

export function SaveStatus({
  onExportBackup,
  compact = false,
}: {
  onExportBackup?: () => void
  compact?: boolean
}) {
  const status = useStore((state) => state.saveStatus)

  if (status === 'error') {
    return (
      <div className={`save-state is-error${compact ? ' is-compact' : ''}`} role="alert">
        <Icon name="alert" size={12} />
        <span>本地存储不可用，修改未保存</span>
        {onExportBackup && (
          <button type="button" className="save-action" onClick={onExportBackup}>
            导出备份
          </button>
        )}
      </div>
    )
  }

  return (
    <span className={`save-state${compact ? ' is-compact' : ''}`} role="status" aria-live="polite">
      {status === 'saving' ? <span className="spinner" aria-hidden="true" /> : <Icon name="check" size={12} />}
      <span>{status === 'saving' ? '保存中…' : status === 'saved' ? '已保存 · 刚刚' : '已保存'}</span>
    </span>
  )
}
