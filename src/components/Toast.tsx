import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore'
import { Icon } from './Icon'

/** 全局唯一的反馈条：可带一个操作按钮（撤销），hover 暂停计时。 */
export function Toast() {
  const toast = useStore((state) => state.toast)
  const dismissToast = useStore((state) => state.dismissToast)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    setPaused(false)
  }, [toast?.id])

  useEffect(() => {
    if (!toast || paused) return
    const timer = window.setTimeout(() => dismissToast(), toast.duration)
    return () => window.clearTimeout(timer)
  }, [toast, paused, dismissToast])

  if (!toast) return null

  return (
    <div
      className={`toast toast-${toast.tone}`}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Icon name={toast.tone === 'danger' ? 'alert' : 'check'} />
      <span className="toast-message">{toast.message}</span>
      {toast.action && (
        <button
          className="toast-action"
          onClick={() => {
            toast.action?.run()
            dismissToast()
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button className="toast-close" aria-label="关闭提示" onClick={() => dismissToast()}>
        <Icon name="x" size={14} />
      </button>
    </div>
  )
}
