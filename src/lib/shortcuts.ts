export const GLOBAL_SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: '命令面板 / 搜索', keys: ['⌘', 'K'] },
  { label: '切换视图', keys: ['Alt', '1–4'] },
  { label: '收起 / 展开侧栏', keys: ['⌘', '\\'] },
  { label: '收起 / 展开面板', keys: ['⌘', '⇧', '\\'] },
  { label: '立即保存', keys: ['⌘', 'S'] },
  { label: '快捷键帮助', keys: ['?'] },
  { label: '关闭浮层 / 取消选择', keys: ['Esc'] },
]

export const CANVAS_SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: '平移画布', keys: ['空格', '拖拽'] },
  { label: '缩放', keys: ['⌘', '滚轮'] },
  { label: '新建便签', keys: ['双击'] },
  { label: '连线', keys: ['拖锚点'] },
  { label: '全选 / 复制', keys: ['⌘A', '⌘D'] },
  { label: '撤销 / 重做', keys: ['⌘Z', '⌘⇧Z'] },
]

export const MINDMAP_SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: '新增子节点', keys: ['Tab'] },
  { label: '新增同级节点', keys: ['Enter'] },
  { label: '编辑文本', keys: ['F2'] },
  { label: '删除节点', keys: ['Delete'] },
  { label: '取消选择', keys: ['Esc'] },
]

export const GRAPH_SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: '打开笔记', keys: ['Enter'] },
  { label: '移动节点', keys: ['方向键'] },
  { label: '缩放图谱', keys: ['滚轮'] },
  { label: '删除笔记', keys: ['Delete'] },
]
