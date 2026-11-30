import type { ReactNode } from 'react';

/** Stand-in for a page another ticket builds; replace the whole page file when it lands. */
export function PagePlaceholder({ title, ticket, children }: { title: string; ticket: string; children?: ReactNode }) {
  return (
    <section className="page">
      <h1>{title}</h1>
      <p className="muted">Coming in {ticket}.</p>
      {children}
    </section>
  );
}
