import { useMemo } from 'react'
import { useStore } from '../../store/useStore'
import { getBacklinks } from '../../lib/markdown'
import type { Note } from '../../types'

function excerptOf(content: string, length = 110): string {
  const flat = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/[*_>`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return flat.slice(0, length)
}

/** 双链悬停预览：标题 + 摘要 + 反链数，固定定位在链接附近。 */
export function HoverPreview({ note, anchor }: { note: Note; anchor: DOMRect }) {
  const notes = useStore((state) => state.data.notes)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setView = useStore((state) => state.setView)
  const backlinkCount = useMemo(() => getBacklinks(notes, note.id).length, [notes, note.id])

  const width = 320
  const left = Math.min(Math.max(anchor.left, 12), window.innerWidth - width - 12)
  const top = Math.min(anchor.bottom + 8, window.innerHeight - 168)

  return (
    <span className="hover-preview" role="tooltip" style={{ left, top, width }}>
      <span className="hover-preview-head">
        <span className="hover-preview-title">{note.title}</span>
        <span className="hover-preview-meta">{backlinkCount} 条反链</span>
      </span>
      <span className="hover-preview-excerpt">{excerptOf(note.content) || '（空笔记）'}</span>
      <button
        type="button"
        className="hover-preview-open"
        onClick={() => {
          setActiveNote(note.id)
          setView('notes')
        }}
      >
        打开笔记
      </button>
    </span>
  )
}
