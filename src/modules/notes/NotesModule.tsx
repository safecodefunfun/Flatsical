import { lazy, Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useStore, type NoteMode } from '../../store/useStore'
import { Icon } from '../../components/Icon'
import { Menu, type MenuItemSpec } from '../../components/Menu'
import { EmptyState } from '../../components/EmptyState'
import { ImportButton } from '../../components/ImportButton'
import { InspectorSection } from '../../components/InspectorSection'
import { getNoteScroll, rememberNoteScroll } from '../../lib/prefs'
import {
  backlinkSnippet,
  countWords,
  extractCanvasRefs,
  extractNoteTargets,
  extractTags,
  getBacklinks,
  resolveNote,
} from '../../lib/markdown'
import { folderPath } from '../../lib/paths'
import { formatDate, timeAgo } from '../../lib/download'
import { caretPoint, filterSlashCommands, SlashMenu } from './SlashMenu'
import type { Note } from '../../types'

// Markdown 渲染依赖较重（react-markdown/remark），按需加载，首屏只保留编辑器。
const MarkdownPreview = lazy(() =>
  import('../../components/MarkdownPreview').then((module) => ({
    default: module.MarkdownPreview,
  })),
)

const MODE_LABELS: { mode: NoteMode; label: string; icon: 'book' | 'edit' | 'split' }[] = [
  { mode: 'preview', label: '阅读', icon: 'book' },
  { mode: 'edit', label: '编辑', icon: 'edit' },
  { mode: 'split', label: '分栏', icon: 'split' },
]

function NotesEmptyState() {
  const notes = useStore((state) => state.data.notes)
  const createNote = useStore((state) => state.createNote)
  const createCanvas = useStore((state) => state.createCanvas)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const recent = useMemo(
    () => [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5),
    [notes],
  )

  if (notes.length === 0) {
    return (
      <EmptyState
        icon="notes"
        title="写下第一篇笔记"
        description="笔记保存在本地浏览器，支持 Markdown、[[双链]]、#标签，并可以直接嵌入画布。"
        primary={
          <button className="btn btn-primary" onClick={() => createNote()}>
            <Icon name="plus" size={14} />
            新建笔记
          </button>
        }
        secondary={
          <ImportButton
            className="btn"
            icon={<Icon name="upload" size={14} />}
            label="导入 Markdown"
          />
        }
        tertiary={
          <button className="btn" onClick={() => createCanvas('未命名画布')}>
            <Icon name="canvas" size={14} />
            新建画布
          </button>
        }
        hint="数据只保存在本机 · ⌘S 可立即保存"
      />
    )
  }

  return (
    <EmptyState
      icon="notes"
      title="选择一篇笔记，或新建一篇"
      description="左侧按文件夹与标签组织笔记；⌘/Ctrl 点击双链可以跳转。"
      primary={
        <button className="btn btn-primary" onClick={() => createNote()}>
          <Icon name="plus" size={14} />
          新建笔记
        </button>
      }
    >
      <div className="recent">
        <div className="recent-title">最近编辑</div>
        {recent.map((note) => (
          <button key={note.id} className="recent-row" onClick={() => setActiveNote(note.id)}>
            <Icon name="file" size={14} />
            <span className="recent-label">{note.title}</span>
            <span className="time">{timeAgo(note.updatedAt)}</span>
          </button>
        ))}
      </div>
    </EmptyState>
  )
}

function BacklinksPanel({ note }: { note: Note }) {
  const notes = useStore((state) => state.data.notes)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const [open, setOpen] = useState(true)
  const backlinks = useMemo(() => getBacklinks(notes, note.id), [notes, note.id])

  return (
    <section className="backlinks" aria-label="反向链接">
      <button
        type="button"
        className="backlinks-head"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size={13} />
        反向链接
        <span className="count">{backlinks.length}</span>
      </button>
      {open &&
        (backlinks.length === 0 ? (
          <p className="empty-hint">
            还没有其他笔记引用本篇。试试在别的笔记里写 [[{note.title}]]。
          </p>
        ) : (
          backlinks.map((source) => (
            <button
              key={source.id}
              type="button"
              className="backlink-item"
              onClick={() => setActiveNote(source.id)}
            >
              <span className="backlink-title">
                <Icon name="file" size={13} />
                {source.title}
              </span>
              <span className="backlink-snippet">{backlinkSnippet(source.content, note.title)}</span>
            </button>
          ))
        ))}
    </section>
  )
}

