import type { ReactNode } from 'react';

export function EmptyState({ message, action }: { message: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <p className="muted">{message}</p>
      {action}
    </div>
  );
}
