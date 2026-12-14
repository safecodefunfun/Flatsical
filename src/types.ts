export type NodeShape = 'rect' | 'rounded' | 'ellipse' | 'sticky' | 'text'

export type AnchorSide = 'top' | 'right' | 'bottom' | 'left'

export type NodeColor =
  | 'default'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'red'
  | 'purple'
  | 'gray'

export interface CanvasNode {
  id: string
  shape: NodeShape
  x: number
  y: number
  width: number
  height: number
  text: string
  color: NodeColor
  noteId: string | null
}

export interface EdgeEnd {
  nodeId: string
  anchor: AnchorSide
}

export interface CanvasEdge {
  id: string
  from: EdgeEnd
  to: EdgeEnd
  label: string
}

export interface CanvasDoc {
  id: string
  title: string
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  createdAt: number
  updatedAt: number
}

export interface MindMapNode {
  id: string
  parentId: string | null
  text: string
  collapsed: boolean
}

export interface MindMapDoc {
  id: string
  title: string
  rootId: string
  nodes: MindMapNode[]
  createdAt: number
  updatedAt: number
}

export interface Note {
  id: string
  title: string
  content: string
  folderId: string | null
  createdAt: number
  updatedAt: number
}

export interface Folder {
  id: string
  name: string
  parentId: string | null
}

export interface VaultData {
  version: 1
  notes: Note[]
  folders: Folder[]
  canvases: CanvasDoc[]
  mindmaps: MindMapDoc[]
}

export type ViewMode = 'notes' | 'canvas' | 'mindmap' | 'graph'

export const NODE_SHAPES: { shape: NodeShape; label: string }[] = [
  { shape: 'rect', label: '矩形' },
  { shape: 'rounded', label: '圆角矩形' },
  { shape: 'ellipse', label: '椭圆' },
  { shape: 'sticky', label: '便签' },
  { shape: 'text', label: '文本' },
]

export const NODE_COLORS: NodeColor[] = [
  'default',
  'blue',
  'green',
  'yellow',
  'red',
  'purple',
  'gray',
]

export const SHAPE_DEFAULT_SIZE: Record<NodeShape, { width: number; height: number }> = {
  rect: { width: 200, height: 110 },
  rounded: { width: 200, height: 110 },
  ellipse: { width: 200, height: 120 },
  sticky: { width: 200, height: 160 },
  text: { width: 220, height: 56 },
}
