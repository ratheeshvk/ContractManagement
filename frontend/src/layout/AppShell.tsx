import { NavLink, Outlet } from 'react-router-dom';
import { navFor, ROLE_LABEL } from '../auth/roles';
import { useAuth } from '../auth/useAuth';
import { ThemeToggle } from '../components/ThemeToggle';

export function AppShell() {
  const { user, signOut } = useAuth();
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
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button type="button" className="nav-item nav-button" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <span className="spacer" />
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
