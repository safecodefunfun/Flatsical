import type { Folder, VaultData } from '../types'
import { folderPath } from './paths'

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

function folderKey(folders: Folder[], folderId: string): string {
  return folderPath(folders, folderId).join('/').toLowerCase()
}

/**
 * 把导入文件夹映射到现有文件夹：同名同路径直接复用，避免重复导入产生
 * 「文件夹甲」「文件夹甲 2」这类同名目录。
 */
function resolveIncomingFolders(
  current: Folder[],
  incoming: Folder[],
): { folders: Folder[]; folderIdMap: Map<string, string> } {
  const pathToId = new Map<string, string>()
  for (const folder of current) {
    pathToId.set(folderKey(current, folder.id), folder.id)
  }

  const folderIdMap = new Map<string, string>()
  const added: Folder[] = []
  const ordered = [...incoming].sort(
    (a, b) => folderPath(incoming, a.id).length - folderPath(incoming, b.id).length,
  )

  for (const folder of ordered) {
    const path = folderPath(incoming, folder.id).map((segment) => segment.toLowerCase())
    const key = path.join('/')
    const existing = pathToId.get(key)
    if (existing) {
      folderIdMap.set(folder.id, existing)
      continue
    }
    const parentKey = path.slice(0, -1).join('/')
    const parentId = parentKey ? (pathToId.get(parentKey) ?? null) : null
    pathToId.set(key, folder.id)
    folderIdMap.set(folder.id, folder.id)
    added.push({ id: folder.id, name: folder.name, parentId })
  }

  return { folders: added, folderIdMap }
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
  const { folders: incomingFolders, folderIdMap } = resolveIncomingFolders(
    current.folders,
    incoming.folders,
  )
  const folders = [...current.folders, ...incomingFolders]
  const remapFolder = (folderId: string | null): string | null =>
    folderId ? (folderIdMap.get(folderId) ?? folderId) : null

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
          folderId: remapFolder(note.folderId),
          updatedAt: Math.max(notes[index].updatedAt, note.updatedAt),
        }
        updatedNotes += 1
      }
      continue
    }
    if (noteIds.has(note.id)) continue
    noteIds.add(note.id)
    notes.push({ ...note, folderId: remapFolder(note.folderId) })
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
