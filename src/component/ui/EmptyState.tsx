import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

type EmptyStateProps = {
  icon: LucideIcon
  message: string
  action?: ReactNode
}

export function EmptyState({ icon: Icon, message, action }: EmptyStateProps) {
  return (
    <div className="ui-empty">
      <Icon className="ui-empty__icon" size={32} strokeWidth={1.75} />
      <p className="ui-empty__msg">{message}</p>
      {action}
    </div>
  )
}