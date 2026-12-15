import { useMemo, useRef, useState, type RefObject } from 'react'
import { useStore } from '../../store/useStore'
import { nodesBounds } from '../../lib/geometry'
import { NODE_COLORS, NODE_SHAPES } from '../../types'
import type { CanvasDoc, NodeShape } from '../../types'
import { Icon, type IconName } from '../../components/Icon'
import { Menu, type MenuItemSpec } from '../../components/Menu'

interface Transform {
  x: number
  y: number
  scale: number
}

const SHAPE_ICONS: Record<NodeShape, IconName> = {
  rect: 'square',
  rounded: 'rounded',
  ellipse: 'circle',
  sticky: 'sticky',
  text: 'text',
}

/**
 * 选中节点的浮动工具条：颜色 / 形状 / 关联笔记 / 复制 / 删除。
 * 以屏幕像素定位，不随画布缩放变形。
 */
export function SelectionToolbar({
  canvas,
  transform,
  viewportRef,
  editing,
}: {
  canvas: CanvasDoc
  transform: Transform
  viewportRef: RefObject<HTMLDivElement | null>
  editing: boolean
}) {
  const selectedNodeIds = useStore((state) => state.selectedNodeIds)
  const notes = useStore((state) => state.data.notes)
  const updateNode = useStore((state) => state.updateNode)
  const pushHistory = useStore((state) => state.pushHistory)
  const setNodeNote = useStore((state) => state.setNodeNote)
  const createNoteForNode = useStore((state) => state.createNoteForNode)
  const duplicateSelected = useStore((state) => state.duplicateSelected)
  const deleteSelected = useStore((state) => state.deleteSelected)
  const [shapeOpen, setShapeOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const shapeAnchor = useRef<HTMLButtonElement | null>(null)
  const noteAnchor = useRef<HTMLButtonElement | null>(null)

  const nodes = useMemo(
    () => canvas.nodes.filter((node) => selectedNodeIds.includes(node.id)),
    [canvas.nodes, selectedNodeIds],
  )

  if (editing || nodes.length === 0) return null

  const bounds = nodesBounds(nodes)
  if (!bounds) return null
  const rect = viewportRef.current?.getBoundingClientRect()
  const stageRect = viewportRef.current?.parentElement?.getBoundingClientRect()
  if (!rect || !stageRect) return null

  const scale = transform.scale
  const left = transform.x + bounds.minX * scale
  const right = transform.x + bounds.maxX * scale
  const top = transform.y + bounds.minY * scale
  const bottom = transform.y + bounds.maxY * scale
  const centerX = (left + right) / 2
  const toolbarWidth = nodes.length > 1 ? 250 : 320
  const half = toolbarWidth / 2
  const clampedX = Math.min(Math.max(centerX, half + 8), rect.width - half - 8)
  const showBelow = top < 56
  const topPx = showBelow ? bottom + 10 : top - 46

  const first = nodes[0]
  const hasMixedColors = nodes.some((node) => node.color !== first.color)
  const hasMixedShape = nodes.some((node) => node.shape !== first.shape)

  const applyColor = (color: (typeof NODE_COLORS)[number]) => {
    pushHistory(canvas.id)
    for (const node of nodes) updateNode(node.id, { color }, false, canvas.id)
  }

  const applyShape = (shape: NodeShape) => {
    pushHistory(canvas.id)
    for (const node of nodes) updateNode(node.id, { shape }, false, canvas.id)
  }

  const shapeItems: MenuItemSpec[] = NODE_SHAPES.map((item) => ({
    label: item.label,
    icon: SHAPE_ICONS[item.shape],
    onSelect: () => applyShape(item.shape),
  }))

  const noteItems: MenuItemSpec[] = notes.slice(0, 30).map((note) => ({
    label: note.title,
    icon: 'file',
    onSelect: () => setNodeNote(first.id, note.id),
  }))
  noteItems.push({
    label: first.noteId ? '取消关联笔记' : '以此创建笔记',
    icon: first.noteId ? 'x' : 'plus',
    separated: true,
    onSelect: () => {
      if (first.noteId) setNodeNote(first.id, null)
      else createNoteForNode(first.id)
    },
  })

  return (
    <div
      className={`selection-toolbar${showBelow ? ' is-below' : ''}`}
      role="toolbar"
      aria-label="选中节点工具"
      style={{ left: clampedX, top: topPx, width: toolbarWidth }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="selection-colors" role="group" aria-label="节点颜色">
        {NODE_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            className={`swatch color-${color}${
              !hasMixedColors && first.color === color ? ' is-active' : ''
            }`}
            aria-label={`颜色 ${color}`}
            aria-pressed={!hasMixedColors && first.color === color}
            title={color}
            onClick={() => applyColor(color)}
          />
        ))}
      </div>
      <span className="tool-sep" />
      <div className="menu-anchor">
        <button
          type="button"
          className="tool"
          aria-label="更改形状"
          aria-haspopup="menu"
          aria-expanded={shapeOpen}
          title="更改形状"
          onClick={(event) => {
            shapeAnchor.current = event.currentTarget
            setShapeOpen((value) => !value)
          }}
        >
          <Icon name={hasMixedShape ? 'rounded' : SHAPE_ICONS[first.shape]} size={16} />
        </button>
        {shapeOpen && (
          <Menu
            label="更改形状"
            items={shapeItems}
            onClose={() => setShapeOpen(false)}
            anchorRef={shapeAnchor}
          />
        )}
      </div>
      {nodes.length === 1 && (
        <div className="menu-anchor">
          <button
            type="button"
            className={`tool${first.noteId ? ' is-active' : ''}`}
            aria-label="关联笔记"
            aria-haspopup="menu"
            aria-expanded={noteOpen}
            title={first.noteId ? '更换关联笔记' : '关联笔记'}
            onClick={(event) => {
              noteAnchor.current = event.currentTarget
              setNoteOpen((value) => !value)
            }}
          >
            <Icon name="link" size={16} />
          </button>
          {noteOpen && (
            <Menu
              label="关联笔记"
              items={noteItems}
              onClose={() => setNoteOpen(false)}
              anchorRef={noteAnchor}
            />
          )}
        </div>
      )}
      <span className="tool-sep" />
      <button
        type="button"
        className="tool"
        aria-label="复制选中节点"
        title="复制 (⌘D)"
        onClick={() => duplicateSelected()}
      >
        <Icon name="copy" size={16} />
      </button>
      <button
        type="button"
        className="tool is-danger"
        aria-label="删除选中节点"
        title="删除 (Delete)"
        onClick={() => deleteSelected()}
      >
        <Icon name="trash" size={16} />
      </button>
    </div>
  )
}
