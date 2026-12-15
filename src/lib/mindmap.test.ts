import { describe, expect, it } from 'vitest'
import { createMindMapTemplate, layoutMindMap, mindMapToMarkdown } from './mindmap'

function setup() {
  const map = createMindMapTemplate(1000, '测试导图')
  const root = map.nodes.find((node) => node.id === map.rootId)!
  const childrenOfRoot = map.nodes.filter((node) => node.parentId === root.id)
  return { map, root, childrenOfRoot }
}

describe('思维导图模板与布局', () => {
  it('模板包含中心主题和 4 个一级分支', () => {
    const { map, root, childrenOfRoot } = setup()
    expect(root.text).toBe('中心主题')
    expect(childrenOfRoot).toHaveLength(4)
    expect(map.nodes).toHaveLength(8)
    for (const node of map.nodes) {
      if (node.id === root.id) continue
      expect(map.nodes.some((parent) => parent.id === node.parentId)).toBe(true)
    }
  })

  it('按层级自动布局，左右分支分别展开', () => {
    const { map, childrenOfRoot } = setup()
    const layout = layoutMindMap(map)
    const rootNode = layout.nodes.find((node) => node.id === map.rootId)!
    expect(rootNode.x + rootNode.width / 2).toBeCloseTo(0)
    expect(rootNode.y + rootNode.height / 2).toBeCloseTo(0)
    expect(layout.edges).toHaveLength(map.nodes.length - 1)

    const firstBranch = layout.nodes.find((node) => node.id === childrenOfRoot[0].id)!
    const deepNode = layout.nodes.find((node) => node.parentId === childrenOfRoot[1].id)!
    expect(firstBranch.depth).toBe(1)
    expect(deepNode.depth).toBe(2)
    expect(deepNode.x).toBeGreaterThan(firstBranch.x)

    const leftBranches = layout.nodes.filter((node) => node.side === 'left')
    expect(leftBranches.length).toBeGreaterThan(0)
    expect(leftBranches.every((node) => node.x + node.width < 0)).toBe(true)
  })

  it('折叠分支后隐藏其所有子主题', () => {
    const { map, childrenOfRoot } = setup()
    const target = childrenOfRoot[1]
    const collapsedMap = {
      ...map,
      nodes: map.nodes.map((node) =>
        node.id === target.id ? { ...node, collapsed: true } : node,
      ),
    }
    const layout = layoutMindMap(collapsedMap)
    expect(layout.hiddenCount).toBe(2)
    expect(layout.nodes).toHaveLength(map.nodes.length - 2)
    expect(layout.nodes.some((node) => node.parentId === target.id)).toBe(false)
  })

  it('导出为嵌套 Markdown 列表，折叠分支也完整导出', () => {
    const { map } = setup()
    const collapsedMap = {
      ...map,
      nodes: map.nodes.map((node) =>
        node.text === '关键想法' ? { ...node, collapsed: true } : node,
      ),
    }
    const markdown = mindMapToMarkdown(collapsedMap)
    expect(markdown).toContain('# 测试导图')
    expect(markdown).toContain('- 中心主题')
    expect(markdown).toContain('  - 关键想法')
    expect(markdown).toContain('    - 值得探索的方向')
    expect(markdown).toContain('  - 背景与目标')
  })

  it('布局方向：仅右侧 / 仅左侧', () => {
    const { map } = setup()
    const rightOnly = layoutMindMap(map, { direction: 'right' })
    const rightBranches = rightOnly.nodes.filter((node) => node.depth === 1)
    expect(rightBranches).toHaveLength(4)
    expect(rightBranches.every((node) => node.side === 'right')).toBe(true)

    const leftOnly = layoutMindMap(map, { direction: 'left' })
    const leftBranches = leftOnly.nodes.filter((node) => node.depth === 1)
    expect(leftBranches).toHaveLength(4)
    expect(leftBranches.every((node) => node.side === 'left')).toBe(true)
  })

  it('长主题节点高度随文本增长（最多 3 行）', () => {
    const { map, childrenOfRoot } = setup()
    const longMap = {
      ...map,
      nodes: map.nodes.map((node) =>
        node.id === childrenOfRoot[0].id
          ? { ...node, text: '这是一个特别特别长的主题文本用来验证节点高度会自动增长' }
          : node,
      ),
    }
    const shortLayout = layoutMindMap(map)
    const longLayout = layoutMindMap(longMap)
    const shortNode = shortLayout.nodes.find((node) => node.id === childrenOfRoot[0].id)!
    const longNode = longLayout.nodes.find((node) => node.id === childrenOfRoot[0].id)!
    expect(longNode.height).toBeGreaterThan(shortNode.height)
    expect(longNode.height).toBeLessThanOrEqual(3 * 19 + 16)
  })
})
