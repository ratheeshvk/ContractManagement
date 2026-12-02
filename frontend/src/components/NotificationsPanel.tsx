import { useNavigate } from 'react-router-dom';
import type { NotificationsState } from '../hooks/useNotifications';
import type { Notification } from '../type';

export function NotificationsPanel({ notifications }: { notifications: NotificationsState }) {
  const navigate = useNavigate();
  const { items, error, busy, unreadCount, refresh, markRead, markAllRead } = notifications;
  const ordered = items ? [...items].sort((a, b) => Number(a.is_read) - Number(b.is_read)) : null;

  async function open(item: Notification) {
    if (await markRead(item) && item.contract_id) navigate(`/contracts/${item.contract_id}`);
  }

  return (
    <section className="notifications-panel" aria-label="Notifications">
      <div className="row wrap">
        <h2>Notifications</h2>
        <span className="spacer" />
        <button type="button" className="btn btn-secondary" disabled={busy || !unreadCount}
          onClick={() => void markAllRead()}>
          Mark all read
        </button>
      </div>
      {error && (
        <div className="error-panel" role="alert">
          <span>Could not update notifications: {error}</span>
          <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>Retry</button>
        </div>
      )}
      {!ordered && !error && <p className="muted" role="status">Loading notifications…</p>}
      {ordered?.length === 0 && <p className="muted">No notifications.</p>}
      {ordered && ordered.length > 0 && (
        <ul className="notifications-list card">
          {ordered.map((item) => (
            <li key={item.id}>
              <button type="button" className="notification-item" disabled={busy} onClick={() => void open(item)}>
                <span>{item.message}</span>
                <span className="subtle">
                  {item.is_read ? 'Read' : 'Unread'}{item.contract_number ? ` · ${item.contract_number}` : ''}
                  {' · '}{new Date(item.created_at).toLocaleString()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
