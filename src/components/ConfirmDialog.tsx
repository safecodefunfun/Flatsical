import { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore'

/** 统一确认对话框：仅用于不可撤销且影响大的操作。 */
export function ConfirmDialog() {
  const dialog = useStore((state) => state.dialog)
  const closeDialog = useStore((state) => state.closeDialog)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!dialog) return
    cancelRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeDialog()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input, select, textarea',
      )
      if (!focusable || focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialog, closeDialog])

  if (!dialog) return null

  return (
    <div className="dialog-backdrop" onClick={closeDialog}>
      <div
        ref={dialogRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        aria-describedby="dialog-desc"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id="dialog-title">{dialog.title}</h3>
        <p id="dialog-desc">{dialog.description}</p>
        <div className="dialog-actions">
          <button ref={cancelRef} className="btn" onClick={closeDialog}>
            取消
          </button>
          <button
            className={`btn ${dialog.tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => {
              closeDialog()
              dialog.onConfirm()
            }}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