function NoteHeader({
  note,
  insertSnippet,
}: {
  note: Note
  insertSnippet: (snippet: string, caretBack?: number) => void
}) {
  const folders = useStore((state) => state.data.folders)
  const canvases = useStore((state) => state.data.canvases)
  const noteMode = useStore((state) => state.noteMode)
  const setNoteMode = useStore((state) => state.setNoteMode)
  const updateNote = useStore((state) => state.updateNote)
  const deleteNote = useStore((state) => state.deleteNote)
  const addNoteToCanvas = useStore((state) => state.addNoteToCanvas)
  const notify = useStore((state) => state.notify)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuAnchor = useRef<HTMLButtonElement | null>(null)

  const tags = useMemo(() => extractTags(note.content), [note.content])
  const words = useMemo(() => countWords(note.content), [note.content])

  const items: MenuItemSpec[] = [
    { label: '添加到当前画布', icon: 'canvas', onSelect: () => addNoteToCanvas(note.id) },
    { label: '插入双链', icon: 'link', onSelect: () => insertSnippet('\n\n[[]]', 2) },
    {
      label: '删除笔记',
      icon: 'trash',
      danger: true,
      separated: true,
      onSelect: () => deleteNote(note.id),
    },
  ]

  return (
    <header className="note-head">
      <div className="note-page">
        <input
          className="note-title-input"
          value={note.title}
          placeholder="笔记标题"
          aria-label="笔记标题"
          onChange={(event) => {
            // 组合输入期间不回写：Firefox 的拼音预览不在 value 里，重渲染会清空候选。
            if ((event.nativeEvent as InputEvent).isComposing) return
            updateNote(note.id, { title: event.target.value })
          }}
          onCompositionEnd={(event) => {
            updateNote(note.id, { title: event.currentTarget.value })
          }}
        />
        <div className="note-meta">
          <label className="meta-btn" title="移动到文件夹">
            <Icon name="folder" size={12} />
            <select
              className="meta-select"
              value={note.folderId ?? ''}
              aria-label="文件夹"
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
          <span className="dot-sep">·</span>
          <span>更新于 {timeAgo(note.updatedAt)}</span>
          <span className="dot-sep">·</span>
          <span>{words} 字</span>
          {tags.map((tag) => (
            <span key={tag} className="chip chip-accent">
              #{tag}
            </span>
          ))}
          <span className="spacer" />
          <div className="segmented" role="group" aria-label="编辑模式">
            {MODE_LABELS.map((item) => (
              <button
                key={item.mode}
                type="button"
                className={noteMode === item.mode ? 'is-active' : ''}
                aria-pressed={noteMode === item.mode}
                onClick={() => setNoteMode(item.mode)}
              >
                <Icon name={item.icon} size={13} />
                {item.label}
              </button>
            ))}
          </div>
          <div className="menu-anchor">
            <button
              type="button"
              className="icon-btn"
              aria-label="笔记操作"
              aria-expanded={menuOpen}
              onClick={(event) => {
                menuAnchor.current = event.currentTarget
                setMenuOpen((value) => !value)
              }}
            >
              <Icon name="more" />
            </button>
            {menuOpen && (
              <Menu
                label="笔记操作"
                items={items}
                onClose={() => setMenuOpen(false)}
                anchorRef={menuAnchor}
                extra={
                  <label className="menu-field">
                    <span>插入画布嵌入</span>
                    <select
                      className="select"
                      value=""
                      aria-label="选择要嵌入的画布"
                      onChange={(event) => {
                        const id = event.target.value
                        if (!id) return
                        insertSnippet(`\n\n![[canvas:${id}]]\n\n`)
                        notify('已插入画布嵌入')
                        setMenuOpen(false)
                      }}
                    >
                      <option value="">选择画布…</option>
                      {canvases.map((canvas) => (
                        <option key={canvas.id} value={canvas.id}>
                          {canvas.title}
                        </option>
                      ))}
                    </select>
                  </label>
                }
              />
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

function NoteEditor({
  note,
  textareaRef,
}: {
  note: Note
  textareaRef: RefObject<HTMLTextAreaElement>
}) {
  const noteMode = useStore((state) => state.noteMode)
  const updateNote = useStore((state) => state.updateNote)
  const [slash, setSlash] = useState<{
    start: number
    query: string
    x: number
    y: number
    active: number
  } | null>(null)

  const slashItems = useMemo(() => filterSlashCommands(slash?.query ?? ''), [slash?.query])
  const editorPaneRef = useRef<HTMLDivElement>(null)
  const previewPaneRef = useRef<HTMLDivElement>(null)
  const lastScrollRef = useRef<number | null>(null)
  const scrollTimerRef = useRef<number | null>(null)

  // 切换笔记时恢复上次阅读位置；离开时把当前位置写回 UI 偏好。
  useEffect(() => {
    const noteId = note.id
    const top = getNoteScroll(noteId)
    lastScrollRef.current = top
    for (const pane of [editorPaneRef.current, previewPaneRef.current]) {
      if (pane) pane.scrollTop = top
    }
    const textarea = textareaRef.current
    const frame = textarea
      ? requestAnimationFrame(() => {
          if (textarea) textarea.scrollTop = top
        })
      : null
    return () => {
      if (frame !== null) cancelAnimationFrame(frame)
      if (lastScrollRef.current !== null) rememberNoteScroll(noteId, lastScrollRef.current)
    }
  }, [note.id, textareaRef])

  useEffect(
    () => () => {
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current)
    },
    [],
  )

  const rememberScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const top = event.currentTarget.scrollTop
    lastScrollRef.current = top
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current)
    scrollTimerRef.current = window.setTimeout(() => rememberNoteScroll(note.id, top), 400)
  }

  // 编辑器自身的滚动发生在 textarea 内，需要单独记忆。
  const rememberTextScroll = (event: React.UIEvent<HTMLTextAreaElement>) => {
    const top = event.currentTarget.scrollTop
    lastScrollRef.current = top
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current)
    scrollTimerRef.current = window.setTimeout(() => rememberNoteScroll(note.id, top), 400)
  }

  const pickSlash = (commandId: string) => {
    if (!slash) return
    const textarea = textareaRef.current
    const command = slashItems.find((item) => item.id === commandId)
    if (!textarea || !command) return
    const content = note.content
    const end = slash.start + 1 + slash.query.length
    let snippet = command.snippet
    let caretBack = command.caretBack ?? 0
    if (command.id === 'canvas') {
      const canvasId = useStore.getState().activeCanvasId
      if (!canvasId) {
        snippet = '[[]]'
        caretBack = 2
      } else {
        snippet = `![[canvas:${canvasId}]]`
      }
    }
    updateNote(note.id, { content: `${content.slice(0, slash.start)}${snippet}${content.slice(end)}` })
    setSlash(null)
    requestAnimationFrame(() => {
      textarea.focus()
      const position = slash.start + snippet.length - caretBack
      textarea.setSelectionRange(position, position)
    })
  }

  return (
    <div className={`note-body mode-${noteMode}`}>
      {noteMode !== 'preview' && (
        <div className="note-pane" ref={editorPaneRef} onScroll={rememberScroll}>
          <div className="note-page">
            <textarea
              ref={textareaRef}
              className="note-textarea"
              value={note.content}
              spellCheck={false}
              aria-label="笔记正文"
              onScroll={rememberTextScroll}
              placeholder="用 Markdown 开始写作…&#10;&#10;试试输入 [[另一篇笔记]] 或 #标签，输入 / 插入结构化内容"
              onChange={(event) => {
                // 组合输入期间不回写：Firefox 的拼音预览不在 value 里，重渲染会清空候选。
                if ((event.nativeEvent as InputEvent).isComposing) return
                const next = event.target.value
                updateNote(note.id, { content: next })
                const caret = event.target.selectionStart ?? next.length
                const before = next.slice(0, caret)
                const match = /(^|\s)\/([^\s/]*)$/.exec(before)
                if (match) {
                  const start = match.index + match[1].length
                  const point = caretPoint(event.target, caret)
                  setSlash({
                    start,
                    query: match[2],
                    x: point.x,
                    y: point.y + 6,
                    active: 0,
                  })
                } else if (slash) {
                  setSlash(null)
                }
              }}
              onCompositionEnd={(event) => {
                updateNote(note.id, { content: event.currentTarget.value })
              }}
              onBlur={() => setSlash(null)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return
                if (slash) {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault()
                    setSlash({
                      ...slash,
                      active: slashItems.length === 0 ? 0 : (slash.active + 1) % slashItems.length,
                    })
                    return
                  }
                  if (event.key === 'ArrowUp') {
                    event.preventDefault()
                    setSlash({
                      ...slash,
                      active:
                        slashItems.length === 0
                          ? 0
                          : (slash.active - 1 + slashItems.length) % slashItems.length,
                    })
                    return
                  }
                  if (event.key === 'Enter') {
                    if (slashItems.length > 0) {
                      event.preventDefault()
                      pickSlash(slashItems[Math.min(slash.active, slashItems.length - 1)].id)
                    }
                    return
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    setSlash(null)
                    return
                  }
                  if (event.key === 'Tab') {
                    // Tab 交给浏览器移动焦点（斜杠菜单同时关闭），避免键盘焦点被困在正文。
                    setSlash(null)
                    return
                  }
                }
                if (event.key === 'Escape') {
                  // 无菜单时 Esc 直接离开编辑器，作为额外的键盘出口。
                  event.currentTarget.blur()
                }
              }}
            />
            {slash && (
              <SlashMenu
                x={slash.x}
                y={slash.y}
                items={slashItems}
                activeIndex={Math.min(slash.active, Math.max(slashItems.length - 1, 0))}
                onHover={(index) => setSlash({ ...slash, active: index })}
                onPick={(command) => pickSlash(command.id)}
              />
            )}
          </div>
        </div>
      )}
      {noteMode !== 'edit' && (
        <div className="note-pane is-preview" ref={previewPaneRef} onScroll={rememberScroll}>
          <div className="note-page">
            <Suspense
              fallback={
                <div className="preview-loading" role="status">
                  正在渲染预览…
                </div>
              }
            >
              <MarkdownPreview content={note.content} />
            </Suspense>
            <BacklinksPanel note={note} />
          </div>
        </div>
      )}
    </div>
  )
}

