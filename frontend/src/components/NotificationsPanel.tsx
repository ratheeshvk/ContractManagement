import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { NotificationsState } from '../hooks/useNotifications';
import type { Notification } from '../type';
import { formatDateTime, formatRelative } from '../utils/format';

type Filter = 'all' | 'unread';

interface NotificationsPanelProps {
  notifications: NotificationsState;
  /** Called after an item opens its contract, so a popover can close itself. */
  onNavigate?: () => void;
}

export function NotificationsPanel({ notifications, onNavigate }: NotificationsPanelProps) {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('all');
  const { items, error, busy, unreadCount, refresh, markRead, markAllRead } = notifications;

  const ordered = items
    ? [...items]
        .filter((item) => filter === 'all' || !item.is_read)
        .sort((a, b) => Number(a.is_read) - Number(b.is_read) || b.created_at.localeCompare(a.created_at))
    : null;

  async function open(item: Notification) {
    if (!(await markRead(item))) return;
    if (item.contract_id) {
      navigate(`/contracts/${item.contract_id}`);
      onNavigate?.();
    }
  }

  return (
    <section className="notifications-panel" aria-label="Notifications">
      <div className="notifications-header">
        <h2>Notifications</h2>
        {!!unreadCount && <span className="notifications-new">{unreadCount} new</span>}
        <span className="spacer" />
        <button type="button" className="btn-link" disabled={busy || !unreadCount}
          onClick={() => void markAllRead()}>
          Mark all read
        </button>
      </div>

      <div className="notifications-filter" role="group" aria-label="Show">
        {(['all', 'unread'] as Filter[]).map((key) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {key === 'all' ? 'All' : `Unread${unreadCount ? ` (${unreadCount})` : ''}`}
          </button>
        ))}
      </div>

      {error && (
        <div className="error-panel" role="alert">
          <span>Could not update notifications: {error}</span>
          <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>Retry</button>
        </div>
      )}
      {!ordered && !error && <p className="muted" role="status">Loading notifications…</p>}
      {ordered?.length === 0 && (
        <p className="notifications-empty muted">
          {filter === 'unread' ? "You're all caught up." : 'No notifications.'}
        </p>
      )}
      {ordered && ordered.length > 0 && (
        <ul className="notifications-list">
          {ordered.map((item) => (
            <li key={item.id} className={item.is_read ? 'is-read' : 'is-unread'}>
              <button type="button" className="notification-item" disabled={busy} onClick={() => void open(item)}>
                <span className="notification-dot" aria-hidden="true" />
                <span className="notification-body">
                  <span className="notification-message">
                    <span className="visually-hidden">{item.is_read ? 'Read:' : 'Unread:'}</span>{' '}
                    {item.message}
                  </span>
                  <span className="notification-meta">
                    {item.contract_number && <span className="notification-tag">{item.contract_number}</span>}
                    <time dateTime={item.created_at} title={formatDateTime(item.created_at)}>
                      {formatRelative(item.created_at)}
                    </time>
                  </span>
                </span>
              </button>
              {!item.is_read && (
                <button type="button" className="notification-mark" disabled={busy}
                  aria-label={`Mark "${item.message}" as read`} title="Mark as read"
                  onClick={() => void markRead(item)}>
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2"
                      strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
