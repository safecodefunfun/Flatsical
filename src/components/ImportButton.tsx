import { useRef, useState, type ReactNode } from 'react'
import { useStore } from '../store/useStore'
import { importVaultFiles } from '../lib/vault'

export function ImportButton({
  label = '导入…',
  className = 'btn',
  icon,
  onDone,
}: {
  label?: string
  className?: string
  icon?: ReactNode
  onDone?: () => void
}) {
  const replaceData = useStore((state) => state.replaceData)
  const mergeData = useStore((state) => state.mergeData)
  const setView = useStore((state) => state.setView)
  const notify = useStore((state) => state.notify)
  const openDialog = useStore((state) => state.openDialog)
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setBusy(true)
    try {
      const outcome = await importVaultFiles(Array.from(files))
      if (outcome.mode === 'replace') {
        openDialog({
          title: '覆盖当前知识库？',
          description:
            '导入完整快照会覆盖现有的笔记、画布与导图，覆盖后无法撤销。建议先导出 JSON 备份。',
          confirmLabel: '覆盖导入',
          tone: 'danger',
          onConfirm: () => {
            replaceData(outcome.data)
            setView('notes')
            notify(outcome.message)
          },
        })
      } else {
        mergeData(outcome.data)
        if (outcome.data.notes[0]) {
          useStore.getState().setActiveNote(outcome.data.notes[0].id)
        }
        setView('notes')
        notify(outcome.message)
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : '导入失败', { tone: 'danger' })
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
      onDone?.()
    }
  }

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {icon}
        {busy ? '正在导入…' : label}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".json,.zip,.md,.markdown,.txt"
        className="hidden-input"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => handleFiles(event.target.files)}
      />
    </>
  )
}
