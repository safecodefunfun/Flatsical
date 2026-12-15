import type { Note } from '../types'

export interface WikiLink {
  target: string
  alias: string
  embed: boolean
}

export interface InlineToken {
  type: 'text' | 'wiki' | 'tag'
  value: string
  target?: string
  alias?: string
  embed?: boolean
}

const WIKI_RE = /(!?)\[\[([^[\]]+?)\]\]/g
const TAG_RE = /(^|[\s(（，,、。；;])#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/gu

/** 去掉围栏代码块与行内代码，避免把代码里的 [[链接]] 当成真实引用。 */
export function stripCodeBlocks(content: string): string {
  return content.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ')
}

export function parseWikiLink(raw: string): WikiLink | null {
  const match = /^(!?)\[\[([^[\]]+?)\]\]$/.exec(raw.trim())
  if (!match) return null
  const [, bang, body] = match
  const pipeIndex = body.indexOf('|')
  const targetPart = (pipeIndex >= 0 ? body.slice(0, pipeIndex) : body).trim()
  const alias = pipeIndex >= 0 ? body.slice(pipeIndex + 1).trim() : ''
  const target = targetPart.split('#')[0].trim()
  if (!target) return null
  return { target, alias: alias || target, embed: bang === '!' }
}

export function extractWikiLinks(content: string): WikiLink[] {
  const clean = stripCodeBlocks(content)
  const links: WikiLink[] = []
  let match: RegExpExecArray | null
  WIKI_RE.lastIndex = 0
  while ((match = WIKI_RE.exec(clean)) !== null) {
    const parsed = parseWikiLink(match[0])
    if (parsed) links.push(parsed)
  }
  return links
}

export function isCanvasTarget(target: string): boolean {
  return target.startsWith('canvas:')
}

export function canvasIdFromTarget(target: string): string | null {
  return target.startsWith('canvas:') ? target.slice('canvas:'.length).trim() || null : null
}

/** 笔记之间的引用目标（排除画布嵌入）。 */
export function extractNoteTargets(content: string): string[] {
  return extractWikiLinks(content)
    .filter((link) => !isCanvasTarget(link.target))
    .map((link) => link.target)
}

export function extractCanvasRefs(content: string): string[] {
  const ids = new Set<string>()
  for (const link of extractWikiLinks(content)) {
    const id = canvasIdFromTarget(link.target)
    if (id) ids.add(id)
  }
  return [...ids]
}

function tokenizeTags(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let last = 0
  let match: RegExpExecArray | null
  TAG_RE.lastIndex = 0
  while ((match = TAG_RE.exec(text)) !== null) {
    const [full, prefix, tag] = match
    const tagStart = match.index + prefix.length
    if (tagStart > last) tokens.push({ type: 'text', value: text.slice(last, tagStart) })
    tokens.push({ type: 'tag', value: tag })
    last = match.index + full.length
  }
  if (last < text.length) tokens.push({ type: 'text', value: text.slice(last) })
  return tokens.length > 0 ? tokens : [{ type: 'text', value: text }]
}

/** 把一段纯文本切成普通文本 / 双链 / 标签令牌，供预览渲染使用。 */
export function tokenizeInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let last = 0
  let match: RegExpExecArray | null
  WIKI_RE.lastIndex = 0
  while ((match = WIKI_RE.exec(text)) !== null) {
    if (match.index > last) tokens.push(...tokenizeTags(text.slice(last, match.index)))
    const link = parseWikiLink(match[0])
    if (link) {
      tokens.push({
        type: 'wiki',
        value: match[0],
        target: link.target,
        alias: link.alias,
        embed: link.embed,
      })
    } else {
      tokens.push({ type: 'text', value: match[0] })
    }
    last = match.index + match[0].length
  }
  if (last < text.length) tokens.push(...tokenizeTags(text.slice(last)))
  return tokens
}

export function extractTags(content: string): string[] {
  const clean = stripCodeBlocks(content)
  const seen = new Set<string>()
  const tags: string[] = []
  let match: RegExpExecArray | null
  TAG_RE.lastIndex = 0
  while ((match = TAG_RE.exec(clean)) !== null) {
    const tag = match[2]
    const key = tag.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      tags.push(tag)
    }
  }
  return tags
}

export function collectVaultTags(notes: Note[]): { tag: string; count: number }[] {
  const counts = new Map<string, { tag: string; count: number }>()
  for (const note of notes) {
    for (const tag of extractTags(note.content)) {
      const key = tag.toLowerCase()
      const entry = counts.get(key)
      if (entry) entry.count += 1
      else counts.set(key, { tag, count: 1 })
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'zh-CN'),
  )
}

export function normalizeTitle(title: string): string {
  return title.trim().toLowerCase()
}

