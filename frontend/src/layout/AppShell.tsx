import { useEffect, useRef, useState } from 'react';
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
  const [navOpen, setNavOpen] = useState(false);
  const pendingCount = pending?.length ?? null;
  const menuRef = useRef<HTMLDivElement>(null);
  const navButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const unread = notifications.unreadCount;

  useEffect(() => {
    if (!navOpen) return;
    sidebarRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setNavOpen(false);
      navButtonRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [navOpen]);

  useEffect(() => {
    if (!notificationsOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setNotificationsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotificationsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [notificationsOpen]);

  if (!user) return null;

  return (
    <div className="shell">
      {navOpen && <div className="sidebar-backdrop" aria-hidden="true" onClick={() => setNavOpen(false)} />}
      <aside id="app-sidebar" ref={sidebarRef} className={`sidebar${navOpen ? ' is-open' : ''}`}>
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
              onClick={() => setNavOpen(false)}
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
          <button type="button" ref={navButtonRef} className="bell-button nav-toggle"
            aria-label="Menu" aria-expanded={navOpen} aria-controls="app-sidebar"
            onClick={() => setNavOpen((open) => !open)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
          <span className="spacer" />
          <div className="notification-menu" ref={menuRef}>
            <button type="button" className="bell-button"
              aria-label={unread === null ? 'Notifications' : `Notifications, ${unread} unread`}
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen((open) => !open)}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" fill="none" stroke="currentColor"
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" fill="none" stroke="currentColor"
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {!!unread && (
                <span className="bell-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>
              )}
            </button>
            {notificationsOpen && (
              <div className="notification-popover card">
                <NotificationsPanel notifications={notifications} onNavigate={() => setNotificationsOpen(false)} />
              </div>
            )}
          </div>
          <ThemeToggle />
          <span className="user-chip" data-testid="user-chip">
            {user.name} · {ROLE_LABEL[user.role]}
          </span>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
