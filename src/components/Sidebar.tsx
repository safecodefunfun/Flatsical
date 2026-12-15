import { useMemo, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { collectVaultTags, extractTags, searchNotes } from '../lib/markdown'
import { folderPath } from '../lib/vault'
import { timeAgo } from '../lib/download'
import { ContextSidebar, SearchField } from './ContextSidebar'
import { Menu, type MenuItemSpec } from './Menu'
import { Icon } from './Icon'
import { SaveStatus } from './SaveStatus'
import type { Folder, Note } from '../types'

function matchesTag(note: Note, tag: string | null): boolean {
  if (!tag) return true
  return extractTags(note.content).some((item) => item.toLowerCase() === tag.toLowerCase())
}

interface TreeHandlers {
  renamingId: string | null
  startRename: (id: string) => void
  finishRename: (id: string, name: string) => void
}

const NOTE_DRAG_TYPE = 'text/flatsical-note'

function readDraggedNote(event: React.DragEvent): string | null {
  const id = event.dataTransfer.getData(NOTE_DRAG_TYPE)
  return id || null
}

function FolderRow({
  folder,
  depth,
  handlers,
}: {
  folder: Folder
  depth: number
  handlers: TreeHandlers
}) {
  const folders = useStore((state) => state.data.folders)
  const notes = useStore((state) => state.data.notes)
  const activeTag = useStore((state) => state.activeTag)
  const expandedFolderIds = useStore((state) => state.expandedFolderIds)
  const toggleFolder = useStore((state) => state.toggleFolder)
  const createNote = useStore((state) => state.createNote)
  const createFolder = useStore((state) => state.createFolder)
  const deleteFolder = useStore((state) => state.deleteFolder)
  const moveNote = useStore((state) => state.moveNote)
  const [menuOpen, setMenuOpen] = useState(false)
  const [dropOver, setDropOver] = useState(false)
  const menuAnchor = useRef<HTMLElement | null>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const pressTimer = useRef<number | null>(null)

  const open = expandedFolderIds.includes(folder.id)
  const childFolders = folders.filter((item) => item.parentId === folder.id)
  const childNotes = notes.filter((note) => note.folderId === folder.id && matchesTag(note, activeTag))

  const items: MenuItemSpec[] = [
    { label: '新建笔记', icon: 'plus', onSelect: () => createNote({ folderId: folder.id }) },
    {
      label: '新建子文件夹',
      icon: 'folder',
      onSelect: () => {
        const id = createFolder('新建文件夹', folder.id)
        handlers.startRename(id)
        if (!expandedFolderIds.includes(folder.id)) toggleFolder(folder.id)
      },
    },
    { label: '重命名', icon: 'edit', onSelect: () => handlers.startRename(folder.id) },
    {
      label: '删除文件夹',
      icon: 'trash',
      danger: true,
      separated: true,
      onSelect: () => deleteFolder(folder.id),
    },
  ]

  const cancelPress = () => {
    if (pressTimer.current) {
      window.clearTimeout(pressTimer.current)
      pressTimer.current = null
    }
  }

  const startPress = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse' || event.button !== 0) return
    cancelPress()
    pressTimer.current = window.setTimeout(() => {
      menuAnchor.current = rowRef.current
      setMenuOpen(true)
    }, 480)
  }

  const dropNote = (event: React.DragEvent) => {
    event.preventDefault()
    event.stopPropagation()
    setDropOver(false)
    const noteId = readDraggedNote(event)
    if (!noteId) return
    moveNote(noteId, folder.id)
    if (!expandedFolderIds.includes(folder.id)) toggleFolder(folder.id)
  }

  return (
    <div className="tree-group">
      <div
        ref={rowRef}
        className={`tree-row${dropOver ? ' is-drop-target' : ''}`}
        style={{ paddingLeft: 4 + depth * 14 }}
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerLeave={cancelPress}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes(NOTE_DRAG_TYPE)) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          setDropOver(true)
        }}
        onDragLeave={() => setDropOver(false)}
        onDrop={dropNote}
      >
        <button
          type="button"
          className="tree-caret"
          aria-expanded={open}
          aria-label={open ? `收起文件夹 ${folder.name}` : `展开文件夹 ${folder.name}`}
          onClick={() => toggleFolder(folder.id)}
        >
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={12} />
        </button>
        <Icon name="folder" size={14} />
        {handlers.renamingId === folder.id ? (
          <input
            className="inline-input"
            autoFocus
            defaultValue={folder.name}
            aria-label="文件夹名称"
            onBlur={(event) => handlers.finishRename(folder.id, event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
              if (event.key === 'Escape') handlers.finishRename(folder.id, folder.name)
            }}
          />
        ) : (
          <button
            type="button"
            className="tree-label"
            onClick={() => toggleFolder(folder.id)}
            onDoubleClick={() => handlers.startRename(folder.id)}
            title="双击重命名"
          >
            {folder.name}
          </button>
        )}
        <span className="tree-meta">{childNotes.length}</span>
        <div className="row-actions">
          <div className="menu-anchor">
            <button
              type="button"
              className="icon-btn is-sm"
              aria-label={`${folder.name} 的更多操作`}
              aria-expanded={menuOpen}
              onClick={(event) => {
                event.stopPropagation()
                menuAnchor.current = event.currentTarget
                setMenuOpen((value) => !value)
              }}
            >
              <Icon name="more" size={14} />
            </button>
            {menuOpen && (
              <Menu
                label={`${folder.name} 操作`}
                items={items}
                onClose={() => setMenuOpen(false)}
                anchorRef={menuAnchor}
              />
            )}
          </div>
        </div>
      </div>
      {open && (
        <div className="tree-children">
          {childFolders.map((child) => (
            <FolderRow key={child.id} folder={child} depth={depth + 1} handlers={handlers} />
          ))}
          {childNotes.map((note) => (
            <NoteRow key={note.id} note={note} depth={depth + 1} handlers={handlers} showTime={false} />
          ))}
        </div>
      )}
    </div>
  )
}

