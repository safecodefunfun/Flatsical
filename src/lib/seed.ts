import type { VaultData } from '../types'

const HOUR = 60 * 60 * 1000

export function createSeedData(now = Date.now()): VaultData {
  const folderId = 'folder-start'
  const noteWelcome = 'note-welcome'
  const noteCanvas = 'note-canvas-guide'
  const noteKnowledge = 'note-knowledge-guide'
  const canvasId = 'canvas-welcome'

  return {
    version: 1,
    folders: [{ id: folderId, name: '开始', parentId: null }],
    notes: [
      {
        id: noteWelcome,
        title: '欢迎使用 Flatsical',
        folderId,
        createdAt: now - 3 * HOUR,
        updatedAt: now - HOUR,
        content: [
          'Flatsical 把 **无限画布** 和 **本地知识库** 放在同一个工作区里：画布节点可以关联笔记，笔记里也可以直接内嵌画布。',
          '',
          '## 从这里开始',
          '',
          '- 打开 [[无限画布指南]] 了解节点、连线与快捷键。',
          '- 打开 [[知识库指南]] 了解双链、标签、搜索与图谱。',
          '- 在「画布」视图里试试拖动节点、从节点边缘的锚点拉出连线。',
          '',
          '![[canvas:canvas-welcome]]',
          '',
          '> 数据全部保存在浏览器本地（localStorage），也可以在右上角随时导出为 Markdown / JSON。',
          '',
          '#入门 #画布',
        ].join('\n'),
      },
      {
        id: noteCanvas,
        title: '无限画布指南',
        folderId,
        createdAt: now - 2 * HOUR,
        updatedAt: now - 2 * HOUR,
        content: [
          '这一页整理了画布的操作方式与快捷键。',
          '',
          '## 基本操作',
          '',
          '1. 滚轮缩放，拖动画布空白处平移（也可按住空格拖动）。',
          '2. 双击画布空白处快速创建便签；双击节点编辑文字。',
          '3. 选中节点后拖动四角手柄缩放；从节点边缘的圆点拖到另一个节点即可连线。',
          '4. 快捷键：`Ctrl/Cmd + Z` 撤销，`Ctrl/Cmd + Shift + Z` 重做，`Ctrl/Cmd + D` 复制，`Delete` 删除。',
          '',
          '## 与笔记协作',
          '',
          '在右侧检查器里可以给节点关联一篇笔记，节点上会出现笔记徽标；点击徽标直接跳转到笔记。',
          '',
          '回到 [[欢迎使用 Flatsical]]，或继续阅读 [[知识库指南]]。',
          '',
          '#画布 #快捷键',
        ].join('\n'),
      },
      {
        id: noteKnowledge,
        title: '知识库指南',
        folderId,
        createdAt: now - 90 * 60 * 1000,
        updatedAt: now - 90 * 60 * 1000,
        content: [
          '这一页介绍知识库的核心概念。',
          '',
          '## 双链与反向链接',
          '',
          '在笔记里输入 `[[另一篇笔记]]` 即可建立双链，输入 `[[另一篇笔记|显示名]]` 可以使用别名。右侧的「反向链接」会列出所有引用当前笔记的页面。',
          '',
          '## 标签与搜索',
          '',
          '在正文里写 `#标签` 就会自动归入左侧标签筛选；顶部搜索框支持标题与正文全文搜索。',
          '',
          '## 图谱',
          '',
          '点击顶部「图谱」查看笔记之间的关系网络，双击节点跳转到笔记。',
          '',
          '相关：[[欢迎使用 Flatsical]] · [[无限画布指南]]',
          '',
          '#知识库 #入门',
        ].join('\n'),
      },
    ],
    canvases: [
      {
        id: canvasId,
        title: 'Flatsical 总览',
        createdAt: now - 3 * HOUR,
        updatedAt: now - HOUR,
        nodes: [
          {
            id: 'node-hero',
            shape: 'sticky',
            x: 80,
            y: 170,
            width: 260,
            height: 170,
            text: 'Flatsical\n画布 × 知识库',
            color: 'yellow',
            noteId: noteWelcome,
          },
          {
            id: 'node-canvas',
            shape: 'rounded',
            x: 440,
            y: 90,
            width: 230,
            height: 110,
            text: '无限画布\n节点 · 连线 · 缩放',
            color: 'blue',
            noteId: noteCanvas,
          },
          {
            id: 'node-knowledge',
            shape: 'rounded',
            x: 440,
            y: 280,
            width: 230,
            height: 110,
            text: '本地知识库\n笔记 · 双链 · 图谱',
            color: 'green',
            noteId: noteKnowledge,
          },
          {
            id: 'node-tip',
            shape: 'text',
            x: 120,
            y: 400,
            width: 340,
            height: 60,
            text: '双击画布空白处新建便签；拖动节点边缘的圆点连线。',
            color: 'gray',
            noteId: null,
          },
        ],
        edges: [
          {
            id: 'edge-hero-canvas',
            from: { nodeId: 'node-hero', anchor: 'top' },
            to: { nodeId: 'node-canvas', anchor: 'left' },
            label: '',
          },
          {
            id: 'edge-hero-knowledge',
            from: { nodeId: 'node-hero', anchor: 'bottom' },
            to: { nodeId: 'node-knowledge', anchor: 'left' },
            label: '',
          },
        ],
      },
    ],
  }
}
