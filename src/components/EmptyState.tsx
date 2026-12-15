import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

/** 四个视图共用的空状态：图标 + 标题 + 说明 + 主/次操作 + 快捷键提示。 */
export function EmptyState({
  icon,
  title,
  description,
  primary,
  secondary,
  tertiary,
  hint,
  children,
}: {
  icon: IconName
  title: string
  description: ReactNode
  primary?: ReactNode
  secondary?: ReactNode
  tertiary?: ReactNode
  hint?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="empty-state">
      <div className="empty-inner">
        <div className="empty-icon" aria-hidden="true">
          <Icon name={icon} size={22} />
        </div>
        <h2>{title}</h2>
        <p>{description}</p>
        {(primary || secondary || tertiary) && (
          <div className="empty-actions">
            {primary}
            {secondary}
            {tertiary}
          </div>
        )}
        {hint && <span className="empty-hintline">{hint}</span>}
        {children}
      </div>
    </div>
  )
}
