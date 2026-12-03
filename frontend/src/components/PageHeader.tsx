import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  headingId?: string;
}

export function PageHeader({ title, description, actions, headingId }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="stack-tight">
        <h1 id={headingId}>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </header>
  );
}