/** 通过标题（忽略大小写）或 id 查找笔记。 */
export function resolveNote(notes: Note[], target: string): Note | undefined {
  const wanted = normalizeTitle(target)
  return (
    notes.find((note) => note.id === target) ??
    notes.find((note) => normalizeTitle(note.title) === wanted)
  )
}

export function buildBacklinkMap(notes: Note[]): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const source of notes) {
    const targets = new Set(extractNoteTargets(source.content))
    for (const target of targets) {
      const targetNote = resolveNote(notes, target)
      if (!targetNote || targetNote.id === source.id) continue
      const list = map.get(targetNote.id) ?? []
      list.push(source.id)
      map.set(targetNote.id, list)
    }
  }
  return map
}

export function getBacklinks(notes: Note[], noteId: string): Note[] {
  const map = buildBacklinkMap(notes)
  const ids = map.get(noteId) ?? []
  return ids
    .map((id) => notes.find((note) => note.id === id))
    .filter((note): note is Note => Boolean(note))
}

/** 反链上下文片段：优先截取 [[目标]] 附近的内容，找不到时退化为开头。 */
export function backlinkSnippet(content: string, targetTitle: string, length = 110): string {
  const flat = stripCodeBlocks(content).replace(/\s+/g, ' ').trim()
  const needle = `[[${targetTitle.trim().toLowerCase()}`
  const index = flat.toLowerCase().indexOf(needle)
  if (index < 0) {
    return `${flat.slice(0, length)}${flat.length > length ? '…' : ''}`
  }
  const start = Math.max(0, index - Math.floor(length / 3))
  const snippet = flat.slice(start, start + length)
  return `${start > 0 ? '…' : ''}${snippet}${start + length < flat.length ? '…' : ''}`
}

export interface SearchResult {
  note: Note
  score: number
  snippet: string
}

export function searchNotes(notes: Note[], query: string): SearchResult[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const results: SearchResult[] = []
  for (const note of notes) {
    const titleIndex = note.title.toLowerCase().indexOf(q)
    const contentIndex = note.content.toLowerCase().indexOf(q)
    if (titleIndex < 0 && contentIndex < 0) continue
    let score = 0
    if (titleIndex >= 0) score += 100 - Math.min(titleIndex, 50)
    if (contentIndex >= 0) {
      const occurrences = note.content.toLowerCase().split(q).length - 1
      score += Math.min(occurrences, 10) * 5
    }
    const snippet = buildSnippet(note.content, contentIndex)
    results.push({ note, score, snippet })
  }
  return results.sort((a, b) => b.score - a.score || a.note.title.localeCompare(b.note.title))
}

function buildSnippet(content: string, index: number): string {
  const flat = content.replace(/\s+/g, ' ').trim()
  if (index < 0) return flat.slice(0, 90)
  const compactPrefix = content.slice(0, index).replace(/\s+/g, ' ').length
  const start = Math.max(0, compactPrefix - 30)
  const snippet = flat.slice(start, start + 110)
  return `${start > 0 ? '…' : ''}${snippet}${start + 110 < flat.length ? '…' : ''}`
}

export function countWords(content: string): number {
  const chinese = (content.match(/[\u4e00-\u9fa5]/g) ?? []).length
  const words = (content.match(/[A-Za-z0-9_]+/g) ?? []).length
  return chinese + words
}

interface MdastNode {
  type: string
  value?: string
  url?: string
  children?: MdastNode[]
  data?: Record<string, unknown>
}

function tokensToMdast(value: string): MdastNode[] {
  return tokenizeInline(value).map((token) => {
    if (token.type === 'wiki') {
      const target = token.target ?? ''
      const url = isCanvasTarget(target)
        ? `flatsical:canvas/${encodeURIComponent(canvasIdFromTarget(target) ?? '')}`
        : `flatsical:note/${encodeURIComponent(target)}`
      return {
        type: 'link',
        url,
        children: [{ type: 'text', value: token.alias ?? target }],
      }
    }
    if (token.type === 'tag') {
      return {
        type: 'link',
        url: `flatsical:tag/${encodeURIComponent(token.value)}`,
        children: [{ type: 'text', value: `#${token.value}` }],
      }
    }
    return { type: 'text', value: token.value }
  })
}

/** remark 插件：把 [[双链]]、![[canvas:id]]、#标签 转成可拦截的链接节点。 */
export function remarkFlatsicalWiki() {
  return (tree: MdastNode): void => {
    transformChildren(tree)
  }
}

function transformChildren(node: MdastNode): void {
  if (!node.children) return
  const next: MdastNode[] = []
  for (const child of node.children) {
    if (child.type === 'text' && child.value) {
      next.push(...tokensToMdast(child.value))
      continue
    }
    if (child.type !== 'inlineCode' && child.type !== 'code') {
      transformChildren(child)
    }
    next.push(child)
  }
  node.children = next
}
