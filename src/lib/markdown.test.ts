import { describe, expect, it } from 'vitest'
import {
  backlinkSnippet,
  buildBacklinkMap,
  collectVaultTags,
  countWords,
  extractNoteTargets,
  extractTags,
  extractWikiLinks,
  getBacklinks,
  resolveNote,
  searchNotes,
  stripCodeBlocks,
  tokenizeInline,
} from './markdown'
import type { Note } from '../types'

function note(overrides: Partial<Note> & { id: string; title: string; content: string }): Note {
  return {
    folderId: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
}

const notes: Note[] = [
  note({
    id: 'a',
    title: 'Alpha',
    content: '# Alpha\n\n链接到 [[Beta]] 和 [[Gamma|伽马别名]]。\n\n#入门',
  }),
  note({
    id: 'b',
    title: 'Beta',
    content: 'Beta 引用 [[alpha]]，并嵌入 ![[canvas:canvas-1]]。\n\n#入门 #画布',
  }),
  note({ id: 'c', title: 'Gamma', content: '没有出链，只有 #孤立 标签。' }),
]

describe('markdown 双链解析', () => {
  it('解析普通双链、别名与嵌入', () => {
    const links = extractWikiLinks('[[Beta]] [[Gamma|别名]] ![[canvas:c1]] [[Note#标题|显示]]')
    expect(links).toHaveLength(4)
    expect(links[0]).toMatchObject({ target: 'Beta', alias: 'Beta', embed: false })
    expect(links[1]).toMatchObject({ target: 'Gamma', alias: '别名', embed: false })
    expect(links[2]).toMatchObject({ target: 'canvas:c1', embed: true })
    expect(links[3]).toMatchObject({ target: 'Note', alias: '显示' })
  })

  it('忽略代码块与行内代码中的双链', () => {
    const content = '```\n[[NotALink]]\n```\n行内 `[[AlsoNot]]` 但 [[Real]] 有效。'
    expect(stripCodeBlocks(content)).not.toContain('[[NotALink]]')
    expect(extractNoteTargets(content)).toEqual(['Real'])
  })

  it('区分笔记目标与画布嵌入', () => {
    expect(extractNoteTargets('[[A]] ![[canvas:abc]] [[B]]')).toEqual(['A', 'B'])
  })

  it('标题匹配忽略大小写，也支持 id', () => {
    expect(resolveNote(notes, 'alpha')?.id).toBe('a')
    expect(resolveNote(notes, 'b')?.id).toBe('b')
    expect(resolveNote(notes, '不存在')).toBeUndefined()
  })

  it('构建反向链接并去重', () => {
    const map = buildBacklinkMap(notes)
    expect(map.get('b')).toEqual(['a'])
    expect(map.get('a')).toEqual(['b'])
    expect(getBacklinks(notes, 'b').map((item) => item.title)).toEqual(['Alpha'])
  })
})

describe('标签与搜索', () => {
  it('提取并去重标签', () => {
    expect(extractTags('中文 #入门 与 #画布，重复 #入门')).toEqual(['入门', '画布'])
    expect(extractTags('颜色 #fff 不是标签？仍然会被识别')).toContain('fff')
    expect(collectVaultTags(notes)).toEqual([
      { tag: '入门', count: 2 },
      { tag: '孤立', count: 1 },
      { tag: '画布', count: 1 },
    ])
  })

  it('全文搜索优先命中标题并返回摘要', () => {
    const results = searchNotes(notes, 'beta')
    expect(results[0].note.id).toBe('b')
    expect(results[0].snippet.length).toBeGreaterThan(0)
    expect(searchNotes(notes, '画布')[0].note.id).toBe('b')
    expect(searchNotes(notes, '')).toEqual([])
  })

  it('中英文混合字数统计', () => {
    expect(countWords('你好 world 123')).toBe(2 + 2)
  })

  it('反链片段优先截取 [[目标]] 附近上下文', () => {
    const content = `${'前置内容'.repeat(30)}引用 [[Beta]] 结束`
    const snippet = backlinkSnippet(content, 'Beta', 40)
    expect(snippet).toContain('[[Beta]]')
    expect(snippet.startsWith('…')).toBe(true)
    expect(backlinkSnippet('没有链接的正文', 'Beta', 20)).toBe('没有链接的正文')
  })
})

describe('行内 token 化', () => {
  it('保持文本、双链与标签顺序', () => {
    const tokens = tokenizeInline('前 [[Beta|B]] 后 #标签')
    expect(tokens.map((token) => token.type)).toEqual(['text', 'wiki', 'text', 'tag'])
    expect(tokens[1]).toMatchObject({ target: 'Beta', alias: 'B' })
    expect(tokens[3].value).toBe('标签')
  })
})
