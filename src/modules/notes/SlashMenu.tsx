import { Icon, type IconName } from '../../components/Icon'

export interface SlashCommand {
  id: string
  label: string
  hint: string
  icon: IconName
  keywords: string
  snippet: string
  /** 插入后光标回退的字符数 */
  caretBack?: number
}

export const SLASH_COMMANDS: SlashCommand[] = [
  { id: 'heading', label: '标题', hint: '##', icon: 'text', keywords: 'heading h2 biaoti', snippet: '## ' },
  { id: 'todo', label: '待办', hint: '- [ ]', icon: 'check', keywords: 'todo task daiban', snippet: '- [ ] ' },
  { id: 'quote', label: '引用', hint: '>', icon: 'book', keywords: 'quote yinyong', snippet: '> ' },
  { id: 'divider', label: '分隔线', hint: '---', icon: 'minus', keywords: 'divider hr fenge', snippet: '\n---\n' },
  { id: 'link', label: '双链', hint: '[[ ]]', icon: 'link', keywords: 'link wikilink shuanglian', snippet: '[[]]', caretBack: 2 },
  { id: 'canvas', label: '当前画布嵌入', hint: '![[canvas]]', icon: 'canvas', keywords: 'canvas embed huabu', snippet: '' },
  {
    id: 'table',
    label: '表格',
    hint: '| |',
    icon: 'split',
    keywords: 'table biaoge',
    snippet: '| 列 1 | 列 2 |\n| --- | --- |\n|  |  |\n',
  },
]

export function filterSlashCommands(query: string): SlashCommand[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return SLASH_COMMANDS
  return SLASH_COMMANDS.filter(
    (command) =>
      command.label.toLowerCase().includes(needle) || command.keywords.includes(needle),
  )
}

/** 用镜像元素估算 textarea 中某个字符位置的屏幕坐标，用于把菜单挂在光标下方。 */
export function caretPoint(
  textarea: HTMLTextAreaElement,
  position: number,
): { x: number; y: number } {
  const rect = textarea.getBoundingClientRect()
  const style = window.getComputedStyle(textarea)
  const mirror = document.createElement('div')
  mirror.style.position = 'fixed'
  mirror.style.visibility = 'hidden'
  mirror.style.pointerEvents = 'none'
  mirror.style.left = `${rect.left}px`
  mirror.style.top = `${rect.top}px`
  mirror.style.width = `${textarea.clientWidth}px`
  mirror.style.height = 'auto'
  mirror.style.whiteSpace = 'pre-wrap'
  mirror.style.wordBreak = 'break-word'
  for (const property of [
    'fontFamily',
    'fontSize',
    'fontWeight',
    'lineHeight',
    'letterSpacing',
    'paddingTop',
    'paddingRight',
    'paddingBottom',
    'paddingLeft',
    'borderTopWidth',
    'borderRightWidth',
    'borderBottomWidth',
    'borderLeftWidth',
    'textAlign',
  ] as const) {
    mirror.style[property] = style[property]
  }
  mirror.textContent = textarea.value.slice(0, position)
  const marker = document.createElement('span')
  marker.textContent = '\u200b'
  mirror.appendChild(marker)
  document.body.appendChild(mirror)
  const markerRect = marker.getBoundingClientRect()
  mirror.remove()

  const lineHeight = Number.parseFloat(style.lineHeight) || 24
  return {
    x: Math.min(markerRect.left, window.innerWidth - 260),
    y: Math.min(markerRect.top + lineHeight, window.innerHeight - 300),
  }
}

/** `/` 命令菜单：挂在光标下方，键盘由编辑器统一处理。 */
export function SlashMenu({
  x,
  y,
  items,
  activeIndex,
  onHover,
  onPick,
}: {
  x: number
  y: number
  items: SlashCommand[]
  activeIndex: number
  onHover: (index: number) => void
  onPick: (command: SlashCommand) => void
}) {
  if (items.length === 0) return null
  return (
    <div className="slash-menu" role="listbox" aria-label="插入命令" style={{ left: x, top: y }}>
      {items.map((command, index) => (
        <button
          key={command.id}
          type="button"
          role="option"
          aria-selected={index === activeIndex}
          className={`slash-item${index === activeIndex ? ' is-active' : ''}`}
          onPointerDown={(event) => event.preventDefault()}
          onMouseEnter={() => onHover(index)}
          onClick={() => onPick(command)}
        >
          <Icon name={command.icon} size={14} />
          <span className="slash-label">{command.label}</span>
          <span className="slash-hint">{command.hint}</span>
        </button>
      ))}
    </div>
  )
}
