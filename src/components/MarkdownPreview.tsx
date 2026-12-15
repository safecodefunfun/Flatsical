import {
  Children,
  isValidElement,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useStore } from '../store/useStore'
import { remarkFlatsicalWiki, resolveNote } from '../lib/markdown'
import type { CanvasDoc, Note } from '../types'
import { CanvasThumbnail } from './CanvasThumbnail'
import { Icon } from './Icon'
import { HoverPreview } from '../modules/notes/HoverPreview'

interface ParsedHref {
  kind: 'note' | 'canvas' | 'tag'
  value: string
}

function parseHref(href?: string): ParsedHref | null {
  if (!href || !href.startsWith('flatsical:')) return null
  const rest = href.slice('flatsical:'.length)
  const slash = rest.indexOf('/')
  if (slash < 0) return null
  const kind = rest.slice(0, slash)
  const value = decodeURIComponent(rest.slice(slash + 1))
  if (kind === 'note' || kind === 'canvas' || kind === 'tag') return { kind, value }
  return null
}

function CanvasEmbedCard({ canvasId }: { canvasId: string }) {
  const canvas = useStore((state) =>
    state.data.canvases.find((item) => item.id === canvasId),
  )
  const setActiveCanvas = useStore((state) => state.setActiveCanvas)
  const setView = useStore((state) => state.setView)
  if (!canvas) {
    return <span className="embed-card is-missing">画布不存在：{canvasId}</span>
  }
  return (
    <span className="embed-card">
      <span className="embed-head">
        <Icon name="canvas" />
        <span className="embed-title">{canvas.title}</span>
        <span className="embed-meta">
          {canvas.nodes.length} 节点 · {canvas.edges.length} 连线
        </span>
      </span>
      <CanvasThumbnail canvas={canvas} height={110} />
      <span className="embed-foot">
        <button
          className="btn btn-sm"
          onClick={() => {
            setActiveCanvas(canvas.id)
            setView('canvas')
          }}
        >
          打开画布
        </button>
      </span>
    </span>
  )
}

