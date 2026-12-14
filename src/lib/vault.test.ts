import { describe, expect, it } from 'vitest'
import {
  folderPath,
  importVaultFiles,
  markdownFilesToVault,
  noteToMarkdown,
  parseMarkdownNote,
  sanitizeFileName,
} from './vault'
import { createSeedData } from './seed'
import type { Folder } from '../types'

const folders: Folder[] = [
  { id: 'f1', name: '项目', parentId: null },
  { id: 'f2', name: '设计', parentId: 'f1' },
]

describe('Markdown 导入导出', () => {
  it('清理文件名非法字符', () => {
    expect(sanitizeFileName('a/b:c*d?"e"<f>|g')).toBe('a-b-c-d-e-f-g')
    expect(sanitizeFileName('   ', '笔记')).toBe('笔记')
  })

  it('解析嵌套文件夹路径', () => {
    expect(folderPath(folders, 'f2')).toEqual(['项目', '设计'])
    expect(folderPath(folders, null)).toEqual([])
  })

  it('导出笔记时写入 frontmatter 与标签', () => {
    const markdown = noteToMarkdown(
      {
        id: 'n1',
        title: '设计稿',
        content: '# 设计稿\n\n内容 #设计',
        folderId: 'f2',
        createdAt: 0,
        updatedAt: 0,
      },
      folders,
    )
    expect(markdown).toContain('title: 设计稿')
    expect(markdown).toContain('folder: 项目/设计')
    expect(markdown).toContain('tags: 设计')
    expect(markdown).toContain('# 设计稿')
  })

  it('解析 frontmatter 并从目录恢复笔记', () => {
    const parsed = parseMarkdownNote(
      'note.md',
      '---\ntitle: 自定义标题\ntags: 标签A, 标签B\n---\n\n正文内容',
      '项目/设计/note.md',
    )
    expect(parsed.title).toBe('自定义标题')
    expect(parsed.folderPath).toBe('项目/设计')
    expect(parsed.content).toContain('#标签A')
    expect(parsed.content).toContain('#标签B')
  })

  it('多个 Markdown 文件转换为知识库并生成目录', () => {
    const vault = markdownFilesToVault([
      { name: 'A.md', content: '# A 正文', path: '项目/A.md' },
      { name: 'B.md', content: 'B 正文', path: '项目/设计/B.md' },
      { name: 'C.md', content: 'C 正文', path: 'C.md' },
    ])
    expect(vault.notes).toHaveLength(3)
    expect(vault.folders.map((folder) => folder.name).sort()).toEqual(['设计', '项目'])
    const design = vault.folders.find((folder) => folder.name === '设计')!
    const project = vault.folders.find((folder) => folder.name === '项目')!
    expect(design.parentId).toBe(project.id)
    const noteB = vault.notes.find((note) => note.title === 'B')!
    expect(noteB.folderId).toBe(design.id)
    const noteC = vault.notes.find((note) => note.title === 'C')!
    expect(noteC.folderId).toBeNull()
  })

  it('支持通过 JSON 快照完整导入', async () => {
    const seed = createSeedData()
    const file = new File([JSON.stringify(seed)], 'vault.json', { type: 'application/json' })
    const outcome = await importVaultFiles([file])
    expect(outcome.mode).toBe('replace')
    expect(outcome.data.notes).toHaveLength(seed.notes.length)
    expect(outcome.message).toContain('已恢复知识库')
  })

  it('拒绝无效 JSON 快照', async () => {
    const file = new File(['{"hello":"world"}'], 'bad.json', { type: 'application/json' })
    await expect(importVaultFiles([file])).rejects.toThrow()
  })

  it('支持多个 Markdown 文件合并导入', async () => {
    const files = [
      new File(['# 一\n\n内容'], 'One.md', { type: 'text/markdown' }),
      new File(['# 二\n\n内容'], 'Two.md', { type: 'text/markdown' }),
    ]
    const outcome = await importVaultFiles(files)
    expect(outcome.mode).toBe('merge')
    expect(outcome.data.notes).toHaveLength(2)
  })
})
