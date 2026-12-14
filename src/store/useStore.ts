import { create } from 'zustand'
import { createSeedData } from '../lib/seed'
import { uid } from '../lib/id'
import {
  SHAPE_DEFAULT_SIZE,
  type AnchorSide,
  type CanvasDoc,
  type CanvasEdge,
  type CanvasNode,
  type NodeShape,
  type Note,
  type VaultData,
  type ViewMode,
} from '../types'
import { loadPersistedState } from './storage'
import { resolveNote } from '../lib/markdown'

export type NoteMode = 'edit' | 'preview' | 'split'

interface CanvasHistory {
  past: CanvasDoc[]
  future: CanvasDoc[]
}

const HISTORY_LIMIT = 60

export interface AddNodeResult {
  canvasId: string
  nodeId: string
}

interface StoreState {
  data: VaultData
  view: ViewMode
  activeNoteId: string | null
  activeCanvasId: string
  selectedNodeIds: string[]
  selectedEdgeId: string | null
  searchQuery: string
  activeTag: string | null
  noteMode: NoteMode
  toast: string | null
  history: Record<string, CanvasHistory>

  setView: (view: ViewMode) => void
  setActiveNote: (noteId: string | null) => void
  setActiveCanvas: (canvasId: string) => void
  setSearchQuery: (query: string) => void
  setActiveTag: (tag: string | null) => void
  setNoteMode: (mode: NoteMode) => void
  notify: (message: string) => void
  selectNodes: (ids: string[]) => void
  selectEdge: (edgeId: string | null) => void
  clearSelection: () => void

  createNote: (input?: { title?: string; folderId?: string | null; content?: string }) => string
  updateNote: (noteId: string, patch: Partial<Pick<Note, 'title' | 'content' | 'folderId'>>) => void
  deleteNote: (noteId: string) => void
  createFolder: (name: string, parentId?: string | null) => string
  renameFolder: (folderId: string, name: string) => void
  deleteFolder: (folderId: string) => void
  moveNote: (noteId: string, folderId: string | null) => void

  createCanvas: (title?: string) => string
  renameCanvas: (canvasId: string, title: string) => void
  deleteCanvas: (canvasId: string) => void
  updateCanvas: (
    canvasId: string,
    producer: (canvas: CanvasDoc) => CanvasDoc,
    recordHistory?: boolean,
  ) => void
  pushHistory: (canvasId: string) => void
  undo: (canvasId?: string) => void
  redo: (canvasId?: string) => void

  addNodeAt: (shape: NodeShape, center: { x: number; y: number }) => AddNodeResult | null
  updateNode: (
    nodeId: string,
    patch: Partial<Omit<CanvasNode, 'id'>>,
    recordHistory?: boolean,
    canvasId?: string,
  ) => void
  moveNodes: (updates: { id: string; x: number; y: number }[], recordHistory?: boolean) => void
  addEdge: (
    from: { nodeId: string; anchor: AnchorSide },
    to: { nodeId: string; anchor: AnchorSide },
  ) => boolean
  deleteSelected: () => void
  duplicateSelected: () => void
  setNodeNote: (nodeId: string, noteId: string | null, recordHistory?: boolean) => void
  createNoteForNode: (nodeId: string) => string | null
  addNoteToCanvas: (noteId: string) => string | null

  replaceData: (data: VaultData) => void
  mergeData: (data: VaultData) => void
}

function cloneCanvas(canvas: CanvasDoc): CanvasDoc {
  return structuredClone(canvas)
}

function activeCanvasOf(state: StoreState): CanvasDoc | undefined {
  return state.data.canvases.find((canvas) => canvas.id === state.activeCanvasId)
}

function uniqueCanvasTitle(canvases: CanvasDoc[], base: string): string {
  const titles = new Set(canvases.map((canvas) => canvas.title))
  if (!titles.has(base)) return base
  let index = 2
  while (titles.has(`${base} ${index}`)) index += 1
  return `${base} ${index}`
}

function uniqueNoteTitle(notes: Note[], base: string): string {
  const titles = new Set(notes.map((note) => note.title.trim().toLowerCase()))
  if (!titles.has(base.toLowerCase())) return base
  let index = 2
  while (titles.has(`${base} ${index}`.toLowerCase())) index += 1
  return `${base} ${index}`
}

