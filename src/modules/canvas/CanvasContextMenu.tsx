import { Menu, type MenuItemSpec } from '../../components/Menu'

export type CanvasMenuTarget =
  | { kind: 'canvas'; x: number; y: number }
  | { kind: 'node'; x: number; y: number; nodeId: string }
  | { kind: 'edge'; x: number; y: number; edgeId: string }

export function CanvasContextMenu({
  target,
  items,
  onClose,
}: {
  target: CanvasMenuTarget
  items: MenuItemSpec[]
  onClose: () => void
}) {
  const label = target.kind === 'node' ? '节点菜单' : target.kind === 'edge' ? '连线菜单' : '画布菜单'
  const x = Math.min(target.x, window.innerWidth - 216)
  const y = Math.min(target.y, window.innerHeight - 40 - items.length * 30)
  return (
    <Menu
      label={label}
      items={items}
      onClose={onClose}
      className="menu-fixed"
      style={{ left: x, top: y }}
    />
  )
}
