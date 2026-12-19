import type { ReactNode } from 'react'

type PageHeaderProps = {
  title: string
  description?: string
  action?: ReactNode
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className="ui-page-header">
      <div>
        <h1 className="ui-page-header__title">{title}</h1>
        {description && (
          <p className="ui-page-header__desc">{description}</p>
        )}
      </div>
      {action && <div>{action}</div>}
    </div>
  )
}