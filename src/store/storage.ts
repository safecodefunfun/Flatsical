import type { VaultData, ViewMode } from '../types'
import type { Note, CanvasDoc, Folder, MindMapDoc } from '../types'

export const STORAGE_KEY = 'flatsical:v1'
/** 无法解析/校验失败的原始快照会先备份到这里，避免被种子数据覆盖后丢失。 */
export const BACKUP_KEY = 'flatsical:v1:corrupt'

export interface LoadIssue {
  reason: 'unparsable' | 'invalid'
  raw: string
  backupKey: string
}

let pendingLoadIssue: LoadIssue | null = null

/** 读取启动时检测到的问题快照（只在本模块内记录一次）。 */
export function getPendingLoadIssue(): LoadIssue | null {
  return pendingLoadIssue
}

export function clearPendingLoadIssue(): void {
  pendingLoadIssue = null
}

function rememberLoadIssue(reason: LoadIssue['reason'], raw: string): void {
  let backupKey = BACKUP_KEY
  try {
    window.localStorage.setItem(BACKUP_KEY, raw)
  } catch {
    // 备份写入失败（配额/隐私模式）时仍保留内存中的原文，供本次会话导出。
  }
  pendingLoadIssue = { reason, raw, backupKey }
}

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

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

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
    let parsed: Partial<PersistedState>
    try {
      parsed = JSON.parse(raw) as Partial<PersistedState>
    } catch {
      rememberLoadIssue('unparsable', raw)
      return null
    }
    if (!isValidVault(parsed.data)) {
      rememberLoadIssue('invalid', raw)
      return null
    }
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

export function savePersistedState(state: PersistedState): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false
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
    return true
  } catch {
    // 本地存储不可用（隐私模式/配额已满）时由调用方上抛失败，不再静默吞掉。
    return false
  }
}

function samePersisted(state: PersistedState, previous: PersistedState): boolean {
  return (
    state.data === previous.data &&
    state.activeNoteId === previous.activeNoteId &&
    state.activeCanvasId === previous.activeCanvasId &&
    state.activeMindMapId === previous.activeMindMapId &&
    state.view === previous.view
  )
}

export function bindPersistence(
  store: PersistSource,
  onStatus?: (status: SaveStatus) => void,
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  let idleTimer: ReturnType<typeof setTimeout> | null = null

  const report = (status: SaveStatus) => {
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
    onStatus?.(status)
    if (status === 'saved') {
      idleTimer = setTimeout(() => onStatus?.('idle'), 8000)
    }
  }

  const flush = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    report(savePersistedState(store.getState()) ? 'saved' : 'error')
  }

  const unsubscribe = store.subscribe((state, previous) => {
    if (samePersisted(state, previous)) return
    report('saving')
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
    if (idleTimer) clearTimeout(idleTimer)
    flush()
  }
}
