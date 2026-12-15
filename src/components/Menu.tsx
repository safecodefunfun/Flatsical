import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Icon, type IconName } from './Icon'

export interface MenuItemSpec {
  label: string
  icon?: IconName
  hint?: string
  danger?: boolean
  disabled?: boolean
  /** 在该项之前插入分隔线 */
  separated?: boolean
  onSelect: () => void
}

export function Menu({
  items,
  label,
  onClose,
  header,
  extra,
  align = 'end',
  className = '',
  style,
  anchorRef,
}: {
  items: MenuItemSpec[]
  label: string
  onClose: () => void
  header?: ReactNode
  extra?: ReactNode
  align?: 'start' | 'end'
  className?: string
  style?: CSSProperties
  /** 传入触发按钮 ref：菜单改用 fixed 定位，避免被滚动容器裁剪。 */
  anchorRef?: RefObject<HTMLElement | null>
}) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    if (!anchorRef) return
    const anchor = anchorRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const width = menuRef.current?.offsetWidth ?? 208
    const height = menuRef.current?.offsetHeight ?? 140
    let left = rect.right - width
    let top = rect.bottom + 6
    if (left < 8) left = 8
    if (left + width > window.innerWidth - 8) left = window.innerWidth - width - 8
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6)
    setCoords({ left, top })
  }, [anchorRef])

  useEffect(() => {
    const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')
    first?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const moveFocus = (direction: 1 | -1) => {
    const nodes = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [],
    )
    if (nodes.length === 0) return
    const current = nodes.indexOf(document.activeElement as HTMLElement)
    const next = nodes[(current + direction + nodes.length) % nodes.length]
    next?.focus()
  }

  return (
    <>
      <div className="menu-backdrop" onClick={onClose} />
      <div
        ref={menuRef}
        className={`menu${align === 'end' ? ' menu-end' : ''}${anchorRef ? ' menu-fixed' : ''}${
          className ? ` ${className}` : ''
        }`}
        role="menu"
        aria-label={label}
        style={
          anchorRef
            ? { left: coords?.left, top: coords?.top, visibility: coords ? 'visible' : 'hidden' }
            : style
        }
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            moveFocus(1)
          } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            moveFocus(-1)
          }
        }}
      >
        {header && <div className="menu-extra">{header}</div>}
        {items.map((item, index) => (
          <div key={`${item.label}-${index}`}>
            {item.separated && <div className="menu-sep" />}
            <button
              type="button"
              role="menuitem"
              className={`menu-item${item.danger ? ' is-danger' : ''}`}
              disabled={item.disabled}
              onClick={() => {
                onClose()
                item.onSelect()
              }}
            >
              {item.icon && <Icon name={item.icon} />}
              <span className="menu-item-label">{item.label}</span>
              {item.hint && <span className="menu-hint">{item.hint}</span>}
            </button>
          </div>
        ))}
        {extra && (
          <>
            <div className="menu-sep" />
            <div className="menu-extra">{extra}</div>
          </>
        )}
      </div>
    </>
  )
}
