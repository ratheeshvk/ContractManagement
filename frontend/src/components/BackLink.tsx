import type { MouseEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

const PAGE_LABEL: Record<string, string> = {
  '/': 'Dashboard',
  '/contracts': 'Contracts',
  '/approvals': 'My approvals',
  '/audit': 'Audit log',
};

export interface BackLinkProps {
  /** Where to go when the page was opened directly (bookmark, new tab, reload). */
  fallback: string;
}

/**
 * Returns to wherever the user came from: the `from` route in location state if a link set one,
 * otherwise the previous in-app history entry, which keeps list filters and scroll position.
 */
export function BackLink({ fallback }: BackLinkProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const from = (location.state as { from?: string } | null)?.from;
  // React Router gives the first entry of the session the key "default": there is no in-app page behind it.
  const hasHistory = location.key !== 'default';
  const target = from ?? fallback;
  const label = from ? PAGE_LABEL[from.split('?')[0]] : !hasHistory ? PAGE_LABEL[fallback] : undefined;

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (from || !hasHistory) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(-1);
  }

  return (
    <Link to={target} onClick={handleClick} className="btn btn-ghost back-link">
      <span aria-hidden="true">‹</span> {label ? `Back to ${label}` : 'Back'}
    </Link>
  );
}
