export function HelpSheet({
  title,
  rows,
  className = '',
}: {
  title: string
  rows: { label: string; keys: string[] }[]
  className?: string
}) {
  return (
    <div className={`help-sheet${className ? ` ${className}` : ''}`} role="dialog" aria-label={title}>
      <h4>{title}</h4>
      {rows.map((row) => (
        <div key={row.label} className="help-row">
          <span>{row.label}</span>
          <span className="keys">
            {row.keys.map((key) => (
              <span key={key} className="kbd">
                {key}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}
