import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { listPendingApprovals } from '../api';
import { navFor, REVIEWER_ROLES, ROLE_LABEL } from '../auth/roles';
import { useAuth } from '../auth/useAuth';
import { ThemeToggle } from '../components/ThemeToggle';
import { NotificationsPanel } from '../components/NotificationsPanel';
import { useNotifications } from '../hooks/useNotifications';

export function AppShell() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const notifications = useNotifications(user?.id, location.pathname);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [pendingCountError, setPendingCountError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !REVIEWER_ROLES.includes(user.role)) return;

    let active = true;
    const refreshCount = async () => {
      try {
        const pending = await listPendingApprovals();
        if (active) {
          setPendingCount(pending.length);
          setPendingCountError(null);
        }
      } catch (error) {
        if (active) {
          setPendingCountError(
            error instanceof Error ? error.message : 'Could not refresh the approvals count.',
          );
        }
      }
    };

    void refreshCount();
    window.addEventListener('focus', refreshCount);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshCount);
    };
  }, [location.pathname, user]);

  if (!user) return null;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">N</span>
          Northstar CLM
        </div>
        <nav className="nav" aria-label="Main">
          {navFor(user.role).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span>{item.label}</span>
              {item.to === '/approvals' && pendingCount !== null && (
                <span className="nav-badge" aria-label={`${pendingCount} pending approvals`}>
                  {pendingCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        {pendingCountError && (
          <p className="sidebar-error" role="alert">
            Could not refresh approvals count: {pendingCountError}
          </p>
        )}
        <div className="sidebar-footer">
          <button type="button" className="nav-item nav-button" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <span className="spacer" />
          <div className="notification-menu">
            <button type="button" className="btn btn-ghost"
              aria-label={notifications.unreadCount === null ? 'Notifications' : `Notifications, ${notifications.unreadCount} unread`}
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen((open) => !open)}>
              Notifications{notifications.unreadCount !== null ? ` (${notifications.unreadCount})` : ''}
            </button>
            {notificationsOpen && (
              <div className="notification-popover card">
                <NotificationsPanel notifications={notifications} />
              </div>
            )}
          </div>
          <ThemeToggle />
          <span className="user-chip" data-testid="user-chip">
            {user.name} · {ROLE_LABEL[user.role]}
          </span>
        </header>
        <main className="content">
          <Outlet context={notifications} />
        </main>
      </div>
    </div>
  );
}
