import { useMemo, useState } from 'react'
import { useStore } from '../store/useStore'
import { collectVaultTags, extractTags, searchNotes } from '../lib/markdown'
import { timeAgo } from '../lib/download'
import type { Folder, Note } from '../types'

function matchesTag(note: Note, tag: string | null): boolean {
  if (!tag) return true
  return extractTags(note.content).some((item) => item.toLowerCase() === tag.toLowerCase())
}

function FolderRow({
  folder,
  depth,
  renamingId,
  onStartRename,
  onFinishRename,
}: {
  folder: Folder
  depth: number
  renamingId: string | null
  onStartRename: (folder: Folder) => void
  onFinishRename: (folderId: string, name: string) => void
}) {
  const folders = useStore((state) => state.data.folders)
  const notes = useStore((state) => state.data.notes)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const activeTag = useStore((state) => state.activeTag)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const createNote = useStore((state) => state.createNote)
  const deleteFolder = useStore((state) => state.deleteFolder)
  const [open, setOpen] = useState(true)

  const childFolders = folders.filter((item) => item.parentId === folder.id)
  const childNotes = notes.filter((note) => note.folderId === folder.id && matchesTag(note, activeTag))

  return (
    <div className="tree-folder">
      <div className="tree-row folder-row" style={{ paddingLeft: 10 + depth * 12 }}>
        <button className="tree-caret" onClick={() => setOpen((value) => !value)} title="展开/收起">
          {open ? '▾' : '▸'}
        </button>
        {renamingId === folder.id ? (
          <input
            className="inline-input"
            autoFocus
            defaultValue={folder.name}
            onBlur={(event) => onFinishRename(folder.id, event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
              if (event.key === 'Escape') onFinishRename(folder.id, folder.name)
            }}
          />
        ) : (
          <button
            className="tree-label folder-label"
            onClick={() => setOpen((value) => !value)}
            onDoubleClick={() => onStartRename(folder)}
            title="双击重命名"
          >
            {folder.name}
          </button>
        )}
        <span className="tree-count">{childNotes.length}</span>
        <button
          className="tree-action"
          title="在此文件夹新建笔记"
          onClick={() => createNote({ folderId: folder.id })}
        >
          +
        </button>
        <button
          className="tree-action"
          title="删除文件夹（笔记会移到未分类）"
          onClick={() => {
            if (window.confirm(`删除文件夹「${folder.name}」？其中的笔记会移到未分类。`)) {
              deleteFolder(folder.id)
            }
          }}
        >
          ×
        </button>
      </div>
      {open && (
        <div className="tree-children">
          {childFolders.map((child) => (
            <FolderRow
              key={child.id}
              folder={child}
              depth={depth + 1}
              renamingId={renamingId}
              onStartRename={onStartRename}
              onFinishRename={onFinishRename}
            />
          ))}
          {childNotes.map((note) => (
            <div
              key={note.id}
              className={`tree-row note-row${note.id === activeNoteId ? ' active' : ''}`}
              style={{ paddingLeft: 26 + depth * 12 }}
            >
              <button className="tree-label note-label" onClick={() => setActiveNote(note.id)}>
                <span className="note-dot" />
                {note.title}
              </button>
              <button
                className="tree-action"
                title="删除笔记"
                onClick={() => {
                  if (window.confirm(`删除笔记「${note.title}」？`)) {
                    useStore.getState().deleteNote(note.id)
                  }
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function NotesSidebar() {
  const notes = useStore((state) => state.data.notes)
  const folders = useStore((state) => state.data.folders)
  const activeNoteId = useStore((state) => state.activeNoteId)
  const searchQuery = useStore((state) => state.searchQuery)
  const activeTag = useStore((state) => state.activeTag)
  const setSearchQuery = useStore((state) => state.setSearchQuery)
  const setActiveTag = useStore((state) => state.setActiveTag)
  const setActiveNote = useStore((state) => state.setActiveNote)
  const createNote = useStore((state) => state.createNote)
  const createFolder = useStore((state) => state.createFolder)
  const renameFolder = useStore((state) => state.renameFolder)

  const [renamingId, setRenamingId] = useState<string | null>(null)

  const tags = useMemo(() => collectVaultTags(notes), [notes])
  const results = useMemo(
    () => searchNotes(notes.filter((note) => matchesTag(note, activeTag)), searchQuery),
    [notes, searchQuery, activeTag],
  )
  const rootFolders = folders.filter((folder) => !folder.parentId)
  const rootNotes = notes.filter((note) => !note.folderId && matchesTag(note, activeTag))

  const startRename = (folder: Folder) => setRenamingId(folder.id)
  const finishRename = (folderId: string, name: string) => {
    renameFolder(folderId, name)
    setRenamingId(null)
  }

  const addFolder = () => {
    const id = createFolder('新建文件夹')
    setRenamingId(id)
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <span className="sidebar-title">知识库</span>
        <div className="sidebar-actions">
          <button className="icon-btn" title="新建笔记" onClick={() => createNote()}>
            +
          </button>
          <button className="icon-btn" title="新建文件夹" onClick={addFolder}>
            ▱
          </button>
        </div>
      </div>

      <div className="search-box">
        <input
          value={searchQuery}
          placeholder="搜索标题与正文…"
          onChange={(event) => {
            // 组合输入期间不回写：Firefox 的拼音预览不在 value 里，重渲染会清空候选。
            if ((event.nativeEvent as InputEvent).isComposing) return
            setSearchQuery(event.target.value)
          }}
          onCompositionEnd={(event) => {
            setSearchQuery(event.currentTarget.value)
          }}
        />
        {searchQuery && (
          <button className="search-clear" title="清除搜索" onClick={() => setSearchQuery('')}>
            ×
          </button>
        )}
      </div>

      {tags.length > 0 && (
        <div className="tag-filter">
          <button
            className={`tag-chip${activeTag === null ? ' active' : ''}`}
            onClick={() => setActiveTag(null)}
          >
            全部
          </button>
          {tags.map((tag) => (
            <button
              key={tag.tag}
              className={`tag-chip${activeTag?.toLowerCase() === tag.tag.toLowerCase() ? ' active' : ''}`}
              onClick={() => setActiveTag(activeTag === tag.tag ? null : tag.tag)}
            >
              #{tag.tag}
              <span>{tag.count}</span>
            </button>
          ))}
        </div>
      )}

      <div className="tree-scroll">
        {searchQuery ? (
          <div className="search-results">
            <div className="search-summary">{results.length} 条搜索结果</div>
            {results.map((result) => (
              <button
                key={result.note.id}
                className={`search-result${result.note.id === activeNoteId ? ' active' : ''}`}
                onClick={() => setActiveNote(result.note.id)}
              >
                <span className="search-result-title">{result.note.title}</span>
                <span className="search-result-snippet">{result.snippet}</span>
              </button>
            ))}
          </div>
        ) : (
          <>
            {rootFolders.map((folder) => (
              <FolderRow
                key={folder.id}
                folder={folder}
                depth={0}
                renamingId={renamingId}
                onStartRename={startRename}
                onFinishRename={finishRename}
              />
            ))}
            <div className="tree-section-label">未分类</div>
            {rootNotes.length === 0 && <div className="tree-empty">暂无笔记</div>}
            {rootNotes.map((note) => (
              <div
                key={note.id}
                className={`tree-row note-row${note.id === activeNoteId ? ' active' : ''}`}
              >
                <button className="tree-label note-label" onClick={() => setActiveNote(note.id)}>
                  <span className="note-dot" />
                  {note.title}
                </button>
                <span className="note-time">{timeAgo(note.updatedAt)}</span>
                <button
                  className="tree-action"
                  title="删除笔记"
                  onClick={() => {
                    if (window.confirm(`删除笔记「${note.title}」？`)) {
                      useStore.getState().deleteNote(note.id)
                    }
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </>
        )}
      </div>

      <div className="sidebar-foot">
        {notes.length} 篇笔记 · {folders.length} 个文件夹
      </div>
    </aside>
  )
}

export function CanvasSidebar() {
  const canvases = useStore((state) => state.data.canvases)
  const activeCanvasId = useStore((state) => state.activeCanvasId)
  const setActiveCanvas = useStore((state) => state.setActiveCanvas)
  const createCanvas = useStore((state) => state.createCanvas)
  const renameCanvas = useStore((state) => state.renameCanvas)
  const deleteCanvas = useStore((state) => state.deleteCanvas)
  const [renamingId, setRenamingId] = useState<string | null>(null)

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <span className="sidebar-title">画布</span>
        <div className="sidebar-actions">
          <button className="icon-btn" title="新建画布" onClick={() => createCanvas()}>
            +
          </button>
        </div>
      </div>
      <div className="tree-scroll">
        {canvases.map((canvas) => (
          <div
            key={canvas.id}
            className={`canvas-list-item${canvas.id === activeCanvasId ? ' active' : ''}`}
            onClick={() => setActiveCanvas(canvas.id)}
          >
            <span className="canvas-list-icon">▦</span>
            <div className="canvas-list-body">
              {renamingId === canvas.id ? (
                <input
                  className="inline-input"
                  autoFocus
                  defaultValue={canvas.title}
                  onClick={(event) => event.stopPropagation()}
                  onBlur={(event) => {
                    renameCanvas(canvas.id, event.target.value)
                    setRenamingId(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return
                    if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
                  }}
                />
              ) : (
                <span
                  className="canvas-list-title"
                  onDoubleClick={(event) => {
                    event.stopPropagation()
                    setRenamingId(canvas.id)
                  }}
                  title="双击重命名"
                >
                  {canvas.title}
                </span>
              )}
              <span className="canvas-list-meta">
                {canvas.nodes.length} 节点 · {canvas.edges.length} 连线
              </span>
            </div>
            {canvases.length > 1 && (
              <button
                className="tree-action"
                title="删除画布"
                onClick={(event) => {
                  event.stopPropagation()
                  if (window.confirm(`删除画布「${canvas.title}」？`)) {
                    deleteCanvas(canvas.id)
                  }
                }}
              >
                ×
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="sidebar-foot">
        画布节点可关联知识库笔记，数据保存在本地浏览器。
      </div>
    </aside>
  )
}