function NoteRow({
  note,
  depth,
  handlers,
  showTime,
}: {
  note: Note
  depth: number
  handlers: TreeHandlers
  showTime: boolean
}) {
  const folders = useStore((state) => state.data.folders)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const addNoteToCanvas = useStore((state) => state.addNoteToCanvas)
  const deleteNote = useStore((state) => state.deleteNote)
  const createNote = useStore((state) => state.createNote)
  const moveNote = useStore((state) => state.moveNote)
  const setSidebarOpen = useStore((state) => state.setSidebarOpen)
  const [menuOpen, setMenuOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const menuAnchor = useRef<HTMLElement | null>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const pressTimer = useRef<number | null>(null)

  const active = note.id === activeNoteId
  const items: MenuItemSpec[] = [
    { label: '重命名', icon: 'edit', onSelect: () => handlers.startRename(note.id) },
    {
      label: '新建子笔记',
      icon: 'plus',
      onSelect: () => createNote({ folderId: note.folderId }),
    },
    { label: '添加到当前画布', icon: 'canvas', onSelect: () => addNoteToCanvas(note.id) },
    {
      label: '删除笔记',
      icon: 'trash',
      danger: true,
      separated: true,
      onSelect: () => deleteNote(note.id),
    },
  ]

  const cancelPress = () => {
    if (pressTimer.current) {
      window.clearTimeout(pressTimer.current)
      pressTimer.current = null
    }
  }

  const startPress = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse' || event.button !== 0) return
    cancelPress()
    pressTimer.current = window.setTimeout(() => {
      menuAnchor.current = rowRef.current
      setMenuOpen(true)
    }, 480)
  }

  return (
    <div
      ref={rowRef}
      className={`tree-row tree-note${active ? ' is-active' : ''}${dragging ? ' is-dragging' : ''}`}
      style={{ paddingLeft: 22 + depth * 14 }}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(NOTE_DRAG_TYPE, note.id)
        event.dataTransfer.effectAllowed = 'move'
        setDragging(true)
      }}
      onDragEnd={() => setDragging(false)}
      onPointerDown={startPress}
      onPointerUp={cancelPress}
      onPointerLeave={cancelPress}
    >
      <Icon name="file" size={14} />
      {handlers.renamingId === note.id ? (
        <input
          className="inline-input"
          autoFocus
          defaultValue={note.title}
          aria-label="笔记标题"
          onBlur={(event) => handlers.finishRename(note.id, event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
            if (event.key === 'Escape') handlers.finishRename(note.id, note.title)
          }}
        />
      ) : (
        <button
          type="button"
          className="tree-label"
          onClick={() => {
            setActiveNote(note.id)
            if (window.innerWidth < 1024) setSidebarOpen(false)
          }}
          onDoubleClick={() => handlers.startRename(note.id)}
          title={note.title}
          aria-current={active ? 'page' : undefined}
        >
          {note.title}
        </button>
      )}
      {showTime && <span className="tree-meta">{timeAgo(note.updatedAt)}</span>}
      <div className="row-actions">
        <div className="menu-anchor">
          <button
            type="button"
            className="icon-btn is-sm"
            aria-label={`${note.title} 的更多操作`}
            aria-expanded={menuOpen}
            onClick={(event) => {
              event.stopPropagation()
              menuAnchor.current = event.currentTarget
              setMenuOpen((value) => !value)
            }}
          >
            <Icon name="more" size={14} />
          </button>
          {menuOpen && (
            <Menu
              label={`${note.title} 操作`}
              items={items}
              onClose={() => setMenuOpen(false)}
              anchorRef={menuAnchor}
              extra={
                <label className="menu-field">
                  <span>移动到</span>
                  <select
                    className="select"
                    value={note.folderId ?? ''}
                    aria-label="移动到文件夹"
                    onChange={(event) => {
                      moveNote(note.id, event.target.value || null)
                      setMenuOpen(false)
                    }}
                  >
                    <option value="">未分类</option>
                    {folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folderPath(folders, folder.id).join(' / ')}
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
  )
}

export function NotesSidebar() {
  const notes = useStore((state) => state.data.notes)
  const folders = useStore((state) => state.data.folders)
  const searchQuery = useStore((state) => state.searchQuery)
  const activeTag = useStore((state) => state.activeTag)
  const setSearchQuery = useStore((state) => state.setSearchQuery)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const setActiveTag = useStore((state) => state.setActiveTag)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const createNote = useStore((state) => state.createNote)
  const createFolder = useStore((state) => state.createFolder)
  const renameFolder = useStore((state) => state.renameFolder)
  const renameNote = useStore((state) => state.updateNote)
  const toggleFolder = useStore((state) => state.toggleFolder)
  const moveNote = useStore((state) => state.moveNote)
  const expandedFolderIds = useStore((state) => state.expandedFolderIds)

  const [renamingId, setRenamingId] = useState<string | null>(null)

  const tags = useMemo(() => collectVaultTags(notes), [notes])
  const results = useMemo(
    () => searchNotes(notes.filter((note) => matchesTag(note, activeTag)), searchQuery),
    [notes, searchQuery, activeTag],
  )
  const rootFolders = folders.filter((folder) => !folder.parentId)
  const rootNotes = notes.filter((note) => !note.folderId && matchesTag(note, activeTag))

  const handlers: TreeHandlers = {
    renamingId,
    startRename: (id) => setRenamingId(id),
    finishRename: (id, name) => {
      setRenamingId(null)
      if (folders.some((folder) => folder.id === id)) renameFolder(id, name)
      else if (notes.some((note) => note.id === id)) renameNote(id, { title: name })
    },
  }

  const addFolder = () => {
    const id = createFolder('新建文件夹')
    setRenamingId(id)
  }

  const allExpanded = folders.length > 0 && folders.every((folder) => expandedFolderIds.includes(folder.id))

  return (
    <ContextSidebar
      title="知识库"
      count={notes.length}
      actions={
        <>
          <button
            type="button"
            className="icon-btn"
            aria-label="新建笔记"
            title="新建笔记"
            onClick={() => createNote()}
          >
            <Icon name="plus" />
          </button>
          <div className="menu-anchor">
            <button
              type="button"
              className="icon-btn"
              aria-label="新建文件夹"
              title="新建文件夹"
              onClick={addFolder}
            >
              <Icon name="folder" />
            </button>
          </div>
        </>
      }
      search={
        <SearchField
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="搜索标题与正文…"
          label="搜索笔记"
        />
      }
      footer={
        <>
          <SaveStatus compact />
          <span className="grow" />
          <span>{folders.length} 个文件夹</span>
        </>
      }
    >
      {tags.length > 0 && !searchQuery && (
        <div className="tag-filter" role="group" aria-label="按标签筛选">
          <button
            type="button"
            className={`chip${activeTag === null ? ' chip-accent' : ''}`}
            aria-pressed={activeTag === null}
            onClick={() => setActiveTag(null)}
          >
            全部
          </button>
          {tags.map((tag) => (
            <button
              key={tag.tag}
              type="button"
              className={`chip${
                activeTag?.toLowerCase() === tag.tag.toLowerCase() ? ' chip-accent' : ''
              }`}
              aria-pressed={activeTag?.toLowerCase() === tag.tag.toLowerCase()}
              onClick={() => setActiveTag(activeTag === tag.tag ? null : tag.tag)}
            >
              #{tag.tag}
              <span className="tree-meta">{tag.count}</span>
            </button>
          ))}
        </div>
      )}

      {searchQuery ? (
        <div className="search-results">
          {results.length === 0 ? (
            <div className="side-empty">
              <p>没有找到「{searchQuery}」</p>
              <button className="btn btn-sm" onClick={() => setSearchQuery('')}>
                清除筛选
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  const id = createNote({ title: searchQuery })
                  setSearchQuery('')
                  setActiveNote(id)
                }}
              >
                新建同名笔记
              </button>
            </div>
          ) : (
            <>
              <div className="side-section">{results.length} 条搜索结果</div>
              {results.map((result) => (
                <button
                  key={result.note.id}
                  type="button"
                  className={`search-result${result.note.id === activeNoteId ? ' is-active' : ''}`}
                  onClick={() => setActiveNote(result.note.id)}
                >
                  <span className="search-result-title">{result.note.title}</span>
                  <span className="search-result-snippet">{result.snippet}</span>
                </button>
              ))}
            </>
          )}
        </div>
      ) : (
        <div
          className="tree-scroll"
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes(NOTE_DRAG_TYPE)) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
          }}
          onDrop={(event) => {
            event.preventDefault()
            const noteId = readDraggedNote(event)
            if (noteId) moveNote(noteId, null)
          }}
        >
          {rootFolders.map((folder) => (
            <FolderRow key={folder.id} folder={folder} depth={0} handlers={handlers} />
          ))}
          {rootNotes.length > 0 && (
            <>
              <div className="side-section">
                未分类
                <span className="tree-meta">{rootNotes.length}</span>
              </div>
              {rootNotes.map((note) => (
                <NoteRow key={note.id} note={note} depth={0} handlers={handlers} showTime />
              ))}
            </>
          )}
          {rootFolders.length === 0 && rootNotes.length === 0 && (
            <div className="side-empty">
              <p>知识库还是空的。</p>
              <button className="btn btn-sm" onClick={() => createNote()}>
                新建笔记
              </button>
            </div>
          )}
          {folders.length > 0 && (
            <button
              type="button"
              className="side-link"
              onClick={() => {
                const ids = folders.map((folder) => folder.id)
                for (const id of ids) {
                  const open = expandedFolderIds.includes(id)
                  if (allExpanded && open) toggleFolder(id)
                  if (!allExpanded && !open) toggleFolder(id)
                }
              }}
            >
              {allExpanded ? '全部收起' : '全部展开'}
            </button>
          )}
        </div>
      )}
    </ContextSidebar>
  )
}