function NoteContextPanel({ note }: { note: Note }) {
  const notes = useStore((state) => state.data.notes)
  const canvases = useStore((state) => state.data.canvases)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setActiveCanvas = useStore((state) => state.setActiveCanvas)
  const setView = useStore((state) => state.setView)
  const addNoteToCanvas = useStore((state) => state.addNoteToCanvas)
  const toggleInspector = useStore((state) => state.toggleInspector)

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
    <aside className="inspector" aria-label="笔记上下文">
      <div className="inspector-head">
        上下文
        <span className="spacer" />
        <button
          type="button"
          className="icon-btn"
          aria-label="收起面板"
          onClick={() => toggleInspector('notes')}
        >
          <Icon name="x" size={14} />
        </button>
      </div>

      <InspectorSection title="笔记信息" badge="只读">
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
      </InspectorSection>

      <InspectorSection title="反向链接" badge={backlinks.length} defaultOpen>
        {backlinks.length === 0 ? (
          <p className="empty-hint">还没有其他笔记引用本篇。</p>
        ) : (
          <div className="link-list">
            {backlinks.map((source) => (
              <button
                key={source.id}
                className="link-item"
                onClick={() => setActiveNote(source.id)}
                title={source.title}
              >
                <Icon name="arrow-right" size={12} />
                <span className="link-item-label">{source.title}</span>
              </button>
            ))}
          </div>
        )}
      </InspectorSection>

      <InspectorSection title="出链" badge={outgoing.length} defaultOpen={false}>
        {outgoing.length === 0 ? (
          <p className="empty-hint">本篇还没有 [[双链]]。</p>
        ) : (
          <div className="link-list">
            {outgoing.map((item) => (
              <button
                key={item.target}
                className={`link-item${item.note ? '' : ' is-unresolved'}`}
                onClick={() => item.note && setActiveNote(item.note.id)}
                title={item.target}
              >
                <Icon name="arrow-right" size={12} />
                <span className="link-item-label">
                  {item.note ? item.note.title : `${item.target}（未创建）`}
                </span>
              </button>
            ))}
          </div>
        )}
      </InspectorSection>

      <InspectorSection title="关联画布" badge={canvasRefs.length} defaultOpen={false}>
        {canvasRefs.length === 0 ? (
          <p className="empty-hint">尚未在画布中引用。</p>
        ) : (
          <div className="link-list">
            {canvasRefs.map((canvas) => (
              <button
                key={canvas.id}
                className="link-item"
                onClick={() => {
                  setActiveCanvas(canvas.id)
                  setView('canvas')
                }}
              >
                <Icon name="canvas" size={12} />
                <span className="link-item-label">{canvas.title}</span>
                <span className="link-meta">{canvas.nodes.length} 节点</span>
              </button>
            ))}
          </div>
        )}
      </InspectorSection>

      <InspectorSection title="操作">
        <button className="btn btn-block" onClick={() => addNoteToCanvas(note.id)}>
          <Icon name="canvas" size={14} />
          添加到当前画布
        </button>
      </InspectorSection>
    </aside>
  )
}

