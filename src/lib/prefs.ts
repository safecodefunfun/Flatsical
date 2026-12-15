import type { ViewMode } from '../types'
import type { MindMapDirection } from './mindmap'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'
export type Density = 'comfortable' | 'compact'

export interface CanvasViewport {
  x: number
  y: number
  scale: number
}

export const ACCENT_PRESETS = [
  { key: 'blue', label: '靛蓝' },
  { key: 'violet', label: '紫罗兰' },
  { key: 'green', label: '森林绿' },
  { key: 'amber', label: '琥珀' },
  { key: 'rose', label: '玫瑰' },
  { key: 'slate', label: '石板灰' },
] as const

export type AccentKey = (typeof ACCENT_PRESETS)[number]['key']

export const DENSITY_OPTIONS: { key: Density; label: string }[] = [
  { key: 'comfortable', label: '舒适' },
  { key: 'compact', label: '紧凑' },
]

export const SIDEBAR_WIDTH = { min: 200, max: 360, default: 248 }
export const INSPECTOR_WIDTH = { min: 240, max: 400, default: 280 }

export interface Prefs {
  theme: ThemeMode
  sidebarOpen: boolean
  inspectorOpen: Record<ViewMode, boolean>
  expandedFolderIds: string[]
  mindmapDirection: MindMapDirection
  density: Density
  accent: AccentKey
  sidebarWidth: number
  inspectorWidth: number
  /** 每个画布上次的视口（UI 偏好，不写入数据快照）。 */
  canvasViewports: Record<string, CanvasViewport>
  /** 每篇笔记上次的阅读/编辑滚动位置。 */
  noteScroll: Record<string, number>
}

/** UI 偏好单独存放，避免影响 `flatsical:v1` 的数据快照兼容性。 */
export const PREFS_KEY = 'flatsical:prefs'

export const DEFAULT_PREFS: Prefs = {
  theme: 'light',
  sidebarOpen: true,
  inspectorOpen: { notes: false, canvas: false, mindmap: true, graph: false },
  expandedFolderIds: [],
  mindmapDirection: 'both',
  density: 'comfortable',
  accent: 'blue',
  sidebarWidth: SIDEBAR_WIDTH.default,
  inspectorWidth: INSPECTOR_WIDTH.default,
  canvasViewports: {},
  noteScroll: {},
}

const VIEWPORT_LIMIT = 24
const NOTE_SCROLL_LIMIT = 80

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

export function applyDensity(density: Density): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.density = density
  }
}

export function applyAccent(accent: AccentKey): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.accent = accent
  }
}

function isAccent(value: unknown): value is AccentKey {
  return ACCENT_PRESETS.some((preset) => preset.key === value)
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

function sanitizeViewports(value: unknown): Record<string, CanvasViewport> {
  if (!value || typeof value !== 'object') return {}
  const result: Record<string, CanvasViewport> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue
    const entry = raw as Partial<CanvasViewport>
    if (
      typeof entry.x !== 'number' ||
      typeof entry.y !== 'number' ||
      typeof entry.scale !== 'number' ||
      !Number.isFinite(entry.x) ||
      !Number.isFinite(entry.y) ||
      !Number.isFinite(entry.scale)
    ) {
      continue
    }
    result[key] = {
      x: entry.x,
      y: entry.y,
      scale: Math.min(4, Math.max(0.1, entry.scale)),
    }
  }
  return result
}

function sanitizeNoteScroll(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object') return {}
  const result: Record<string, number> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) continue
    result[key] = Math.round(raw)
  }
  return result
}

function readPrefs(): Prefs {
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
      density: parsed.density === 'compact' ? 'compact' : 'comfortable',
      accent: isAccent(parsed.accent) ? parsed.accent : DEFAULT_PREFS.accent,
      sidebarWidth: clampNumber(
        parsed.sidebarWidth,
        SIDEBAR_WIDTH.min,
        SIDEBAR_WIDTH.max,
        SIDEBAR_WIDTH.default,
      ),
      inspectorWidth: clampNumber(
        parsed.inspectorWidth,
        INSPECTOR_WIDTH.min,
        INSPECTOR_WIDTH.max,
        INSPECTOR_WIDTH.default,
      ),
      canvasViewports: sanitizeViewports(parsed.canvasViewports),
      noteScroll: sanitizeNoteScroll(parsed.noteScroll),
    }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

let cached: Prefs | null = null

export function loadPrefs(): Prefs {
  if (!cached) cached = readPrefs()
  return cached
}

function writePrefs(next: Prefs): void {
  cached = next
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(next))
  } catch {
    // 偏好写入失败不影响数据本身，忽略即可。
  }
}

export function savePrefs(patch: Partial<Prefs>): Prefs {
  const next = { ...loadPrefs(), ...patch }
  writePrefs(next)
  return next
}

/** 只保留最近的若干条目，避免长期使用后偏好无限增长。 */
function trimRecord<T>(record: Record<string, T>, limit: number): Record<string, T> {
  const keys = Object.keys(record)
  if (keys.length <= limit) return record
  const keep = new Set(keys.slice(keys.length - limit))
  return Object.fromEntries(Object.entries(record).filter(([key]) => keep.has(key)))
}

export function getCanvasViewport(canvasId: string): CanvasViewport | null {
  return loadPrefs().canvasViewports[canvasId] ?? null
}

export function rememberCanvasViewport(canvasId: string, viewport: CanvasViewport): void {
  const current = loadPrefs()
  savePrefs({
    canvasViewports: trimRecord({ ...current.canvasViewports, [canvasId]: viewport }, VIEWPORT_LIMIT),
  })
}

export function getNoteScroll(noteId: string): number {
  return loadPrefs().noteScroll[noteId] ?? 0
}

export function rememberNoteScroll(noteId: string, scrollTop: number): void {
  if (!Number.isFinite(scrollTop)) return
  const current = loadPrefs()
  savePrefs({
    noteScroll: trimRecord(
      { ...current.noteScroll, [noteId]: Math.max(0, Math.round(scrollTop)) },
      NOTE_SCROLL_LIMIT,
    ),
  })
}

/** 测试用：清空模块内缓存，强制重新读取 localStorage。 */
export function resetPrefsCache(): void {
  cached = null
}
