import type { Folder } from '../types'

/** 文件名清理与文件夹路径换算：不依赖 JSZip，可安全用于首屏模块。 */
export function sanitizeFileName(name: string, fallback = '未命名'): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/-+/g, '-')
    .trim()
    .replace(/^[.\-]+|[.\-]+$/g, '')
  return cleaned.slice(0, 80) || fallback
}

export function folderPath(folders: Folder[], folderId: string | null): string[] {
  const segments: string[] = []
  const seen = new Set<string>()
  let current = folders.find((folder) => folder.id === folderId)
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    segments.unshift(sanitizeFileName(current.name, '文件夹'))
    const parentId = current.parentId
    current = parentId ? folders.find((folder) => folder.id === parentId) : undefined
  }
  return segments
}
