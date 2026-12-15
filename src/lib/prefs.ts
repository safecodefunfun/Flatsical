import type { ViewMode } from '../types'
import type { MindMapDirection } from './mindmap'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export interface Prefs {
  theme: ThemeMode
  sidebarOpen: boolean
  inspectorOpen: Record<ViewMode, boolean>
  expandedFolderIds: string[]
  mindmapDirection: MindMapDirection
}

/** UI 偏好单独存放，避免影响 `flatsical:v1` 的数据快照兼容性。 */
export const PREFS_KEY = 'flatsical:prefs'

export const DEFAULT_PREFS: Prefs = {
  theme: 'light',
  sidebarOpen: true,
  inspectorOpen: { notes: false, canvas: false, mindmap: true, graph: false },
  expandedFolderIds: [],
  mindmapDirection: 'both',
}

export function resolveTheme(theme: ThemeMode): ResolvedTheme {
  if (theme === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return 'light'
  }
  return theme
}

export function applyTheme(theme: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(theme)
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved
    document.documentElement.style.colorScheme = resolved
  }
  return resolved
}

export function loadPrefs(): Prefs {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_PREFS }
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return { ...DEFAULT_PREFS }
    const parsed = JSON.parse(raw) as Partial<Prefs>
    const theme: ThemeMode =
      parsed.theme === 'dark' || parsed.theme === 'light' || parsed.theme === 'system'
        ? parsed.theme
        : DEFAULT_PREFS.theme
    return {
      theme,
      sidebarOpen: typeof parsed.sidebarOpen === 'boolean' ? parsed.sidebarOpen : true,
      inspectorOpen: { ...DEFAULT_PREFS.inspectorOpen, ...(parsed.inspectorOpen ?? {}) },
      expandedFolderIds: Array.isArray(parsed.expandedFolderIds)
        ? parsed.expandedFolderIds.filter((id): id is string => typeof id === 'string')
        : [],
      mindmapDirection:
        parsed.mindmapDirection === 'right' ||
        parsed.mindmapDirection === 'left' ||
        parsed.mindmapDirection === 'both'
          ? parsed.mindmapDirection
          : DEFAULT_PREFS.mindmapDirection,
    }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function savePrefs(patch: Partial<Prefs>): Prefs {
  const next = { ...loadPrefs(), ...patch }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next))
    } catch {
      // 偏好写入失败不影响数据本身，忽略即可。
    }
  }
  return next
}
