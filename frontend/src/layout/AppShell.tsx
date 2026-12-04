import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { navFor, ROLE_LABEL } from '../auth/roles';
import { useAuth } from '../auth/useAuth';
import { ThemeToggle } from '../components/ThemeToggle';
import { NotificationsPanel } from '../components/NotificationsPanel';
import { PendingApprovalsProvider } from '../hooks/PendingApprovalsProvider';
import { usePendingApprovals } from '../hooks/usePendingApprovals';
import { useNotifications } from '../hooks/useNotifications';

export function AppShell() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <PendingApprovalsProvider>
      <AppShellContent />
    </PendingApprovalsProvider>
  );
}

function AppShellContent() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const notifications = useNotifications(user?.id, location.pathname);
  const { pending, error: pendingCountError } = usePendingApprovals();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const pendingCount = pending?.length ?? null;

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
