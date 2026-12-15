import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { savePersistedState } from '../store/storage'
import { collectVaultTags } from '../lib/markdown'
import { Icon, type IconName } from './Icon'

type Group = '笔记' | '画布' | '导图' | '命令' | '标签'

interface PaletteItem {
  key: string
  group: Group
  title: string
  hint?: string
  icon: IconName
  run: () => void
}

function fuzzyScore(text: string, query: string): number | null {
  const haystack = text.toLowerCase()
  const needle = query.trim().toLowerCase()
  if (!needle) return 0
  const direct = haystack.indexOf(needle)
  if (direct >= 0) return 1000 - direct
  let cursor = 0
  let score = 0
  for (const char of needle) {
    const found = haystack.indexOf(char, cursor)
    if (found < 0) return null
    score += 1
    cursor = found + 1
  }
  return score
}

/**
 * 全局命令面板：⌘K 打开，分组检索笔记 / 画布 / 导图 / 命令 / 标签。
 * 关闭后把焦点还给打开前的元素，键盘用户不会丢失位置。
 */
export function CommandPalette() {
  const open = useStore((state) => state.paletteOpen)
  if (!open) return null
  return <Palette />
}

function Palette() {
  const notes = useStore((state) => state.data.notes)
  const canvases = useStore((state) => state.data.canvases)
  const mindmaps = useStore((state) => state.data.mindmaps)
  const recentItems = useStore((state) => state.recentItems)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const closePalette = useStore((state) => state.closePalette)

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const restoreRef = useRef<HTMLElement | null>(
    typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null,
  )

  useEffect(() => {
    inputRef.current?.focus()
    const previous = restoreRef.current
    return () => {
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true })
    }
  }, [])

  const items = useMemo<PaletteItem[]>(() => {
    const run = (action: () => void) => () => {
      closePalette()
      action()
    }
    const recentNoteOrder = new Map(
      recentItems
        .filter((item) => item.kind === 'note')
        .map((item, index) => [item.id, index] as const),
    )
    const sortedNotes = [...notes].sort((a, b) => {
      const orderA = recentNoteOrder.get(a.id)
      const orderB = recentNoteOrder.get(b.id)
      if (orderA !== undefined && orderB !== undefined) return orderA - orderB
      if (orderA !== undefined) return -1
      if (orderB !== undefined) return 1
      return b.updatedAt - a.updatedAt
    })

    const all: PaletteItem[] = []
    for (const note of sortedNotes) {
      all.push({
        key: `note:${note.id}`,
        group: '笔记',
        title: note.title,
        hint: note.id === activeNoteId ? '当前' : recentNoteOrder.has(note.id) ? '最近' : undefined,
        icon: 'file',
        run: run(() => {
          useStore.getState().setActiveTag(null)
          useStore.getState().setActiveNote(note.id)
          useStore.getState().setView('notes')
        }),
      })
    }
    for (const canvas of canvases) {
      all.push({
        key: `canvas:${canvas.id}`,
        group: '画布',
        title: canvas.title,
        hint: `${canvas.nodes.length} 节点`,
        icon: 'canvas',
        run: run(() => useStore.getState().setActiveCanvas(canvas.id)),
      })
    }
    for (const mindmap of mindmaps) {
      all.push({
        key: `mindmap:${mindmap.id}`,
        group: '导图',
        title: mindmap.title,
        hint: `${mindmap.nodes.length} 主题`,
        icon: 'mindmap',
        run: run(() => useStore.getState().setActiveMindMap(mindmap.id)),
      })
    }

    const commands: PaletteItem[] = [
      {
        key: 'cmd:new-note',
        group: '命令',
        title: '新建笔记',
        hint: '⌘N',
        icon: 'plus',
        run: run(() => useStore.getState().createNote()),
      },
      {
        key: 'cmd:new-canvas',
        group: '命令',
        title: '新建画布',
        icon: 'canvas',
        run: run(() => useStore.getState().createCanvas()),
      },
      {
        key: 'cmd:new-mindmap',
        group: '命令',
        title: '新建思维导图',
        icon: 'mindmap',
        run: run(() => useStore.getState().createMindMap()),
      },
      {
        key: 'cmd:view-notes',
        group: '命令',
        title: '切换到知识库',
        hint: 'Alt+1',
        icon: 'notes',
        run: run(() => useStore.getState().setView('notes')),
      },
      {
        key: 'cmd:view-canvas',
        group: '命令',
        title: '切换到画布',
        hint: 'Alt+2',
        icon: 'canvas',
        run: run(() => useStore.getState().setView('canvas')),
      },
      {
        key: 'cmd:view-mindmap',
        group: '命令',
        title: '切换到思维导图',
        hint: 'Alt+3',
        icon: 'mindmap',
        run: run(() => useStore.getState().setView('mindmap')),
      },
      {
        key: 'cmd:view-graph',
        group: '命令',
        title: '切换到关系图谱',
        hint: 'Alt+4',
        icon: 'graph',
        run: run(() => useStore.getState().setView('graph')),
      },
      {
        key: 'cmd:theme',
        group: '命令',
        title: '切换深浅主题',
        icon: 'moon',
        run: run(() => {
          const state = useStore.getState()
          state.setTheme(state.theme === 'dark' ? 'light' : 'dark')
        }),
      },
      {
        key: 'cmd:save',
        group: '命令',
        title: '立即保存到本地',
        hint: '⌘S',
        icon: 'download',
        run: run(() => {
          const state = useStore.getState()
          const ok = savePersistedState(state)
          state.setSaveStatus(ok ? 'saved' : 'error')
          state.notify(ok ? '已保存到本地浏览器' : '保存失败：本地存储不可用', {
            tone: ok ? 'success' : 'danger',
          })
        }),
      },
    ]
    all.push(...commands)

    for (const tag of collectVaultTags(notes)) {
      all.push({
        key: `tag:${tag.tag}`,
        group: '标签',
        title: `#${tag.tag}`,
        hint: `${tag.count} 篇`,
        icon: 'search',
        run: run(() => {
          useStore.getState().setActiveTag(tag.tag)
          useStore.getState().setView('notes')
        }),
      })
    }

    const needle = query.trim()
    if (!needle) return all.slice(0, 100)
    const scored: { item: PaletteItem; score: number }[] = []
    for (const item of all) {
      const score = fuzzyScore(`${item.title} ${item.hint ?? ''}`, needle)
      if (score === null) continue
      scored.push({ item, score })
    }
    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, 100).map((entry) => entry.item)
  }, [activeNoteId, canvases, closePalette, mindmaps, notes, query, recentItems])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  const activeItem = items[activeIndex]

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
    node?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (items.length === 0 ? 0 : (index + 1) % items.length))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (items.length === 0 ? 0 : (index - 1 + items.length) % items.length))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      activeItem?.run()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      closePalette()
    }
  }

  let lastGroup: Group | null = null

  return (
    <div className="palette-backdrop" onMouseDown={closePalette}>
      <div
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="命令面板"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="palette-input-row">
          <Icon name="search" size={16} />
          <input
            ref={inputRef}
            className="palette-input"
            value={query}
            placeholder="搜索笔记、画布、命令或标签…"
            aria-label="命令面板搜索"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
          />
          <button type="button" className="palette-close" aria-label="关闭命令面板" onClick={closePalette}>
            <Icon name="x" size={14} />
          </button>
        </div>
        <div className="palette-list" role="listbox" aria-label="命令结果" ref={listRef}>
          {items.length === 0 ? (
            <p className="palette-empty">没有找到「{query}」</p>
          ) : (
            items.map((item, index) => {
              const showGroup = item.group !== lastGroup
              lastGroup = item.group
              return (
                <div key={item.key}>
                  {showGroup && <div className="palette-group">{item.group}</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    data-index={index}
                    className={`palette-item${index === activeIndex ? ' is-active' : ''}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={item.run}
                  >
                    <Icon name={item.icon} size={15} />
                    <span className="palette-item-title">{item.title}</span>
                    {item.hint && <span className="palette-item-hint">{item.hint}</span>}
                  </button>
                </div>
              )
            })
          )}
        </div>
        <div className="palette-foot">
          <span>
            <span className="kbd">↑</span>
            <span className="kbd">↓</span> 选择
          </span>
          <span>
            <span className="kbd">Enter</span> 打开
          </span>
          <span>
            <span className="kbd">Esc</span> 关闭
          </span>
        </div>
      </div>
    </div>
  )
}
