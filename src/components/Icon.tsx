import type { ReactNode } from 'react'

export type IconName =
  | 'notes'
  | 'canvas'
  | 'mindmap'
  | 'graph'
  | 'search'
  | 'plus'
  | 'minus'
  | 'more'
  | 'chevron-down'
  | 'chevron-right'
  | 'folder'
  | 'file'
  | 'sun'
  | 'moon'
  | 'help'
  | 'panel'
  | 'sidebar'
  | 'check'
  | 'x'
  | 'trash'
  | 'edit'
  | 'copy'
  | 'link'
  | 'undo'
  | 'redo'
  | 'fit'
  | 'cursor'
  | 'square'
  | 'rounded'
  | 'circle'
  | 'sticky'
  | 'text'
  | 'arrow-right'
  | 'arrow-left'
  | 'download'
  | 'upload'
  | 'eye'
  | 'split'
  | 'book'
  | 'alert'

const ICONS: Record<IconName, ReactNode> = {
  notes: (
    <>
      <path d="M6 3.5h7.5L18 8v12.5H6z" />
      <path d="M13.5 3.5V8H18" />
      <path d="M9 12.5h6M9 16h4" />
    </>
  ),
  canvas: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M3 9h18" />
      <rect x="7" y="12" width="4.5" height="4" rx="1" />
      <circle cx="16" cy="14" r="2" />
    </>
  ),
  mindmap: (
    <>
      <rect x="2.5" y="10" width="5" height="4" rx="1" />
      <rect x="16.5" y="3.5" width="5" height="4" rx="1" />
      <rect x="16.5" y="16.5" width="5" height="4" rx="1" />
      <path d="M7.5 12h4.5V5.5h4.5M12 12v6.5h4.5" />
    </>
  ),
  graph: (
    <>
      <circle cx="6" cy="7" r="2.5" />
      <circle cx="17.5" cy="6" r="2.5" />
      <circle cx="12" cy="17.5" r="2.5" />
      <path d="M8.2 8.6l2.4 6.6M15.6 7.6l-2.2 7.4M8.5 7h6.5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </>
  ),
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  'chevron-right': <path d="M9 6l6 6-6 6" />,
  folder: <path d="M3.5 6.5h5.5l2 2.5h9.5v10.5h-17z" />,
  file: (
    <>
      <path d="M6 3.5h7.5L18 8v12.5H6z" />
      <path d="M13.5 3.5V8H18" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z" />,
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.4a2.6 2.6 0 114 2.2c-.9.6-1.6 1.1-1.6 2.2" />
      <circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  panel: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M15 4.5v15" />
    </>
  ),
  sidebar: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M9.5 4.5v15" />
      <path d="M5.5 8.5h2M5.5 12h2M5.5 15.5h2" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  trash: (
    <>
      <path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l1 13h9l1-13" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
  edit: (
    <>
      <path d="M4.5 19.5l.8-4L16 4.8l3.2 3.2L8.5 18.7z" />
      <path d="M14.6 6.2l3.2 3.2" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M5.5 15.5h-1v-11h11v1" />
    </>
  ),
  link: (
    <>
      <path d="M10 13.8a4 4 0 005.6.3l2.4-2.4a4 4 0 10-5.6-5.6L11 7.5" />
      <path d="M14 10.2a4 4 0 00-5.6-.3L6 12.3a4 4 0 105.6 5.6l1.2-1.2" />
    </>
  ),
  undo: (
    <>
      <path d="M8.5 6.5L4.5 10.5l4 4" />
      <path d="M4.5 10.5H14a5.5 5.5 0 110 11h-2" />
    </>
  ),
  redo: (
    <>
      <path d="M15.5 6.5l4 4-4 4" />
      <path d="M19.5 10.5H10a5.5 5.5 0 100 11h2" />
    </>
  ),
  fit: <path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15" />,
  cursor: <path d="M6 3.5l11.5 7.5-5 1.2L10 18.5z" />,
  square: <rect x="4.5" y="6" width="15" height="12" rx="1" />,
  rounded: <rect x="4.5" y="6" width="15" height="12" rx="4" />,
  circle: <ellipse cx="12" cy="12" rx="7.5" ry="5.5" />,
  sticky: (
    <>
      <path d="M4.5 5h15v9l-5 5h-10z" />
      <path d="M14.5 19v-5h5" />
    </>
  ),
  text: <path d="M6 6h12M12 6v12M9 18h6" />,
  'arrow-right': <path d="M5 12h14M13 6l6 6-6 6" />,
  'arrow-left': <path d="M19 12H5M11 6l-6 6 6 6" />,
  download: <path d="M12 4v11M8 11l4 4 4-4M5 19.5h14" />,
  upload: <path d="M12 15V4M8 8l4-4 4 4M5 19.5h14" />,
  eye: (
    <>
      <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  split: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <path d="M12 4.5v15" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5z" />
      <path d="M6.5 18H20" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4.5L21 20H3z" />
      <path d="M12 10v4" />
      <circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
}

export function Icon({
  name,
  size = 16,
  className,
}: {
  name: IconName
  size?: number
  className?: string
}) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  )
}
