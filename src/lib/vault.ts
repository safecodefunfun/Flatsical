import JSZip from 'jszip'
import type { CanvasDoc, Folder, Note, VaultData } from '../types'
import { isValidVault, normalizeVault } from '../store/storage'
import { canvasToMarkdown } from './canvasMarkdown'
import { extractTags } from './markdown'
import { mindMapToMarkdown } from './mindmap'
import { uid } from './id'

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

export function noteToMarkdown(note: Note, folders: Folder[]): string {
  const path = folderPath(folders, note.folderId)
  const tags = extractTags(note.content)
  const lines = [
    '---',
    `id: ${note.id}`,
    `title: ${note.title}`,
    `folder: ${path.join('/')}`,
    `tags: ${tags.join(', ')}`,
    `created: ${new Date(note.createdAt).toISOString()}`,
    `updated: ${new Date(note.updatedAt).toISOString()}`,
    '---',
    '',
    note.content,
    '',
  ]
  return lines.join('\n')
}

export function canvasMarkdownFor(data: VaultData, canvas: CanvasDoc): string {
  const noteTitles = Object.fromEntries(data.notes.map((note) => [note.id, note.title]))
  return canvasToMarkdown(canvas, noteTitles)
}

/** 打包整个知识库：笔记 Markdown + 画布 Markdown + 可回导的 JSON。 */
export async function buildVaultZip(data: VaultData): Promise<Blob> {
  const zip = new JSZip()
  const usedPaths = new Set<string>()

  for (const note of data.notes) {
    const segments = folderPath(data.folders, note.folderId)
    let base = `notes/${segments.length ? `${segments.join('/')}/` : ''}${sanitizeFileName(note.title, '笔记')}`
    let path = `${base}.md`
    let index = 2
    while (usedPaths.has(path)) {
      path = `${base} ${index}.md`
      index += 1
    }
    usedPaths.add(path)
    zip.file(path, noteToMarkdown(note, data.folders))
  }

  const usedCanvasPaths = new Set<string>()
  for (const canvas of data.canvases) {
    let base = `canvases/${sanitizeFileName(canvas.title, '画布')}`
    let path = `${base}.md`
    let index = 2
    while (usedCanvasPaths.has(path)) {
      path = `${base} ${index}.md`
      index += 1
    }
    usedCanvasPaths.add(path)
    zip.file(path, canvasMarkdownFor(data, canvas))
  }

  const usedMindMapPaths = new Set<string>()
  for (const mindmap of data.mindmaps ?? []) {
    let base = `mindmaps/${sanitizeFileName(mindmap.title, '思维导图')}`
    let path = `${base}.md`
    let index = 2
    while (usedMindMapPaths.has(path)) {
      path = `${base} ${index}.md`
      index += 1
    }
    usedMindMapPaths.add(path)
    zip.file(path, mindMapToMarkdown(mindmap))
  }

  zip.file('flatsical-vault.json', JSON.stringify(data, null, 2))
  zip.file(
    'README.md',
    [
      '# Flatsical 知识库导出',
      '',
      '- `notes/`：每篇笔记一个 Markdown 文件，frontmatter 中包含 id / 标题 / 文件夹 / 标签 / 时间。',
      '- `canvases/`：每个画布一个可读的 Markdown 结构文件。',
      '- `mindmaps/`：每个思维导图一个嵌套 Markdown 列表文件。',
      '- `flatsical-vault.json`：完整数据快照，可在 Flatsical 中导入以无损恢复。',
      '',
      `导出时间：${new Date().toISOString()}`,
      '',
    ].join('\n'),
  )

  return zip.generateAsync({ type: 'blob' })
}

export interface ParsedMarkdownNote {
  title: string
  content: string
  folderPath: string
}

function parseFrontmatter(raw: string): { meta: Record<string, string>; body: string } {
  const normalized = raw.replace(/^\uFEFF/, '')
  if (!normalized.startsWith('---')) return { meta: {}, body: normalized }
  const end = normalized.indexOf('\n---', 3)
  if (end < 0) return { meta: {}, body: normalized }
  const header = normalized.slice(3, end).trim()
  const body = normalized.slice(end + 4).replace(/^\r?\n/, '')
  const meta: Record<string, string> = {}
  for (const line of header.split(/\r?\n/)) {
    const index = line.indexOf(':')
    if (index <= 0) continue
    meta[line.slice(0, index).trim().toLowerCase()] = line.slice(index + 1).trim()
  }
  return { meta, body }
}

