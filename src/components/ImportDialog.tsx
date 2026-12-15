import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { Icon } from './Icon'
import { findTitleConflicts, planVaultMerge, type MergeStrategy } from '../lib/merge'
import type { ImportOutcome } from '../lib/vault'

const STRATEGIES: { key: MergeStrategy; label: string; description: string }[] = [
  { key: 'duplicate', label: '保留两者', description: '同名笔记作为新笔记导入' },
  { key: 'skip', label: '跳过同名', description: '已存在的标题保持原样' },
  { key: 'overwrite', label: '覆盖同名', description: '用导入内容替换同名笔记正文' },
]

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function relativePath(file: File): string {
  return (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
}

/** 导入向导：先预览文件树与解析结果，再选择冲突策略，避免大批量导入失控。 */
export function ImportDialog({ files, onClose }: { files: File[]; onClose: () => void }) {
  const data = useStore((state) => state.data)
  const replaceData = useStore((state) => state.replaceData)
  const mergeData = useStore((state) => state.mergeData)
  const setView = useStore((state) => state.setView)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const notify = useStore((state) => state.notify)
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [strategy, setStrategy] = useState<MergeStrategy>('duplicate')
  const [busy, setBusy] = useState(true)
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    setError(null)
    import('../lib/vault')
      .then((module) => module.importVaultFiles(files))
      .then((result) => {
        if (!cancelled) setOutcome(result)
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '导入失败')
      })
      .finally(() => {
        if (!cancelled) setBusy(false)
      })
    return () => {
      cancelled = true
    }
  }, [files])

  useEffect(() => {
    cancelRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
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
  }, [onClose])

  const conflicts = useMemo(
    () => (outcome && outcome.mode === 'merge' ? findTitleConflicts(data, outcome.data) : []),
    [data, outcome],
  )

  const plan = useMemo(
    () => (outcome && outcome.mode === 'merge' ? planVaultMerge(data, outcome.data, strategy) : null),
    [data, outcome, strategy],
  )

  const tree = useMemo(() => {
    const groups = new Map<string, { name: string; size: number }[]>()
    for (const file of files) {
      const path = relativePath(file)
      const segments = path.split('/')
      segments.pop()
      const dir = segments.join('/') || '本次选择'
      const list = groups.get(dir) ?? []
      list.push({ name: file.name, size: file.size })
      groups.set(dir, list)
    }
    return [...groups.entries()]
  }, [files])

  const confirm = () => {
    if (!outcome) return
    if (outcome.mode === 'replace') {
      replaceData(outcome.data)
      setView('notes')
      notify(outcome.message, { tone: 'success' })
      onClose()
      return
    }
    if (!plan) return
    mergeData(outcome.data, strategy)
    setView('notes')
    const first = outcome.data.notes[0]
    if (first && plan.data.notes.some((note) => note.id === first.id)) setActiveNote(first.id)
    const parts = [`已导入 ${plan.addedNotes} 篇`]
    if (plan.updatedNotes > 0) parts.push(`更新 ${plan.updatedNotes} 篇`)
    if (plan.skippedNotes > 0) parts.push(`跳过 ${plan.skippedNotes} 篇`)
    notify(parts.join('，'), { tone: 'success' })
    onClose()
  }

  const confirmLabel = outcome?.mode === 'replace' ? '覆盖并导入' : '导入'

  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <div
        ref={dialogRef}
        className="dialog dialog-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        aria-busy={busy}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h3 id="import-title">导入预览</h3>

        {busy ? (
          <div className="import-loading" role="status">
            <span className="spinner" aria-hidden="true" />
            正在解析文件…
          </div>
        ) : error ? (
          <div className="import-error" role="alert">
            <Icon name="alert" size={14} />
            {error}
          </div>
        ) : outcome ? (
          <div className="import-body">
            <section className="import-section" aria-label="文件清单">
              <h4>文件清单（{files.length}）</h4>
              <div className="import-tree">
                {tree.map(([dir, entries]) => (
                  <div key={dir} className="import-tree-group">
                    <div className="import-tree-folder">
                      <Icon name="folder" size={13} />
                      {dir}
                    </div>
                    {entries.map((entry, index) => (
                      <div key={`${entry.name}-${index}`} className="import-tree-file">
                        <Icon name="file" size={12} />
                        <span className="import-file-name">{entry.name}</span>
                        <span className="import-file-size">{formatBytes(entry.size)}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>

            <section className="import-section" aria-label="解析结果">
              <h4>解析结果</h4>
              <div className="import-stats">
                <span>{outcome.data.notes.length} 篇笔记</span>
                <span>{outcome.data.folders.length} 个文件夹</span>
                <span>{outcome.data.canvases.length} 个画布</span>
                <span>{outcome.data.mindmaps?.length ?? 0} 张导图</span>
              </div>
              {outcome.mode === 'replace' ? (
                <p className="import-warning">
                  <Icon name="alert" size={13} />
                  完整快照会覆盖当前知识库（{data.notes.length} 篇笔记），覆盖后不可撤销，建议先导出 JSON 备份。
                </p>
              ) : conflicts.length > 0 ? (
                <div className="import-conflicts">
                  <p>
                    {conflicts.length} 篇笔记与现有标题重名：
                    {conflicts.slice(0, 4).map((item) => item.title).join('、')}
                    {conflicts.length > 4 ? ' 等' : ''}
                  </p>
                  <div className="segmented" role="group" aria-label="冲突处理策略">
                    {STRATEGIES.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className={strategy === item.key ? 'is-active' : ''}
                        aria-pressed={strategy === item.key}
                        title={item.description}
                        onClick={() => setStrategy(item.key)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <p className="import-strategy-hint">
                    {STRATEGIES.find((item) => item.key === strategy)?.description}
                  </p>
                </div>
              ) : (
                <p className="import-note">没有同名冲突，将直接合并到当前知识库。</p>
              )}
            </section>
          </div>
        ) : null}

        <div className="dialog-actions">
          <button ref={cancelRef} type="button" className="btn" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className={`btn ${outcome?.mode === 'replace' ? 'btn-danger' : 'btn-primary'}`}
            disabled={busy || Boolean(error) || !outcome}
            onClick={confirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
