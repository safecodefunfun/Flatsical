import { describe, expect, it } from 'vitest'
import { findTitleConflicts, planVaultMerge } from './merge'
import type { Note, VaultData } from '../types'

function makeNote(id: string, title: string, content = ''): Note {
  return { id, title, content, folderId: null, createdAt: 1, updatedAt: 1 }
}

function makeVault(notes: Note[]): VaultData {
  return { version: 1, notes, folders: [], canvases: [], mindmaps: [] }
}

describe('导入合并策略', () => {
  const current = makeVault([makeNote('a1', '项目计划', '旧内容')])
  const incoming = makeVault([makeNote('b1', '项目计划', '新内容'), makeNote('b2', '会议记录')])

  it('保留两者：同名笔记作为新笔记加入', () => {
    const plan = planVaultMerge(current, incoming, 'duplicate')
    expect(plan.addedNotes).toBe(2)
    expect(plan.updatedNotes).toBe(0)
    expect(plan.data.notes).toHaveLength(3)
    expect(plan.data.notes.map((note) => note.id)).toContain('b1')
  })

  it('跳过同名：保留现有笔记内容', () => {
    const plan = planVaultMerge(current, incoming, 'skip')
    expect(plan.addedNotes).toBe(1)
    expect(plan.skippedNotes).toBe(1)
    expect(plan.data.notes).toHaveLength(2)
    expect(plan.data.notes.find((note) => note.id === 'a1')?.content).toBe('旧内容')
  })

  it('覆盖同名：保留 id 并替换正文', () => {
    const plan = planVaultMerge(current, incoming, 'overwrite')
    expect(plan.updatedNotes).toBe(1)
    expect(plan.addedNotes).toBe(1)
    expect(plan.data.notes).toHaveLength(2)
    const updated = plan.data.notes.find((note) => note.id === 'a1')
    expect(updated?.content).toBe('新内容')
  })

  it('合并文件夹、画布与导图且不重复', () => {
    const withAssets: VaultData = {
      ...makeVault([]),
      folders: [{ id: 'f1', name: '项目', parentId: null }],
      canvases: [{ id: 'c1', title: '画布', nodes: [], edges: [], createdAt: 1, updatedAt: 1 }],
      mindmaps: [{ id: 'm1', title: '导图', rootId: 'r1', nodes: [], createdAt: 1, updatedAt: 1 }],
    }
    const plan = planVaultMerge(withAssets, withAssets, 'duplicate')
    expect(plan.data.folders).toHaveLength(1)
    expect(plan.data.canvases).toHaveLength(1)
    expect(plan.data.mindmaps).toHaveLength(1)
  })

  it('冲突检测忽略大小写与首尾空格', () => {
    const conflicts = findTitleConflicts(
      makeVault([makeNote('a1', 'Project Plan')]),
      makeVault([makeNote('b1', '  project plan  ')]),
    )
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]).toMatchObject({ currentId: 'a1', incomingId: 'b1' })
  })

  it('同名同路径的导入文件夹复用现有文件夹', () => {
    const current: VaultData = {
      ...makeVault([makeNote('a1', '甲')]),
      folders: [
        { id: 'f1', name: '项目', parentId: null },
        { id: 'f2', name: '设计', parentId: 'f1' },
      ],
    }
    const incomingNote: Note = { ...makeNote('b1', '新笔记'), folderId: 'imp2' }
    const incoming: VaultData = {
      ...makeVault([incomingNote]),
      folders: [
        { id: 'imp1', name: '项目', parentId: null },
        { id: 'imp2', name: '设计', parentId: 'imp1' },
      ],
    }
    const plan = planVaultMerge(current, incoming, 'duplicate')
    expect(plan.data.folders).toHaveLength(2)
    expect(plan.data.folders.map((folder) => folder.id).sort()).toEqual(['f1', 'f2'])
    expect(plan.data.notes.find((note) => note.id === 'b1')?.folderId).toBe('f2')
  })

  it('新路径文件夹按父级映射后加入一次', () => {
    const current: VaultData = {
      ...makeVault([]),
      folders: [{ id: 'f1', name: '项目', parentId: null }],
    }
    const incomingNote: Note = { ...makeNote('b1', '新笔记'), folderId: 'imp2' }
    const incoming: VaultData = {
      ...makeVault([incomingNote]),
      folders: [
        { id: 'imp2', name: '复盘', parentId: 'imp1' },
        { id: 'imp1', name: '项目', parentId: null },
      ],
    }
    const plan = planVaultMerge(current, incoming, 'duplicate')
    expect(plan.data.folders).toHaveLength(2)
    const added = plan.data.folders.find((folder) => folder.id === 'imp2')
    expect(added?.parentId).toBe('f1')
    expect(plan.data.notes.find((note) => note.id === 'b1')?.folderId).toBe('imp2')
  })
})