export function parseMarkdownNote(
  fileName: string,
  raw: string,
  relativePath = '',
): ParsedMarkdownNote {
  const { meta, body } = parseFrontmatter(raw)
  const fileTitle = fileName.replace(/\.(md|markdown|txt)$/i, '').trim()
  const title = (meta.title || fileTitle || '未命名笔记').trim()
  let content = body.trimStart()
  if (!content.trim()) content = `# ${title}\n\n`
  const metaTags = (meta.tags ?? '')
    .split(/[,，\s]+/)
    .map((tag) => tag.replace(/^#/, '').trim())
    .filter(Boolean)
  if (metaTags.length > 0) {
    const existing = new Set(extractTags(content).map((tag) => tag.toLowerCase()))
    const missing = metaTags.filter((tag) => !existing.has(tag.toLowerCase()))
    if (missing.length > 0) {
      content = `${content.trimEnd()}\n\n${missing.map((tag) => `#${tag}`).join(' ')}\n`
    }
  }
  const dirs = relativePath.split('/')
  dirs.pop()
  const folderPath = (meta.folder || dirs.join('/')).trim()
  return { title, content, folderPath }
}

function hashString(value: string): string {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0
  }
  return Math.abs(hash).toString(36)
}

export function markdownFilesToVault(
  files: { name: string; content: string; path?: string }[],
  now = Date.now(),
): VaultData {
  const folders: Folder[] = []
  const notes: Note[] = []
  const folderIdByPath = new Map<string, string>()

  const ensureFolder = (path: string): string | null => {
    const trimmed = path.replace(/^\/+|\/+$/g, '').trim()
    if (!trimmed) return null
    let parentId: string | null = null
    let accumulated = ''
    for (const segment of trimmed.split('/')) {
      accumulated = accumulated ? `${accumulated}/${segment}` : segment
      let id = folderIdByPath.get(accumulated)
      if (!id) {
        id = `folder_import_${hashString(accumulated)}`
        folderIdByPath.set(accumulated, id)
        folders.push({ id, name: segment, parentId })
      }
      parentId = id
    }
    return parentId
  }

  files.forEach((file, index) => {
    const parsed = parseMarkdownNote(file.name, file.content, file.path ?? '')
    const folderId = ensureFolder(parsed.folderPath)
    const stamp = now + index
    notes.push({
      id: uid('note'),
      title: parsed.title,
      content: parsed.content,
      folderId,
      createdAt: stamp,
      updatedAt: stamp,
    })
  })

  return { version: 1, notes, folders, canvases: [], mindmaps: [] }
}

async function readZip(file: File): Promise<VaultData> {
  const zip = await JSZip.loadAsync(file)
  const snapshot = zip.file('flatsical-vault.json')
  if (snapshot) {
    const parsed = JSON.parse(await snapshot.async('text')) as unknown
    if (isValidVault(parsed)) return normalizeVault(parsed)
  }
  const entries = Object.values(zip.files).filter(
    (entry) => !entry.dir && /\.(md|markdown|txt)$/i.test(entry.name),
  )
  const files: { name: string; content: string; path: string }[] = []
  for (const entry of entries) {
    const content = await entry.async('text')
    const name = entry.name.split('/').pop() ?? entry.name
    const path = entry.name.replace(/^notes\//, '')
    files.push({ name, content, path })
  }
  if (files.length === 0) throw new Error('压缩包中未找到 Markdown 笔记或 flatsical-vault.json')
  return markdownFilesToVault(files)
}

export interface ImportOutcome {
  data: VaultData
  mode: 'replace' | 'merge'
  message: string
}

/** 支持 .json 完整快照、.zip 导出包、以及多个 .md 文件。 */
export async function importVaultFiles(files: File[]): Promise<ImportOutcome> {
  if (files.length === 0) throw new Error('没有选择文件')

  const jsonFile = files.find((file) => /\.json$/i.test(file.name))
  if (jsonFile) {
    const parsed = JSON.parse(await jsonFile.text()) as unknown
    if (!isValidVault(parsed)) throw new Error('JSON 不是有效的 Flatsical 知识库快照')
    const data = normalizeVault(parsed)
    return {
      data,
      mode: 'replace',
      message: `已恢复知识库：${data.notes.length} 篇笔记、${data.canvases.length} 个画布、${
        data.mindmaps?.length ?? 0
      } 张思维导图`,
    }
  }

  const zipFile = files.find((file) => /\.zip$/i.test(file.name))
  if (zipFile) {
    const data = await readZip(zipFile)
    return {
      data,
      mode: 'replace',
      message: `已导入 ${zipFile.name}：${data.notes.length} 篇笔记、${data.canvases.length} 个画布`,
    }
  }

  const markdownFiles = files.filter((file) => /\.(md|markdown|txt)$/i.test(file.name))
  if (markdownFiles.length === 0) throw new Error('仅支持 .json / .zip / .md 文件')
  const payload: { name: string; content: string; path?: string }[] = []
  for (const file of markdownFiles) {
    payload.push({
      name: file.name,
      content: await file.text(),
      path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    })
  }
  const data = markdownFilesToVault(payload)
  return {
    data,
    mode: 'merge',
    message: `已导入 ${data.notes.length} 篇 Markdown 笔记`,
  }
}
