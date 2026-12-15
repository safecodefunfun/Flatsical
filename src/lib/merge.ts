import type { VaultData } from '../types'

export type MergeStrategy = 'duplicate' | 'skip' | 'overwrite'

export interface MergePlan {
  data: VaultData
  addedNotes: number
  updatedNotes: number
  skippedNotes: number
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase()
}

/**
 * 计算「当前知识库 + 导入数据」的合并结果。
 * 只影响笔记/文件夹/画布/导图的集合，不改动 `VaultData` 结构本身。
 */
export function planVaultMerge(
  current: VaultData,
  incoming: VaultData,
  strategy: MergeStrategy = 'duplicate',
): MergePlan {
  const folderIds = new Set(current.folders.map((folder) => folder.id))
  const folders = [...current.folders]
  for (const folder of incoming.folders) {
    if (folderIds.has(folder.id)) continue
    folderIds.add(folder.id)
    folders.push(folder)
  }

  const noteIds = new Set(current.notes.map((note) => note.id))
  const notes = [...current.notes]
  const byTitle = new Map(current.notes.map((note) => [normalizeTitle(note.title), note.id]))
  let addedNotes = 0
  let updatedNotes = 0
  let skippedNotes = 0

  for (const note of incoming.notes) {
    const matchId = byTitle.get(normalizeTitle(note.title))
    if (strategy !== 'duplicate' && matchId) {
      if (strategy === 'skip') {
        skippedNotes += 1
        continue
      }
      const index = notes.findIndex((item) => item.id === matchId)
      if (index >= 0) {
        notes[index] = {
          ...notes[index],
          content: note.content,
          folderId: note.folderId,
          updatedAt: Math.max(notes[index].updatedAt, note.updatedAt),
        }
        updatedNotes += 1
      }
      continue
    }
    if (noteIds.has(note.id)) continue
    noteIds.add(note.id)
    notes.push(note)
    byTitle.set(normalizeTitle(note.title), note.id)
    addedNotes += 1
  }

  const canvasIds = new Set(current.canvases.map((canvas) => canvas.id))
  const canvases = [...current.canvases]
  for (const canvas of incoming.canvases) {
    if (canvasIds.has(canvas.id)) continue
    canvasIds.add(canvas.id)
    canvases.push(canvas)
  }

  const mindMapIds = new Set(current.mindmaps.map((mindmap) => mindmap.id))
  const mindmaps = [...current.mindmaps]
  for (const mindmap of incoming.mindmaps ?? []) {
    if (mindMapIds.has(mindmap.id)) continue
    mindMapIds.add(mindmap.id)
    mindmaps.push(mindmap)
  }

  return {
    data: { ...current, notes, folders, canvases, mindmaps },
    addedNotes,
    updatedNotes,
    skippedNotes,
  }
}

/** 导入预览：列出与现有笔记同名的条目，供冲突策略选择。 */
export function findTitleConflicts(
  current: VaultData,
  incoming: VaultData,
): { title: string; currentId: string; incomingId: string }[] {
  const byTitle = new Map(current.notes.map((note) => [normalizeTitle(note.title), note]))
  const seen = new Set<string>()
  const conflicts: { title: string; currentId: string; incomingId: string }[] = []
  for (const note of incoming.notes) {
    const key = normalizeTitle(note.title)
    if (!key || seen.has(key)) continue
    const match = byTitle.get(key)
    if (!match) continue
    seen.add(key)
    conflicts.push({ title: note.title, currentId: match.id, incomingId: note.id })
  }
  return conflicts
}
