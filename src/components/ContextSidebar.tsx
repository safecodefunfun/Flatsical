import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { SaveStatus } from './SaveStatus'

/** 侧栏统一外壳：标题 + 计数 + 新建/更多、搜索、列表、底部保存状态。 */
export function ContextSidebar({
  title,
  count,
  actions,
  search,
  footer,
  children,
}: {
  title: string
  count?: number
  actions?: ReactNode
  search?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <aside className="sidebar" aria-label={title}>
      <div className="side-head">
        <div className="side-title">
          {title}
          {count !== undefined && <span className="side-count">{count}</span>}
        </div>
        {actions && <div className="side-actions">{actions}</div>}
      </div>
      {search}
      <div className="side-body">{children}</div>
      <div className="side-foot">{footer ?? <SaveStatus compact />}</div>
    </aside>
  )
}

export function SearchField({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  label: string
}) {
  return (
    <div className="search">
      <Icon name="search" size={14} />
      <input
        type="search"
        value={value}
        aria-label={label}
        placeholder={placeholder}
        onChange={(event) => {
          // 组合输入期间不回写：Firefox 的拼音预览不在 value 里，重渲染会清空候选。
          if ((event.nativeEvent as InputEvent).isComposing) return
          onChange(event.target.value)
        }}
        onCompositionEnd={(event) => onChange(event.currentTarget.value)}
      />
      {value && (
        <button
          type="button"
          className="search-clear"
          aria-label="清除搜索"
          onClick={() => onChange('')}
        >
          <Icon name="x" size={13} />
        </button>
      )}
    </div>
  )
}
