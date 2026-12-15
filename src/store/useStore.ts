import { create } from 'zustand'
import { createSeedData } from '../lib/seed'
import { uid } from '../lib/id'
import {
  SHAPE_DEFAULT_SIZE,
  type AnchorSide,
  type CanvasDoc,
  type CanvasEdge,
  type CanvasNode,
  type MindMapDoc,
  type MindMapNode,
  type NodeShape,
  type Note,
  type VaultData,
  type ViewMode,
} from '../types'
import { clearPendingLoadIssue, getPendingLoadIssue, loadPersistedState, type LoadIssue, type SaveStatus } from './storage'
import { resolveNote } from '../lib/markdown'
import { createMindMapTemplate, type MindMapDirection } from '../lib/mindmap'
import { anchorPoint, edgeMidpoint, nearestAnchor } from '../lib/geometry'
import {
  applyAccent,
  applyDensity,
  applyTheme,
  INSPECTOR_WIDTH,
  loadPrefs,
  savePrefs,
  SIDEBAR_WIDTH,
  type AccentKey,
  type Density,
  type Prefs,
  type ThemeMode,
} from '../lib/prefs'
import { planVaultMerge, type MergeStrategy } from '../lib/merge'

export type NoteMode = 'edit' | 'preview' | 'split'

interface CanvasHistory {
  past: CanvasDoc[]
  future: CanvasDoc[]
}

interface MindMapHistory {
  past: MindMapDoc[]
  future: MindMapDoc[]
}

export interface RecentItem {
  kind: 'note' | 'canvas' | 'mindmap'
  id: string
}

const HISTORY_LIMIT = 60

export interface AddNodeResult {
  canvasId: string
  nodeId: string
}

export interface ToastAction {
  label: string
  run: () => void
}

export interface ToastState {
  id: number
  message: string
  tone: 'info' | 'success' | 'danger'
  action: ToastAction | null
  duration: number
}

export interface DialogRequest {
  title: string
  description: string
  confirmLabel: string
  tone: 'default' | 'danger'
  onConfirm: () => void
}

/** 破坏性操作用「操作前的 VaultData 快照」实现撤销，避免逐字段反向补丁。 */
export interface UndoSnapshot {
  data: VaultData
  activeNoteId: string | null
  activeCanvasId: string
  activeMindMapId: string
}

interface StoreState {
  data: VaultData
  view: ViewMode
  activeNoteId: string | null
  activeCanvasId: string
  activeMindMapId: string
  selectedMindMapNodeId: string | null
  selectedNodeIds: string[]
  selectedEdgeId: string | null
  searchQuery: string
  activeTag: string | null
  noteMode: NoteMode
  toast: ToastState | null
  history: Record<string, CanvasHistory>
  theme: ThemeMode
  density: Density
  accent: AccentKey
  sidebarWidth: number
  inspectorWidth: number
  shortcutsOpen: boolean
  sidebarOpen: boolean
  inspectorOpen: Record<ViewMode, boolean>
  expandedFolderIds: string[]
  saveStatus: SaveStatus
  dialog: DialogRequest | null
  undoSnapshot: UndoSnapshot | null
  paletteOpen: boolean
  recentItems: RecentItem[]
  mindmapHistory: Record<string, MindMapHistory>
  mindmapDirection: MindMapDirection
  /** 启动时发现无法读取的本地快照：保留原始值并提示，避免静默覆盖。 */
  loadIssue: LoadIssue | null
  dismissLoadIssue: () => void

