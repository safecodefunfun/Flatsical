import { useRef, useState, type ReactNode } from 'react'
import { ImportDialog } from './ImportDialog'

/**
 * 导入入口：选择文件后先打开预览向导（文件树 + 冲突策略），确认后才写入数据。
 */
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
  const inputRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<File[] | null>(null)

  return (
    <>
      <button type="button" className={className} onClick={() => inputRef.current?.click()}>
        {icon}
        {label}
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".json,.zip,.md,.markdown,.txt"
        className="hidden-input"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const list = event.target.files
          if (list && list.length > 0) setPending(Array.from(list))
          event.target.value = ''
        }}
      />
      {pending && (
        <ImportDialog
          files={pending}
          onClose={() => {
            setPending(null)
            onDone?.()
          }}
        />
      )}
    </>
  )
}