function pushPast(history: Record<string, CanvasHistory>, canvasId: string, snapshot: CanvasDoc) {
  const current = history[canvasId] ?? { past: [], future: [] }
  const past = [...current.past, cloneCanvas(snapshot)].slice(-HISTORY_LIMIT)
  return {
    ...history,
    [canvasId]: { past, future: [] },
  }
}

function replaceCanvas(data: VaultData, canvasId: string, next: CanvasDoc): VaultData {
  return {
    ...data,
    canvases: data.canvases.map((canvas) =>
      canvas.id === canvasId ? { ...next, updatedAt: Date.now() } : canvas,
    ),
  }
}

function firstExistingCanvasId(data: VaultData, preferred?: string): string {
  if (preferred && data.canvases.some((canvas) => canvas.id === preferred)) return preferred
  return data.canvases[0]?.id ?? ''
}

function createEmptyCanvas(title: string): CanvasDoc {
  const now = Date.now()
  return { id: uid('canvas'), title, nodes: [], edges: [], createdAt: now, updatedAt: now }
}

const persisted = loadPersistedState()
const initialData = persisted?.data ?? createSeedData()
const initialCanvasId = firstExistingCanvasId(initialData, persisted?.activeCanvasId)
const initialNoteId = persisted?.activeNoteId ?? initialData.notes[0]?.id ?? null

