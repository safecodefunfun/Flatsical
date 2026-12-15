import { useState, type ReactNode } from 'react'
import { Icon } from './Icon'

/** 检查器分组：标题行可点击折叠，状态用 aria-expanded 暴露。 */
export function InspectorSection({
  title,
  badge,
  defaultOpen = true,
  children,
}: {
  title: string
  badge?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="inspector-section">
      <button
        type="button"
        className="section-head"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size={12} />
        <span>{title}</span>
        {badge !== undefined && <span className="section-badge">{badge}</span>}
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  )
}