export function CanvasSidebar() {
  const canvases = useStore((state) => state.data.canvases)
  const activeCanvasId = useStore((state) => state.activeCanvasId)
  const setActiveCanvas = useStore((state) => state.setActiveCanvas)
  const createCanvas = useStore((state) => state.createCanvas)
  const renameCanvas = useStore((state) => state.renameCanvas)
  const deleteCanvas = useStore((state) => state.deleteCanvas)
  const setSidebarOpen = useStore((state) => state.setSidebarOpen)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const menuAnchor = useRef<HTMLButtonElement | null>(null)

  return (
    <ContextSidebar
      title="画布"
      count={canvases.length}
      actions={
        <button
          type="button"
          className="icon-btn"
          aria-label="新建画布"
          title="新建画布"
          onClick={() => createCanvas()}
        >
          <Icon name="plus" />
        </button>
      }
      footer={
        <>
          <SaveStatus compact />
          <span className="grow" />
          <span>{canvases.length} 张</span>
        </>
      }
    >
      {canvases.map((canvas) => {
        const items: MenuItemSpec[] = [
          { label: '重命名', icon: 'edit', onSelect: () => setRenamingId(canvas.id) },
          {
            label: '删除画布',
            icon: 'trash',
            danger: true,
            separated: true,
            disabled: canvases.length <= 1,
            onSelect: () => deleteCanvas(canvas.id),
          },
        ]
        return (
          <div
            key={canvas.id}
            className={`list-item${canvas.id === activeCanvasId ? ' is-active' : ''}`}
          >
            <button
              type="button"
              className="list-item-main"
              aria-current={canvas.id === activeCanvasId ? 'true' : undefined}
              onClick={() => {
                setActiveCanvas(canvas.id)
                if (window.innerWidth < 1024) setSidebarOpen(false)
              }}
            >
              <Icon name="canvas" />
              <span className="list-item-body">
                {renamingId === canvas.id ? (
                  <input
                    className="inline-input"
                    autoFocus
                    defaultValue={canvas.title}
                    aria-label="画布名称"
                    onClick={(event) => event.stopPropagation()}
                    onBlur={(event) => {
                      renameCanvas(canvas.id, event.target.value)
                      setRenamingId(null)
                    }}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing) return
                      if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
                      if (event.key === 'Escape') setRenamingId(null)
                    }}
                  />
                ) : (
                  <span className="list-item-title">{canvas.title}</span>
                )}
                <span className="list-item-meta">
                  {canvas.nodes.length} 节点 · {canvas.edges.length} 连线
                </span>
              </span>
            </button>
            <div className="row-actions">
              <div className="menu-anchor">
                <button
                  type="button"
                  className="icon-btn is-sm"
                  aria-label={`${canvas.title} 的更多操作`}
                  aria-expanded={menuId === canvas.id}
                  onClick={(event) => {
                    event.stopPropagation()
                    menuAnchor.current = event.currentTarget
                    setMenuId(menuId === canvas.id ? null : canvas.id)
                  }}
                >
                  <Icon name="more" size={14} />
                </button>
                {menuId === canvas.id && (
                  <Menu
                    label={`${canvas.title} 操作`}
                    items={items}
                    onClose={() => setMenuId(null)}
                    anchorRef={menuAnchor}
                  />
                )}
              </div>
            </div>
          </div>
        )
      })}
      {canvases.length === 0 && (
        <div className="side-empty">
          <p>还没有画布。</p>
          <button className="btn btn-sm" onClick={() => createCanvas()}>
            新建画布
          </button>
        </div>
      )}
    </ContextSidebar>
  )
}
