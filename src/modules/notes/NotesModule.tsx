import { useMemo, useRef, useState } from 'react'
import { useStore } from '../../store/useStore'
import { NotesSidebar } from '../../components/Sidebar'
import { MarkdownPreview } from '../../components/MarkdownPreview'
import {
  countWords,
  extractCanvasRefs,
  extractNoteTargets,
  extractTags,
  getBacklinks,
  resolveNote,
} from '../../lib/markdown'
import { folderPath } from '../../lib/vault'
import { formatDate, timeAgo } from '../../lib/download'
import type { Note } from '../../types'

function NotesEmptyState() {
  const createNote = useStore((state) => state.createNote)
  return (
    <div className="empty-state">
      <div className="empty-mark">◇</div>
      <h2>开始记录你的想法</h2>
      <p>笔记保存在本地浏览器，支持 Markdown、[[双链]]、#标签 与画布联动。</p>
      <button className="btn primary" onClick={() => createNote()}>
        新建笔记
      </button>
    </div>
  )
}

function NoteEditor({ note }: { note: Note }) {
  const folders = useStore((state) => state.data.folders)
  const canvases = useStore((state) => state.data.canvases)
  const noteMode = useStore((state) => state.noteMode)
  const setNoteMode = useStore((state) => state.setNoteMode)
  const updateNote = useStore((state) => state.updateNote)
  const deleteNote = useStore((state) => state.deleteNote)
  const addNoteToCanvas = useStore((state) => state.addNoteToCanvas)
  const notify = useStore((state) => state.notify)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [insertCanvasId, setInsertCanvasId] = useState('')

  const tags = useMemo(() => extractTags(note.content), [note.content])
  const words = useMemo(() => countWords(note.content), [note.content])
  const path = folderPath(folders, note.folderId)

  const insertAtCursor = (snippet: string) => {
    const textarea = textareaRef.current
    const content = note.content
    if (!textarea) {
      updateNote(note.id, { content: `${content}${snippet}` })
      return
    }
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const next = `${content.slice(0, start)}${snippet}${content.slice(end)}`
    updateNote(note.id, { content: next })
    requestAnimationFrame(() => {
      textarea.focus()
      const position = start + snippet.length
      textarea.setSelectionRange(position, position)
    })
  }

  return (
    <div className="note-editor">
      <header className="note-head">
        <div className="note-breadcrumb">
          <span>知识库</span>
          {path.length > 0 && <> / <span>{path.join(' / ')}</span></>}
          <span className="note-updated">编辑于 {timeAgo(note.updatedAt)}</span>
        </div>
        <input
          className="note-title-input"
          value={note.title}
          placeholder="笔记标题"
          onChange={(event) => {
            // 组合输入期间不回写：Firefox 的拼音预览不在 value 里，重渲染会清空候选。
            if ((event.nativeEvent as InputEvent).isComposing) return
            updateNote(note.id, { title: event.target.value })
          }}
          onCompositionEnd={(event) => {
            updateNote(note.id, { title: event.currentTarget.value })
          }}
        />
        <div className="note-meta-row">
          <label className="select-label">
            文件夹
            <select
              value={note.folderId ?? ''}
              onChange={(event) => updateNote(note.id, { folderId: event.target.value || null })}
            >
              <option value="">未分类</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folderPath(folders, folder.id).join(' / ')}
                </option>
              ))}
            </select>
          </label>
          <span className="meta-chip">{words} 字</span>
          {tags.map((tag) => (
            <span key={tag} className="meta-chip tag">
              #{tag}
            </span>
          ))}
          <span className="meta-spacer" />
          <div className="segmented">
            {(
              [
                ['edit', '编辑'],
                ['split', '分栏'],
                ['preview', '预览'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                className={noteMode === value ? 'active' : ''}
                onClick={() => setNoteMode(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="note-toolbar">
        <button
          className="btn small"
          onClick={() => addNoteToCanvas(note.id)}
          title="把这篇笔记作为节点添加到当前画布"
        >
          添加到画布
        </button>
        <select
          className="inline-select"
          value={insertCanvasId}
          onChange={(event) => {
            const id = event.target.value
            setInsertCanvasId('')
            if (!id) return
            insertAtCursor(`\n\n![[canvas:${id}]]\n\n`)
            notify('已插入画布嵌入')
          }}
        >
          <option value="">插入画布嵌入…</option>
          {canvases.map((canvas) => (
            <option key={canvas.id} value={canvas.id}>
              {canvas.title}
            </option>
          ))}
        </select>
        <button
          className="btn small"
          onClick={() => {
            insertAtCursor('\n\n[[]]')
            requestAnimationFrame(() => {
              const textarea = textareaRef.current
              if (!textarea) return
              const position = textarea.selectionStart - 2
              textarea.setSelectionRange(position, position)
            })
          }}
        >
          插入双链
        </button>
        <span className="meta-spacer" />
        <button
          className="btn small danger"
          onClick={() => {
            if (window.confirm(`删除笔记「${note.title}」？`)) deleteNote(note.id)
          }}
        >
          删除
        </button>
      </div>

      <div className={`note-body mode-${noteMode}`}>
        {noteMode !== 'preview' && (
          <textarea
            ref={textareaRef}
            className="note-textarea"
            value={note.content}
            spellCheck={false}
            placeholder="用 Markdown 开始写作…&#10;&#10;试试输入 [[另一篇笔记]] 或 #标签"
            onChange={(event) => {
              // 组合输入期间不回写：Firefox 的拼音预览不在 value 里，重渲染会清空候选。
              if ((event.nativeEvent as InputEvent).isComposing) return
              updateNote(note.id, { content: event.target.value })
            }}
            onCompositionEnd={(event) => {
              updateNote(note.id, { content: event.currentTarget.value })
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Tab') {
                event.preventDefault()
                insertAtCursor('  ')
              }
            }}
          />
        )}
        {noteMode !== 'edit' && (
          <div className="note-preview">
            <MarkdownPreview content={note.content} />
          </div>
        )}
      </div>
    </div>
  )
}

function NotesInspector({ note }: { note: Note }) {
  const notes = useStore((state) => state.data.notes)
  const canvases = useStore((state) => state.data.canvases)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setActiveTag = useStore((state) => state.setActiveTag)
  const setActiveCanvas = useStore((state) => state.setActiveCanvas)
  const setView = useStore((state) => state.setView)
  const addNoteToCanvas = useStore((state) => state.addNoteToCanvas)

  const backlinks = useMemo(() => getBacklinks(notes, note.id), [notes, note.id])
  const outgoing = useMemo(() => {
    const seen = new Set<string>()
    return extractNoteTargets(note.content)
      .filter((target) => {
        const key = target.toLowerCase()
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .map((target) => ({ target, note: resolveNote(notes, target) }))
  }, [note.content, notes])
  const canvasRefs = useMemo(() => {
    const ids = new Set(extractCanvasRefs(note.content))
    for (const canvas of canvases) {
      if (canvas.nodes.some((node) => node.noteId === note.id)) ids.add(canvas.id)
    }
    return [...ids]
      .map((id) => canvases.find((canvas) => canvas.id === id))
      .filter((canvas): canvas is NonNullable<typeof canvas> => Boolean(canvas))
  }, [note.id, note.content, canvases])

  return (
    <aside className="inspector">
      <section className="inspector-section">
        <h3>笔记信息</h3>
        <div className="meta-list">
          <div>
            <span>创建</span>
            <b>{formatDate(note.createdAt)}</b>
          </div>
          <div>
            <span>更新</span>
            <b>{formatDate(note.updatedAt)}</b>
          </div>
          <div>
            <span>字数</span>
            <b>{countWords(note.content)}</b>
          </div>
        </div>
        <button className="btn full" onClick={() => addNoteToCanvas(note.id)}>
          在画布中创建关联节点
        </button>
      </section>

      <section className="inspector-section">
        <h3>
          反向链接 <span className="count-badge">{backlinks.length}</span>
        </h3>
        {backlinks.length === 0 && <p className="inspector-empty">还没有其他笔记引用本篇。</p>}
        {backlinks.map((source) => (
          <button
            key={source.id}
            className="link-item"
            onClick={() => setActiveNote(source.id)}
            title={source.title}
          >
            <span className="link-arrow">←</span>
            {source.title}
          </button>
        ))}
      </section>

      <section className="inspector-section">
        <h3>
          出链 <span className="count-badge">{outgoing.length}</span>
        </h3>
        {outgoing.length === 0 && <p className="inspector-empty">本篇还没有 [[双链]]。</p>}
        {outgoing.map((item) => (
          <button
            key={item.target}
            className={`link-item${item.note ? '' : ' unresolved'}`}
            onClick={() => item.note && setActiveNote(item.note.id)}
            title={item.target}
          >
            <span className="link-arrow">→</span>
            {item.note ? item.note.title : `${item.target}（未创建）`}
          </button>
        ))}
      </section>

      <section className="inspector-section">
        <h3>关联画布</h3>
        {canvasRefs.length === 0 && <p className="inspector-empty">尚未在画布中引用。</p>}
        {canvasRefs.map((canvas) => (
          <button
            key={canvas.id}
            className="link-item"
            onClick={() => {
              setActiveCanvas(canvas.id)
              setView('canvas')
            }}
          >
            <span className="link-arrow">▦</span>
            {canvas.title}
            <span className="link-meta">{canvas.nodes.length} 节点</span>
          </button>
        ))}
      </section>

      <section className="inspector-section">
        <h3>标签</h3>
        <div className="tag-filter">
          {extractTags(note.content).map((tag) => (
            <button
              key={tag}
              className="tag-chip"
              onClick={() => {
                setActiveTag(tag)
                setView('notes')
              }}
            >
              #{tag}
            </button>
          ))}
          {extractTags(note.content).length === 0 && (
            <p className="inspector-empty">在正文中输入 #标签。</p>
          )}
        </div>
      </section>
    </aside>
  )
}

export function NotesModule() {
  const activeNoteId = useStore((state) => state.activeNoteId)
  const notes = useStore((state) => state.data.notes)
  const note = notes.find((item) => item.id === activeNoteId) ?? null

  return (
    <div className="module-layout">
      <NotesSidebar />
      <main className="main-pane">{note ? <NoteEditor note={note} /> : <NotesEmptyState />}</main>
      {note && <NotesInspector note={note} />}
    </div>
  )
}