  setView: (view: ViewMode) => void
  setActiveNote: (noteId: string | null) => void
  setActiveCanvas: (canvasId: string) => void
  setActiveMindMap: (mindMapId: string) => void
  selectMindMapNode: (nodeId: string | null) => void
  setSearchQuery: (query: string) => void
  setActiveTag: (tag: string | null) => void
  setNoteMode: (mode: NoteMode) => void
  openPalette: () => void
  closePalette: () => void
  setMindmapDirection: (direction: MindMapDirection) => void
  pushMindMapHistory: (mindMapId?: string) => void
  undoMindMap: (mindMapId?: string) => void
  redoMindMap: (mindMapId?: string) => void
  notify: (
    message: string,
    options?: { tone?: ToastState['tone']; action?: ToastAction | null; duration?: number },
  ) => void
  dismissToast: () => void
  openDialog: (request: DialogRequest) => void
  closeDialog: () => void
  setTheme: (theme: ThemeMode) => void
  setDensity: (density: Density) => void
  setAccent: (accent: AccentKey) => void
  setPanelWidth: (side: 'sidebar' | 'inspector', width: number) => void
  openShortcuts: () => void
  closeShortcuts: () => void
  toggleSidebar: () => void
  setSidebarOpen: (open: boolean) => void
  toggleInspector: (view?: ViewMode) => void
  toggleFolder: (folderId: string) => void
  setSaveStatus: (status: SaveStatus) => void
  restoreUndo: () => boolean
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
  updateEdge: (
    edgeId: string,
    patch: Partial<Pick<CanvasEdge, 'label' | 'from' | 'to'>>,
    recordHistory?: boolean,
  ) => void
  splitEdge: (edgeId: string) => string | null
  deleteSelected: () => void
  duplicateSelected: () => void
  setNodeNote: (nodeId: string, noteId: string | null, recordHistory?: boolean) => void
  createNoteForNode: (nodeId: string) => string | null
  addNoteToCanvas: (noteId: string) => string | null

  createMindMap: (title?: string) => string
  renameMindMap: (mindMapId: string, title: string) => void
  deleteMindMap: (mindMapId: string) => void
  updateMindMap: (mindMapId: string, producer: (mindmap: MindMapDoc) => MindMapDoc) => void
  addMindMapChild: (parentId: string) => string | null
  addMindMapSibling: (nodeId: string) => string | null
  updateMindMapNodeText: (nodeId: string, text: string) => void
  toggleMindMapCollapse: (nodeId: string) => void
  deleteMindMapNode: (nodeId: string) => void

