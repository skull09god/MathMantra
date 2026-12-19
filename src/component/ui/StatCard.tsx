type StatCardProps = {
  label: string
  value: string | number
  hint?: string
}

export function StatCard({ label, value, hint }: StatCardProps) {
  return (
    <div className="ui-stat-card">
      <span className="ui-stat-card__label">{label}</span>
      <strong className="ui-stat-card__value">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </strong>
      {hint && <span className="ui-stat-card__hint">{hint}</span>}
    </div>
  )
}