export function NotesModule() {
  const activeNoteId = useStore((state) => state.activeNoteId)
  const notes = useStore((state) => state.data.notes)
  const noteMode = useStore((state) => state.noteMode)
  const inspectorOpen = useStore((state) => state.inspectorOpen.notes)
  const updateNote = useStore((state) => state.updateNote)
  const setNoteMode = useStore((state) => state.setNoteMode)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const note = notes.find((item) => item.id === activeNoteId) ?? null

  // 手机宽度默认单栏编辑，避免「编辑 + 预览」上下堆叠占满屏幕。
  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)')
    const apply = () => {
      if (query.matches && useStore.getState().noteMode === 'split') setNoteMode('edit')
    }
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [setNoteMode])

  const insertSnippet = (snippet: string, caretBack = 0) => {
    if (!note) return
    const textarea = textareaRef.current
    const content = note.content
    if (!textarea) {
      updateNote(note.id, { content: `${content}${snippet}` })
      return
    }
    // 编辑器未聚焦时无法拿到可靠的光标位置，直接追加到末尾。
    const atCaret = document.activeElement === textarea
    const start = atCaret ? textarea.selectionStart : content.length
    const end = atCaret ? textarea.selectionEnd : content.length
    updateNote(note.id, {
      content: `${content.slice(0, start)}${snippet}${content.slice(end)}`,
    })
    requestAnimationFrame(() => {
      textarea.focus()
      const position = start + snippet.length - caretBack
      textarea.setSelectionRange(position, position)
    })
  }

  return (
    <>
      <main className={`note-shell${noteMode === 'split' ? ' is-split' : ''}`}>
        {note ? (
          <>
            <NoteHeader note={note} insertSnippet={insertSnippet} />
            <NoteEditor note={note} textareaRef={textareaRef} />
          </>
        ) : (
          <NotesEmptyState />
        )}
      </main>
      {note && inspectorOpen && <NoteContextPanel note={note} />}
    </>
  )
}