function NoteEmbedCard({ target }: { target: string }) {
  const notes = useStore((state) => state.data.notes)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setView = useStore((state) => state.setView)
  const setActiveTag = useStore((state) => state.setActiveTag)
  const note = resolveNote(notes, target)
  if (!note) {
    return <span className="embed-card is-missing">笔记不存在：{target}</span>
  }
  const excerpt = note.content
    .replace(/^#.*$/gm, '')
    .replace(/[#>*`[\]!_|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
  return (
    <span className="note-embed">
      <button
        className="note-embed-title"
        onClick={() => {
          setActiveTag(null)
          setActiveNote(note.id)
          setView('notes')
        }}
      >
        {note.title}
      </button>
      <span className="note-embed-excerpt">{excerpt || '（空笔记）'}</span>
    </span>
  )
}

function openTarget(
  event: MouseEvent<HTMLButtonElement>,
  href: string,
  notes: Note[],
  canvases: CanvasDoc[],
  actions: {
    setActiveNote: (id: string) => void
    setActiveTag: (tag: string | null) => void
    setActiveCanvas: (id: string) => void
    setView: (view: 'notes' | 'canvas' | 'graph') => void
    notify: (message: string, options?: { tone?: 'info' | 'success' | 'danger' }) => void
    createNote: (input?: { title?: string }) => string
  },
): boolean {
  const parsed = parseHref(href)
  if (!parsed) return false
  event.preventDefault()
  if (parsed.kind === 'tag') {
    actions.setActiveTag(parsed.value)
    actions.setView('notes')
    return true
  }
  if (parsed.kind === 'canvas') {
    const canvas = canvases.find((item) => item.id === parsed.value)
    if (!canvas) {
      actions.notify(`画布不存在：${parsed.value}`)
      return true
    }
    actions.setActiveCanvas(canvas.id)
    actions.setView('canvas')
    return true
  }
  const note = resolveNote(notes, parsed.value)
  if (!note) {
    // 未创建的链接：点击即创建同名笔记并跳转，符合 Obsidian 的直觉。
    actions.createNote({ title: parsed.value })
    actions.notify(`已创建笔记「${parsed.value}」`, { tone: 'success' })
    return true
  }
  actions.setActiveTag(null)
  actions.setActiveNote(note.id)
  actions.setView('notes')
  return true
}

function WikiLink({ href, children }: { href?: string; children: ReactNode }) {
  const notes = useStore((state) => state.data.notes)
  const canvases = useStore((state) => state.data.canvases)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const setActiveTag = useStore((state) => state.setActiveTag)
  const setActiveCanvas = useStore((state) => state.setActiveCanvas)
  const setView = useStore((state) => state.setView)
  const notify = useStore((state) => state.notify)
  const createNote = useStore((state) => state.createNote)
  const [preview, setPreview] = useState<{ note: Note; anchor: DOMRect } | null>(null)
  const showTimer = useRef<number | null>(null)
  const hideTimer = useRef<number | null>(null)
  const parsed = parseHref(href)

  useEffect(
    () => () => {
      if (showTimer.current) window.clearTimeout(showTimer.current)
      if (hideTimer.current) window.clearTimeout(hideTimer.current)
    },
    [],
  )

  if (!parsed) return <>{children}</>

  const actions = { setActiveNote, setActiveTag, setActiveCanvas, setView, notify, createNote }
  const resolved = parsed.kind === 'note' ? resolveNote(notes, parsed.value) : undefined
  const exists =
    parsed.kind === 'tag' ||
    (parsed.kind === 'canvas'
      ? canvases.some((canvas) => canvas.id === parsed.value)
      : Boolean(resolved))
  const className =
    parsed.kind === 'tag' ? 'wikilink tag-link' : `wikilink${exists ? '' : ' unresolved'}`

  const scheduleShow = (element: HTMLElement) => {
    if (!resolved) return
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    if (showTimer.current) window.clearTimeout(showTimer.current)
    showTimer.current = window.setTimeout(() => {
      setPreview({ note: resolved, anchor: element.getBoundingClientRect() })
    }, 300)
  }

  const scheduleHide = () => {
    if (showTimer.current) window.clearTimeout(showTimer.current)
    showTimer.current = null
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setPreview(null), 140)
  }

  return (
    <>
      <button
        type="button"
        className={className}
        title={exists ? parsed.value : `点击创建「${parsed.value}」`}
        onClick={(event) => openTarget(event, href ?? '', notes, canvases, actions)}
        onMouseEnter={(event) => scheduleShow(event.currentTarget)}
        onMouseLeave={scheduleHide}
        onFocus={(event) => scheduleShow(event.currentTarget)}
        onBlur={scheduleHide}
      >
        {children}
      </button>
      {preview && (
        <span
          className="hover-preview-anchor"
          onMouseEnter={() => {
            if (hideTimer.current) window.clearTimeout(hideTimer.current)
          }}
          onMouseLeave={scheduleHide}
        >
          <HoverPreview note={preview.note} anchor={preview.anchor} />
        </span>
      )}
    </>
  )
}

const components = {
  a({ href, children }: { href?: string; children?: ReactNode }) {
    if (href && href.startsWith('flatsical:')) {
      return <WikiLink href={href}>{children}</WikiLink>
    }
    return (
      <a href={href} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    )
  },
  p({ children }: { children?: ReactNode }) {
    const items = Children.toArray(children)
    if (items.length === 1 && isValidElement(items[0])) {
      const element = items[0] as ReactElement<{ href?: string }>
      const parsed = parseHref(element.props?.href)
      if (parsed?.kind === 'canvas') return <CanvasEmbedCard canvasId={parsed.value} />
      if (parsed?.kind === 'note') return <NoteEmbedCard target={parsed.value} />
    }
    return <p>{children}</p>
  },
}

export function MarkdownPreview({ content }: { content: string }) {
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkFlatsicalWiki as never]}
        urlTransform={(url) => url}
        components={components as never}
      >
        {content || '_（空笔记）_'}
      </ReactMarkdown>
    </div>
  )
}