export const useStore = create<StoreState>()((set, get) => ({
  data: initialData,
  view: persisted?.view ?? 'notes',
  activeNoteId: initialNoteId,
  activeCanvasId: initialCanvasId,
  selectedNodeIds: [],
  selectedEdgeId: null,
  searchQuery: '',
  activeTag: null,
  noteMode: 'split',
  toast: null,
  history: {},

  setView: (view) => set({ view }),
  setActiveNote: (noteId) => set({ activeNoteId: noteId }),
  setActiveCanvas: (canvasId) =>
    set({ activeCanvasId: canvasId, selectedNodeIds: [], selectedEdgeId: null }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveTag: (activeTag) => set({ activeTag }),
  setNoteMode: (noteMode) => set({ noteMode }),
  notify: (message) => {
    set({ toast: message })
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (get().toast === message) set({ toast: null })
      }, 2600)
    }
  },

  selectNodes: (ids) => set({ selectedNodeIds: ids, selectedEdgeId: null }),
  selectEdge: (edgeId) => set({ selectedEdgeId: edgeId, selectedNodeIds: [] }),
  clearSelection: () => set({ selectedNodeIds: [], selectedEdgeId: null }),

  createNote: (input) => {
    const id = uid('note')
    const now = Date.now()
    set((state) => {
      const note: Note = {
        id,
        title: uniqueNoteTitle(state.data.notes, input?.title?.trim() || '未命名笔记'),
        content: input?.content ?? '',
        folderId: input?.folderId ?? null,
        createdAt: now,
        updatedAt: now,
      }
      return {
        data: { ...state.data, notes: [note, ...state.data.notes] },
        activeNoteId: id,
        view: 'notes',
        searchQuery: '',
      }
    })
    return id
  },

  updateNote: (noteId, patch) =>
    set((state) => ({
      data: {
        ...state.data,
        notes: state.data.notes.map((note) =>
          note.id === noteId ? { ...note, ...patch, updatedAt: Date.now() } : note,
        ),
      },
    })),

  deleteNote: (noteId) =>
    set((state) => {
      const notes = state.data.notes.filter((note) => note.id !== noteId)
      return {
        data: {
          ...state.data,
          notes,
          canvases: state.data.canvases.map((canvas) => ({
            ...canvas,
            nodes: canvas.nodes.map((node) =>
              node.noteId === noteId ? { ...node, noteId: null } : node,
            ),
          })),
        },
        activeNoteId: state.activeNoteId === noteId ? notes[0]?.id ?? null : state.activeNoteId,
      }
    }),

  createFolder: (name, parentId = null) => {
    const id = uid('folder')
    set((state) => ({
      data: {
        ...state.data,
        folders: [...state.data.folders, { id, name: name.trim() || '新建文件夹', parentId }],
      },
    }))
    return id
  },

  renameFolder: (folderId, name) =>
    set((state) => ({
      data: {
        ...state.data,
        folders: state.data.folders.map((folder) =>
          folder.id === folderId ? { ...folder, name: name.trim() || folder.name } : folder,
        ),
      },
    })),

  deleteFolder: (folderId) =>
    set((state) => {
      const noteIds = new Set(
        state.data.notes.filter((note) => note.folderId === folderId).map((note) => note.id),
      )
      return {
        data: {
          ...state.data,
          folders: state.data.folders
            .filter((folder) => folder.id !== folderId)
            .map((folder) => (folder.parentId === folderId ? { ...folder, parentId: null } : folder)),
          notes: state.data.notes.map((note) =>
            note.folderId === folderId ? { ...note, folderId: null } : note,
          ),
        },
        activeNoteId:
          state.activeNoteId && noteIds.has(state.activeNoteId) ? null : state.activeNoteId,
      }
    }),

  moveNote: (noteId, folderId) => get().updateNote(noteId, { folderId }),

  createCanvas: (title) => {
    const id = uid('canvas')
    set((state) => {
      const canvas = createEmptyCanvas(uniqueCanvasTitle(state.data.canvases, title || '未命名画布'))
      canvas.id = id
      return {
        data: { ...state.data, canvases: [...state.data.canvases, canvas] },
        activeCanvasId: id,
        view: 'canvas',
        selectedNodeIds: [],
        selectedEdgeId: null,
      }
    })
    return id
  },

  renameCanvas: (canvasId, title) =>
    set((state) => ({
      data: {
        ...state.data,
        canvases: state.data.canvases.map((canvas) =>
          canvas.id === canvasId
            ? { ...canvas, title: title.trim() || canvas.title, updatedAt: Date.now() }
            : canvas,
        ),
      },
    })),

  deleteCanvas: (canvasId) =>
    set((state) => {
      if (state.data.canvases.length <= 1) return {}
      const canvases = state.data.canvases.filter((canvas) => canvas.id !== canvasId)
      const history = { ...state.history }
      delete history[canvasId]
      return {
        data: { ...state.data, canvases },
        activeCanvasId:
          state.activeCanvasId === canvasId ? canvases[0].id : state.activeCanvasId,
        selectedNodeIds: [],
        selectedEdgeId: null,
        history,
      }
    }),

  updateCanvas: (canvasId, producer, recordHistory = false) =>
    set((state) => {
      const canvas = state.data.canvases.find((item) => item.id === canvasId)
      if (!canvas) return {}
      const next = producer(cloneCanvas(canvas))
      return {
        data: replaceCanvas(state.data, canvasId, next),
        history: recordHistory ? pushPast(state.history, canvasId, canvas) : state.history,
      }
    }),

  pushHistory: (canvasId) =>
    set((state) => {
      const canvas = state.data.canvases.find((item) => item.id === canvasId)
      if (!canvas) return {}
      return { history: pushPast(state.history, canvasId, canvas) }
    }),

  undo: (canvasId) =>
    set((state) => {
      const id = canvasId ?? state.activeCanvasId
      const entry = state.history[id]
      const canvas = state.data.canvases.find((item) => item.id === id)
      if (!entry || entry.past.length === 0 || !canvas) return {}
      const previous = entry.past[entry.past.length - 1]
      const nodeIds = new Set(previous.nodes.map((node) => node.id))
      return {
        data: replaceCanvas(state.data, id, previous),
        history: {
          ...state.history,
          [id]: {
            past: entry.past.slice(0, -1),
            future: [cloneCanvas(canvas), ...entry.future].slice(0, HISTORY_LIMIT),
          },
        },
        selectedNodeIds: state.selectedNodeIds.filter((nodeId) => nodeIds.has(nodeId)),
        selectedEdgeId: null,
      }
    }),

  redo: (canvasId) =>
    set((state) => {
      const id = canvasId ?? state.activeCanvasId
      const entry = state.history[id]
      const canvas = state.data.canvases.find((item) => item.id === id)
      if (!entry || entry.future.length === 0 || !canvas) return {}
      const next = entry.future[0]
      const nodeIds = new Set(next.nodes.map((node) => node.id))
      return {
        data: replaceCanvas(state.data, id, next),
        history: {
          ...state.history,
          [id]: {
            past: [...entry.past, cloneCanvas(canvas)].slice(-HISTORY_LIMIT),
            future: entry.future.slice(1),
          },
        },
        selectedNodeIds: state.selectedNodeIds.filter((nodeId) => nodeIds.has(nodeId)),
        selectedEdgeId: null,
      }
    }),

  addNodeAt: (shape, center) => {
    const state = get()
    const canvas = activeCanvasOf(state)
    if (!canvas) return null
    const size = SHAPE_DEFAULT_SIZE[shape]
    const node: CanvasNode = {
      id: uid('node'),
      shape,
      x: Math.round(center.x - size.width / 2),
      y: Math.round(center.y - size.height / 2),
      width: size.width,
      height: size.height,
      text:
        shape === 'sticky' ? '新便签' : shape === 'text' ? '文本' : shape === 'ellipse' ? '椭圆' : '新节点',
      color: shape === 'sticky' ? 'yellow' : shape === 'text' ? 'gray' : 'default',
      noteId: null,
    }
    state.updateCanvas(canvas.id, (current) => ({ ...current, nodes: [...current.nodes, node] }), true)
    set({ selectedNodeIds: [node.id], selectedEdgeId: null })
    return { canvasId: canvas.id, nodeId: node.id }
  },

  updateNode: (nodeId, patch, recordHistory = false, canvasId) => {
    const id = canvasId ?? get().activeCanvasId
    get().updateCanvas(
      id,
      (canvas) => ({
        ...canvas,
        nodes: canvas.nodes.map((node) => (node.id === nodeId ? { ...node, ...patch } : node)),
      }),
      recordHistory,
    )
  },

  moveNodes: (updates, recordHistory = false) => {
    const state = get()
    const positions = new Map(updates.map((update) => [update.id, update]))
    state.updateCanvas(
      state.activeCanvasId,
      (canvas) => ({
        ...canvas,
        nodes: canvas.nodes.map((node) => {
          const update = positions.get(node.id)
          return update ? { ...node, x: Math.round(update.x), y: Math.round(update.y) } : node
        }),
      }),
      recordHistory,
    )
  },

  addEdge: (from, to) => {
    const state = get()
    if (from.nodeId === to.nodeId) return false
    const canvas = activeCanvasOf(state)
    if (!canvas) return false
    if (!canvas.nodes.some((node) => node.id === from.nodeId)) return false
    if (!canvas.nodes.some((node) => node.id === to.nodeId)) return false
    const duplicate = canvas.edges.some(
      (edge) =>
        edge.from.nodeId === from.nodeId &&
        edge.from.anchor === from.anchor &&
        edge.to.nodeId === to.nodeId &&
        edge.to.anchor === to.anchor,
    )
    if (duplicate) return false
    const edge: CanvasEdge = { id: uid('edge'), from, to, label: '' }
    state.updateCanvas(
      canvas.id,
      (current) => ({ ...current, edges: [...current.edges, edge] }),
      true,
    )
    set({ selectedEdgeId: edge.id, selectedNodeIds: [] })
    return true
  },

  deleteSelected: () => {
    const state = get()
    const canvas = activeCanvasOf(state)
    if (!canvas) return
    const nodeIds = new Set(state.selectedNodeIds)
    const edgeId = state.selectedEdgeId
    if (nodeIds.size === 0 && !edgeId) return
    state.updateCanvas(
      canvas.id,
      (current) => ({
        ...current,
        nodes: current.nodes.filter((node) => !nodeIds.has(node.id)),
        edges: current.edges.filter(
          (edge) =>
            edge.id !== edgeId &&
            !nodeIds.has(edge.from.nodeId) &&
            !nodeIds.has(edge.to.nodeId),
        ),
      }),
      true,
    )
    set({ selectedNodeIds: [], selectedEdgeId: null })
  },

  duplicateSelected: () => {
    const state = get()
    const canvas = activeCanvasOf(state)
    if (!canvas || state.selectedNodeIds.length === 0) return
    const selected = new Set(state.selectedNodeIds)
    const idMap = new Map<string, string>()
    const clones = canvas.nodes
      .filter((node) => selected.has(node.id))
      .map((node) => {
        const newId = uid('node')
        idMap.set(node.id, newId)
        return { ...node, id: newId, x: node.x + 28, y: node.y + 28 }
      })
    const clonedEdges = canvas.edges
      .filter((edge) => idMap.has(edge.from.nodeId) && idMap.has(edge.to.nodeId))
      .map((edge) => ({
        ...edge,
        id: uid('edge'),
        from: { ...edge.from, nodeId: idMap.get(edge.from.nodeId)! },
        to: { ...edge.to, nodeId: idMap.get(edge.to.nodeId)! },
      }))
    state.updateCanvas(
      canvas.id,
      (current) => ({
        ...current,
        nodes: [...current.nodes, ...clones],
        edges: [...current.edges, ...clonedEdges],
      }),
      true,
    )
    set({ selectedNodeIds: clones.map((node) => node.id), selectedEdgeId: null })
  },

  setNodeNote: (nodeId, noteId, recordHistory = true) => {
    get().updateNode(nodeId, { noteId }, recordHistory)
  },

  createNoteForNode: (nodeId) => {
    const state = get()
    const canvas = activeCanvasOf(state)
    const node = canvas?.nodes.find((item) => item.id === nodeId)
    if (!node) return null
    const title = node.text.split('\n')[0].trim() || '未命名笔记'
    const noteId = state.createNote({
      title,
      content: `# ${title}\n\n> 本笔记由画布节点「${title}」创建。\n\n`,
    })
    get().updateNode(nodeId, { noteId }, true, canvas!.id)
    set({ view: 'canvas' })
    get().notify(`已为节点创建笔记「${title}」`)
    return noteId
  },

  addNoteToCanvas: (noteId) => {
    const state = get()
    const note = state.data.notes.find((item) => item.id === noteId)
    if (!note) return null
    const canvas = activeCanvasOf(state)
    if (!canvas) return null
    // 放在当前画布已有内容的右侧，避免重叠。
    const maxX = canvas.nodes.reduce((value, node) => Math.max(value, node.x + node.width), 0)
    const y = canvas.nodes.length > 0 ? 120 : 140
    const node: CanvasNode = {
      id: uid('node'),
      shape: 'rounded',
      x: canvas.nodes.length > 0 ? maxX + 80 : 100,
      y,
      width: 220,
      height: 110,
      text: note.title,
      color: 'purple',
      noteId: note.id,
    }
    state.updateCanvas(
      canvas.id,
      (current) => ({ ...current, nodes: [...current.nodes, node] }),
      true,
    )
    set({ selectedNodeIds: [node.id], selectedEdgeId: null, view: 'canvas' })
    state.notify(`已把「${note.title}」添加到画布`)
    return node.id
  },

  replaceData: (data) =>
    set(() => ({
      data,
      view: 'notes',
      activeNoteId: data.notes[0]?.id ?? null,
      activeCanvasId: data.canvases[0]?.id ?? '',
      selectedNodeIds: [],
      selectedEdgeId: null,
      history: {},
      searchQuery: '',
      activeTag: null,
    })),

  mergeData: (data) =>
    set((state) => {
      const noteIds = new Set(state.data.notes.map((note) => note.id))
      const folderIds = new Set(state.data.folders.map((folder) => folder.id))
      const canvasIds = new Set(state.data.canvases.map((canvas) => canvas.id))
      const notes = [...state.data.notes]
      for (const note of data.notes) {
        if (!noteIds.has(note.id)) {
          noteIds.add(note.id)
          notes.push(note)
        }
      }
      const folders = [...state.data.folders]
      for (const folder of data.folders) {
        if (!folderIds.has(folder.id)) {
          folderIds.add(folder.id)
          folders.push(folder)
        }
      }
      const canvases = [...state.data.canvases]
      for (const canvas of data.canvases) {
        if (!canvasIds.has(canvas.id)) {
          canvasIds.add(canvas.id)
          canvases.push(canvas)
        }
      }
      return {
        data: { ...state.data, notes, folders, canvases },
        activeNoteId: state.activeNoteId ?? notes[0]?.id ?? null,
        activeCanvasId: firstExistingCanvasId({ ...state.data, canvases }, state.activeCanvasId),
      }
    }),
}))

/** 找到笔记对应的标题，用于画布节点与 Markdown 导出。 */
export function noteTitleMap(notes: Note[]): Record<string, string> {
  return Object.fromEntries(notes.map((note) => [note.id, note.title]))
}

/** 通过标题定位笔记 id（用于 [[双链]] 跳转）。 */
export function noteIdByTitle(notes: Note[], title: string): string | null {
  return resolveNote(notes, title)?.id ?? null
}

export type { StoreState }
