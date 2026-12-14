import type { VaultData, ViewMode } from '../types'
import type { Note, CanvasDoc, Folder, MindMapDoc } from '../types'

export const STORAGE_KEY = 'flatsical:v1'

export interface PersistedState {
  data: VaultData
  activeNoteId: string | null
  activeCanvasId: string
  activeMindMapId: string
  view: ViewMode
}

export interface PersistSource {
  getState: () => PersistedState
  subscribe: (listener: (state: PersistedState, previous: PersistedState) => void) => () => void
}

function hasArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

/** 兼容旧版本快照：缺少 mindmaps 时补齐为空数组。 */
export function normalizeVault(data: VaultData): VaultData {
  const raw = data as VaultData & { mindmaps?: MindMapDoc[] }
  return { ...data, mindmaps: Array.isArray(raw.mindmaps) ? raw.mindmaps : [] }
}

export function isValidVault(value: unknown): value is VaultData {
  if (!value || typeof value !== 'object') return false
  const vault = value as Partial<VaultData>
  if (vault.version !== 1) return false
  if (!hasArray(vault.notes) || !hasArray(vault.folders) || !hasArray(vault.canvases)) return false
  const notesOk = vault.notes.every(
    (note) =>
      note &&
      typeof (note as Note).id === 'string' &&
      typeof (note as Note).title === 'string' &&
      typeof (note as Note).content === 'string',
  )
  const foldersOk = vault.folders.every(
    (folder) =>
      folder &&
      typeof (folder as Folder).id === 'string' &&
      typeof (folder as Folder).name === 'string',
  )
  const canvasesOk = vault.canvases.every(
    (canvas) =>
      canvas &&
      typeof (canvas as CanvasDoc).id === 'string' &&
      typeof (canvas as CanvasDoc).title === 'string' &&
      hasArray((canvas as CanvasDoc).nodes) &&
      hasArray((canvas as CanvasDoc).edges),
  )
  const mindmapsOk =
    vault.mindmaps === undefined ||
    (hasArray(vault.mindmaps) &&
      vault.mindmaps.every(
        (mindmap) =>
          mindmap &&
          typeof (mindmap as MindMapDoc).id === 'string' &&
          typeof (mindmap as MindMapDoc).title === 'string' &&
          typeof (mindmap as MindMapDoc).rootId === 'string' &&
          hasArray((mindmap as MindMapDoc).nodes),
      ))
  return notesOk && foldersOk && canvasesOk && mindmapsOk
}

export function loadPersistedState(): PersistedState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedState>
    if (!isValidVault(parsed.data)) return null
    const data = normalizeVault(parsed.data)
    const activeCanvasId =
      data.canvases.find((canvas) => canvas.id === parsed.activeCanvasId)?.id ??
      data.canvases[0]?.id ??
      ''
    const activeMindMapId =
      data.mindmaps.find((mindmap) => mindmap.id === parsed.activeMindMapId)?.id ??
      data.mindmaps[0]?.id ??
      ''
    const activeNoteId =
      data.notes.find((note) => note.id === parsed.activeNoteId)?.id ?? null
    const view: ViewMode =
      parsed.view === 'canvas' ||
      parsed.view === 'mindmap' ||
      parsed.view === 'graph' ||
      parsed.view === 'notes'
        ? parsed.view
        : 'notes'
    return { data, activeNoteId, activeCanvasId, activeMindMapId, view }
  } catch {
    return null
  }
}

export function savePersistedState(state: PersistedState): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        data: state.data,
        activeNoteId: state.activeNoteId,
        activeCanvasId: state.activeCanvasId,
        activeMindMapId: state.activeMindMapId,
        view: state.view,
      }),
    )
  } catch {
    // 本地存储不可用（隐私模式/配额已满）时静默降级，数据仍保留在内存中。
  }
}

export function bindPersistence(store: PersistSource): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  const flush = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    savePersistedState(store.getState())
  }
  const unsubscribe = store.subscribe(() => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(flush, 250)
  })
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', flush)
  }
  return () => {
    unsubscribe()
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', flush)
    }
    flush()
  }
}