  replaceData: (data: VaultData) => void
  mergeData: (data: VaultData, strategy?: MergeStrategy) => void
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

function uniqueMindMapTitle(mindmaps: MindMapDoc[], base: string): string {
  const titles = new Set(mindmaps.map((mindmap) => mindmap.title))
  if (!titles.has(base)) return base
  let index = 2
  while (titles.has(`${base} ${index}`)) index += 1
  return `${base} ${index}`
}

function activeMindMapOf(state: StoreState): MindMapDoc | undefined {
  return state.data.mindmaps.find((mindmap) => mindmap.id === state.activeMindMapId)
}

function firstExistingMindMapId(data: VaultData, preferred?: string): string {
  if (preferred && data.mindmaps.some((mindmap) => mindmap.id === preferred)) return preferred
  return data.mindmaps[0]?.id ?? ''
}

function replaceMindMap(data: VaultData, mindMapId: string, next: MindMapDoc): VaultData {
  return {
    ...data,
    mindmaps: data.mindmaps.map((mindmap) =>
      mindmap.id === mindMapId ? { ...next, updatedAt: Date.now() } : mindmap,
    ),
  }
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
const initialMindMapId = firstExistingMindMapId(initialData, persisted?.activeMindMapId)
const initialNoteId = persisted?.activeNoteId ?? initialData.notes[0]?.id ?? null
const initialPrefs = loadPrefs()
applyTheme(initialPrefs.theme)
applyDensity(initialPrefs.density)
applyAccent(initialPrefs.accent)

let toastSeq = 0

function persistPrefs(patch: Partial<Prefs>): void {
  savePrefs(patch)
}

function snapshotOf(state: StoreState): UndoSnapshot {
  return {
    data: state.data,
    activeNoteId: state.activeNoteId,
    activeCanvasId: state.activeCanvasId,
    activeMindMapId: state.activeMindMapId,
  }
}

const RECENT_LIMIT = 12

/** 最近访问列表：同对象去重后置顶，供命令面板排序。 */
function pushRecent(items: RecentItem[], item: RecentItem): RecentItem[] {
  const rest = items.filter((entry) => !(entry.kind === item.kind && entry.id === item.id))
  return [item, ...rest].slice(0, RECENT_LIMIT)
}

export const useStore = create<StoreState>()((set, get) => ({
  data: initialData,
  view: persisted?.view ?? 'notes',
  activeNoteId: initialNoteId,
  activeCanvasId: initialCanvasId,
  activeMindMapId: initialMindMapId,
  selectedMindMapNodeId:
    initialData.mindmaps.find((mindmap) => mindmap.id === initialMindMapId)?.rootId ?? null,
  selectedNodeIds: [],
  selectedEdgeId: null,
  searchQuery: '',
  activeTag: null,
  noteMode: 'split',
  toast: null,
  history: {},
  theme: initialPrefs.theme,
  density: initialPrefs.density,
  accent: initialPrefs.accent,
  sidebarWidth: initialPrefs.sidebarWidth,
  inspectorWidth: initialPrefs.inspectorWidth,
  shortcutsOpen: false,
  sidebarOpen: initialPrefs.sidebarOpen,
  inspectorOpen: initialPrefs.inspectorOpen,
  expandedFolderIds:
    initialPrefs.expandedFolderIds.length > 0
      ? initialPrefs.expandedFolderIds
      : initialData.folders.map((folder) => folder.id),
  saveStatus: 'idle',
  dialog: null,
  undoSnapshot: null,
  paletteOpen: false,
  recentItems: initialNoteId ? [{ kind: 'note', id: initialNoteId }] : [],
  mindmapHistory: {},
  mindmapDirection: initialPrefs.mindmapDirection,
  loadIssue: getPendingLoadIssue(),
  dismissLoadIssue: () => {
    clearPendingLoadIssue()
    set({ loadIssue: null })
  },

  setView: (view) => set({ view }),
  setActiveNote: (noteId) =>
    set((state) => ({
      activeNoteId: noteId,
      recentItems: noteId ? pushRecent(state.recentItems, { kind: 'note', id: noteId }) : state.recentItems,
    })),
  setActiveCanvas: (canvasId) =>
    set((state) => ({
      activeCanvasId: canvasId,
      selectedNodeIds: [],
      selectedEdgeId: null,
      recentItems: pushRecent(state.recentItems, { kind: 'canvas', id: canvasId }),
    })),
  setActiveMindMap: (mindMapId) =>
    set((state) => ({
      activeMindMapId: mindMapId,
      selectedMindMapNodeId:
        state.data.mindmaps.find((mindmap) => mindmap.id === mindMapId)?.rootId ?? null,
      view: 'mindmap',
      recentItems: pushRecent(state.recentItems, { kind: 'mindmap', id: mindMapId }),
    })),
  selectMindMapNode: (nodeId) => set({ selectedMindMapNodeId: nodeId }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveTag: (activeTag) => set({ activeTag }),
  setNoteMode: (noteMode) => set({ noteMode }),
  openPalette: () => set({ paletteOpen: true }),
  closePalette: () => set({ paletteOpen: false }),
  setMindmapDirection: (mindmapDirection) => {
    persistPrefs({ mindmapDirection })
    set({ mindmapDirection })
  },

  notify: (message, options) => {
    toastSeq += 1
    const toast: ToastState = {
      id: toastSeq,
      message,
      tone: options?.tone ?? 'info',
      action: options?.action ?? null,
      duration: options?.duration ?? (options?.action ? 6000 : 4000),
    }
    set({ toast })
  },

  dismissToast: () => set({ toast: null }),

  openDialog: (request) => set({ dialog: request }),
  closeDialog: () => set({ dialog: null }),

  setTheme: (theme) => {
    applyTheme(theme)
    persistPrefs({ theme })
    set({ theme })
  },

  setDensity: (density) => {
    applyDensity(density)
    persistPrefs({ density })
    set({ density })
  },

  setAccent: (accent) => {
    applyAccent(accent)
    persistPrefs({ accent })
    set({ accent })
  },

  setPanelWidth: (side, width) => {
    if (side === 'sidebar') {
      const sidebarWidth = Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, Math.round(width)))
      set({ sidebarWidth })
      return
    }
    const inspectorWidth = Math.min(
      INSPECTOR_WIDTH.max,
      Math.max(INSPECTOR_WIDTH.min, Math.round(width)),
    )
    set({ inspectorWidth })
  },

  openShortcuts: () => set({ shortcutsOpen: true }),
  closeShortcuts: () => set({ shortcutsOpen: false }),

  toggleSidebar: () => {
    const sidebarOpen = !get().sidebarOpen
    persistPrefs({ sidebarOpen })
    set({ sidebarOpen })
  },

  setSidebarOpen: (sidebarOpen) => {
    persistPrefs({ sidebarOpen })
    set({ sidebarOpen })
  },

  toggleInspector: (view) => {
    const target = view ?? get().view
    const inspectorOpen = {
      ...get().inspectorOpen,
      [target]: !get().inspectorOpen[target],
    }
    persistPrefs({ inspectorOpen })
    set({ inspectorOpen })
  },

  toggleFolder: (folderId) => {
    const expandedFolderIds = get().expandedFolderIds.includes(folderId)
      ? get().expandedFolderIds.filter((id) => id !== folderId)
      : [...get().expandedFolderIds, folderId]
    persistPrefs({ expandedFolderIds })
    set({ expandedFolderIds })
  },

  setSaveStatus: (saveStatus) => set({ saveStatus }),

  restoreUndo: () => {
    const snapshot = get().undoSnapshot
    if (!snapshot) return false
    const noteIds = new Set(snapshot.data.notes.map((note) => note.id))
    const canvasIds = new Set(snapshot.data.canvases.map((canvas) => canvas.id))
    const mindmapIds = new Set(snapshot.data.mindmaps.map((mindmap) => mindmap.id))
    const current = get()
    set({
      data: snapshot.data,
      undoSnapshot: null,
      activeNoteId:
        current.activeNoteId && noteIds.has(current.activeNoteId)
          ? current.activeNoteId
          : snapshot.activeNoteId && noteIds.has(snapshot.activeNoteId)
            ? snapshot.activeNoteId
            : snapshot.data.notes[0]?.id ?? null,
      activeCanvasId: canvasIds.has(current.activeCanvasId)
        ? current.activeCanvasId
        : snapshot.activeCanvasId,
      activeMindMapId: mindmapIds.has(current.activeMindMapId)
        ? current.activeMindMapId
        : snapshot.activeMindMapId,
      selectedNodeIds: [],
      selectedEdgeId: null,
    })
    return true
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
        recentItems: pushRecent(state.recentItems, { kind: 'note', id }),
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

  deleteNote: (noteId) => {
    const before = get()
    const note = before.data.notes.find((item) => item.id === noteId)
    if (!note) return
    const snapshot = snapshotOf(before)
    set((state) => {
      const notes = state.data.notes.filter((item) => item.id !== noteId)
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
        undoSnapshot: snapshot,
      }
    })
    get().notify(`已删除「${note.title}」`, {
      action: { label: '撤销', run: () => get().restoreUndo() && get().notify('已恢复删除') },
    })
  },

  createFolder: (name, parentId = null) => {
    const id = uid('folder')
    const expandedFolderIds = [...get().expandedFolderIds, id]
    persistPrefs({ expandedFolderIds })
    set((state) => ({
      data: {
        ...state.data,
        folders: [...state.data.folders, { id, name: name.trim() || '新建文件夹', parentId }],
      },
      expandedFolderIds,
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

  deleteFolder: (folderId) => {
    const before = get()
    const folder = before.data.folders.find((item) => item.id === folderId)
    if (!folder) return
    const snapshot = snapshotOf(before)
    set((state) => {
      const noteIds = new Set(
        state.data.notes.filter((note) => note.folderId === folderId).map((note) => note.id),
      )
      return {
        data: {
          ...state.data,
          folders: state.data.folders
            .filter((item) => item.id !== folderId)
            .map((item) => (item.parentId === folderId ? { ...item, parentId: null } : item)),
          notes: state.data.notes.map((note) =>
            note.folderId === folderId ? { ...note, folderId: null } : note,
          ),
        },
        activeNoteId:
          state.activeNoteId && noteIds.has(state.activeNoteId) ? null : state.activeNoteId,
        undoSnapshot: snapshot,
      }
    })
    get().notify(`已删除文件夹「${folder.name}」`, {
      action: { label: '撤销', run: () => get().restoreUndo() && get().notify('已恢复删除') },
    })
  },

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
        recentItems: pushRecent(state.recentItems, { kind: 'canvas', id }),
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

  deleteCanvas: (canvasId) => {
    const before = get()
    if (before.data.canvases.length <= 1) {
      before.notify('至少保留一个画布', { tone: 'danger' })
      return
    }
    const canvas = before.data.canvases.find((item) => item.id === canvasId)
    if (!canvas) return
    const snapshot = snapshotOf(before)
    set((state) => {
      const canvases = state.data.canvases.filter((item) => item.id !== canvasId)
      const history = { ...state.history }
      delete history[canvasId]
      return {
        data: { ...state.data, canvases },
        activeCanvasId:
          state.activeCanvasId === canvasId ? canvases[0].id : state.activeCanvasId,
        selectedNodeIds: [],
        selectedEdgeId: null,
        history,
        undoSnapshot: snapshot,
      }
    })
    get().notify(`已删除画布「${canvas.title}」`, {
      action: { label: '撤销', run: () => get().restoreUndo() && get().notify('已恢复删除') },
    })
  },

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

  updateEdge: (edgeId, patch, recordHistory = false) => {
    const state = get()
    const canvas = activeCanvasOf(state)
    if (!canvas) return
    state.updateCanvas(
      canvas.id,
      (current) => ({
        ...current,
        edges: current.edges.map((edge) => (edge.id === edgeId ? { ...edge, ...patch } : edge)),
      }),
      recordHistory,
    )
  },

  splitEdge: (edgeId) => {
    const state = get()
    const canvas = activeCanvasOf(state)
    if (!canvas) return null
    const edge = canvas.edges.find((item) => item.id === edgeId)
    if (!edge) return null
    const fromNode = canvas.nodes.find((node) => node.id === edge.from.nodeId)
    const toNode = canvas.nodes.find((node) => node.id === edge.to.nodeId)
    if (!fromNode || !toNode) return null
    const fromPoint = anchorPoint(fromNode, edge.from.anchor)
    const toPoint = anchorPoint(toNode, edge.to.anchor)
    const middle = edgeMidpoint(fromPoint, edge.from.anchor, toPoint, edge.to.anchor)
    const nodeId = uid('node')
    const node: CanvasNode = {
      id: nodeId,
      shape: 'rounded',
      x: Math.round(middle.x - 80),
      y: Math.round(middle.y - 40),
      width: 160,
      height: 80,
      text: '新节点',
      color: 'default',
      noteId: null,
    }
    const nextEdges: CanvasEdge[] = [
      {
        ...edge,
        to: { nodeId, anchor: nearestAnchor(node, fromPoint) },
      },
      {
        id: uid('edge'),
        from: { nodeId, anchor: nearestAnchor(node, toPoint) },
        to: { ...edge.to },
        label: '',
      },
    ]
    state.updateCanvas(
      canvas.id,
      (current) => ({
        ...current,
        nodes: [...current.nodes, node],
        edges: current.edges.flatMap((item) => (item.id === edgeId ? nextEdges : [item])),
      }),
      true,
    )
    set({ selectedNodeIds: [nodeId], selectedEdgeId: null })
    return nodeId
  },

  deleteSelected: () => {
    const state = get()
    const canvas = activeCanvasOf(state)
    if (!canvas) return
    const nodeIds = new Set(state.selectedNodeIds)
    const edgeId = state.selectedEdgeId
    if (nodeIds.size === 0 && !edgeId) return
    const snapshot = snapshotOf(state)
    const removedEdges = canvas.edges.filter(
      (edge) =>
        edge.id === edgeId || nodeIds.has(edge.from.nodeId) || nodeIds.has(edge.to.nodeId),
    ).length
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
    set({ selectedNodeIds: [], selectedEdgeId: null, undoSnapshot: snapshot })
    const message =
      nodeIds.size > 0
        ? `已删除 ${nodeIds.size} 个节点${removedEdges > 0 ? `与 ${removedEdges} 条连线` : ''}`
        : '已删除连线'
    get().notify(message, {
      action: { label: '撤销', run: () => get().restoreUndo() && get().notify('已恢复删除') },
    })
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

  createMindMap: (title) => {
    const id = uid('mindmap')
    set((state) => {
      const mindmap = createMindMapTemplate(
        Date.now(),
        uniqueMindMapTitle(state.data.mindmaps, title?.trim() || '思维导图'),
      )
      mindmap.id = id
      return {
        data: { ...state.data, mindmaps: [...state.data.mindmaps, mindmap] },
        activeMindMapId: id,
        selectedMindMapNodeId: mindmap.rootId,
        view: 'mindmap',
        recentItems: pushRecent(state.recentItems, { kind: 'mindmap', id }),
      }
    })
    return id
  },

  renameMindMap: (mindMapId, title) =>
    set((state) => ({
      data: {
        ...state.data,
        mindmaps: state.data.mindmaps.map((mindmap) =>
          mindmap.id === mindMapId
            ? { ...mindmap, title: title.trim() || mindmap.title, updatedAt: Date.now() }
            : mindmap,
        ),
      },
    })),

  deleteMindMap: (mindMapId) => {
    const before = get()
    const mindmap = before.data.mindmaps.find((item) => item.id === mindMapId)
    if (!mindmap) return
    const snapshot = snapshotOf(before)
    set((state) => {
      const mindmaps = state.data.mindmaps.filter((item) => item.id !== mindMapId)
      const activeMindMapId =
        state.activeMindMapId === mindMapId ? mindmaps[0]?.id ?? '' : state.activeMindMapId
      const activeMap = mindmaps.find((item) => item.id === activeMindMapId)
      return {
        data: { ...state.data, mindmaps },
        activeMindMapId,
        selectedMindMapNodeId: activeMap?.rootId ?? null,
        undoSnapshot: snapshot,
      }
    })
    get().notify(`已删除导图「${mindmap.title}」`, {
      action: { label: '撤销', run: () => get().restoreUndo() && get().notify('已恢复删除') },
    })
  },

  updateMindMap: (mindMapId, producer) =>
    set((state) => {
      const mindmap = state.data.mindmaps.find((item) => item.id === mindMapId)
      if (!mindmap) return {}
      const next = producer(structuredClone(mindmap))
      return { data: replaceMindMap(state.data, mindMapId, next) }
    }),

  addMindMapChild: (parentId) => {
    const state = get()
    const mindmap = activeMindMapOf(state)
    if (!mindmap || !mindmap.nodes.some((node) => node.id === parentId)) return null
    state.pushMindMapHistory(mindmap.id)
    const id = uid('mmnode')
    const node: MindMapNode = {
      id,
      parentId,
      text: '新主题',
      collapsed: false,
    }
    state.updateMindMap(mindmap.id, (current) => ({
      ...current,
      nodes: [
        ...current.nodes.map((item) =>
          item.id === parentId ? { ...item, collapsed: false } : item,
        ),
        node,
      ],
    }))
    set({ selectedMindMapNodeId: id })
    return id
  },

  addMindMapSibling: (nodeId) => {
    const state = get()
    const mindmap = activeMindMapOf(state)
    const node = mindmap?.nodes.find((item) => item.id === nodeId)
    if (!mindmap || !node) return null
    if (!node.parentId) return get().addMindMapChild(node.id)
    state.pushMindMapHistory(mindmap.id)
    const id = uid('mmnode')
    const sibling: MindMapNode = {
      id,
      parentId: node.parentId,
      text: '新主题',
      collapsed: false,
    }
    state.updateMindMap(mindmap.id, (current) => {
      const nodes = [...current.nodes]
      const index = nodes.findIndex((item) => item.id === nodeId)
      nodes.splice(index >= 0 ? index + 1 : nodes.length, 0, sibling)
      return { ...current, nodes }
    })
    set({ selectedMindMapNodeId: id })
    return id
  },

  updateMindMapNodeText: (nodeId, text) => {
    const state = get()
    const mindmap = activeMindMapOf(state)
    if (!mindmap) return
    state.updateMindMap(mindmap.id, (current) => ({
      ...current,
      nodes: current.nodes.map((node) => (node.id === nodeId ? { ...node, text } : node)),
    }))
  },

  toggleMindMapCollapse: (nodeId) => {
    const state = get()
    const mindmap = activeMindMapOf(state)
    if (!mindmap) return
    const hasChildren = mindmap.nodes.some((node) => node.parentId === nodeId)
    if (!hasChildren) return
    state.pushMindMapHistory(mindmap.id)
    state.updateMindMap(mindmap.id, (current) => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === nodeId ? { ...node, collapsed: !node.collapsed } : node,
      ),
    }))
  },

  deleteMindMapNode: (nodeId) => {
    const state = get()
    const mindmap = activeMindMapOf(state)
    if (!mindmap) return
    const node = mindmap.nodes.find((item) => item.id === nodeId)
    if (!node || node.id === mindmap.rootId) return
    const snapshot = snapshotOf(state)
    state.pushMindMapHistory(mindmap.id)
    const removed = new Set<string>([nodeId])
    let changed = true
    while (changed) {
      changed = false
      for (const item of mindmap.nodes) {
        if (item.parentId && removed.has(item.parentId) && !removed.has(item.id)) {
          removed.add(item.id)
          changed = true
        }
      }
    }
    state.updateMindMap(mindmap.id, (current) => ({
      ...current,
      nodes: current.nodes.filter((item) => !removed.has(item.id)),
    }))
    set({
      selectedMindMapNodeId: node.parentId ?? mindmap.rootId,
      undoSnapshot: snapshot,
    })
    state.notify(`已删除 ${removed.size} 个主题`, {
      action: { label: '撤销', run: () => get().restoreUndo() && get().notify('已恢复删除') },
    })
  },

  pushMindMapHistory: (mindMapId) =>
    set((state) => {
      const id = mindMapId ?? state.activeMindMapId
      const doc = state.data.mindmaps.find((mindmap) => mindmap.id === id)
      if (!doc) return {}
      const entry = state.mindmapHistory[id] ?? { past: [], future: [] }
      return {
        mindmapHistory: {
          ...state.mindmapHistory,
          [id]: {
            past: [...entry.past, structuredClone(doc)].slice(-HISTORY_LIMIT),
            future: [],
          },
        },
      }
    }),

  undoMindMap: (mindMapId) => {
    const state = get()
    const id = mindMapId ?? state.activeMindMapId
    const entry = state.mindmapHistory[id]
    const doc = state.data.mindmaps.find((mindmap) => mindmap.id === id)
    if (!entry || entry.past.length === 0 || !doc) return
    const previous = entry.past[entry.past.length - 1]
    set({
      data: replaceMindMap(state.data, id, previous),
      mindmapHistory: {
        ...state.mindmapHistory,
        [id]: {
          past: entry.past.slice(0, -1),
          future: [structuredClone(doc), ...entry.future].slice(0, HISTORY_LIMIT),
        },
      },
      selectedMindMapNodeId:
        state.selectedMindMapNodeId &&
        previous.nodes.some((node) => node.id === state.selectedMindMapNodeId)
          ? state.selectedMindMapNodeId
          : previous.rootId,
    })
  },

  redoMindMap: (mindMapId) => {
    const state = get()
    const id = mindMapId ?? state.activeMindMapId
    const entry = state.mindmapHistory[id]
    const doc = state.data.mindmaps.find((mindmap) => mindmap.id === id)
    if (!entry || entry.future.length === 0 || !doc) return
    const next = entry.future[0]
    set({
      data: replaceMindMap(state.data, id, next),
      mindmapHistory: {
        ...state.mindmapHistory,
        [id]: {
          past: [...entry.past, structuredClone(doc)].slice(-HISTORY_LIMIT),
          future: entry.future.slice(1),
        },
      },
      selectedMindMapNodeId:
        state.selectedMindMapNodeId && next.nodes.some((node) => node.id === state.selectedMindMapNodeId)
          ? state.selectedMindMapNodeId
          : next.rootId,
    })
  },

  replaceData: (data) => {
    const mindmaps = data.mindmaps ?? []
    const firstMindMap = mindmaps[0]
    set({
      data: { ...data, mindmaps },
      view: 'notes',
      activeNoteId: data.notes[0]?.id ?? null,
      activeCanvasId: data.canvases[0]?.id ?? '',
      activeMindMapId: firstMindMap?.id ?? '',
      selectedMindMapNodeId: firstMindMap?.rootId ?? null,
      selectedNodeIds: [],
      selectedEdgeId: null,
      history: {},
      searchQuery: '',
      activeTag: null,
      undoSnapshot: null,
    })
  },

  mergeData: (data, strategy = 'duplicate') =>
    set((state) => {
      const plan = planVaultMerge(state.data, data, strategy)
      const notes = plan.data.notes
      const mindmaps = plan.data.mindmaps
      const nextCanvasId = firstExistingCanvasId(plan.data, state.activeCanvasId)
      const nextMindMapId = firstExistingMindMapId(plan.data, state.activeMindMapId)
      return {
        data: plan.data,
        activeNoteId: state.activeNoteId ?? notes[0]?.id ?? null,
        activeCanvasId: nextCanvasId,
        activeMindMapId: nextMindMapId,
        selectedMindMapNodeId:
          state.selectedMindMapNodeId ??
          mindmaps.find((mindmap) => mindmap.id === nextMindMapId)?.rootId ??
          null,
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
