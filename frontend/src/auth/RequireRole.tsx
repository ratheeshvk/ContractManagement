import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { loginPathFor } from '../api';
import type { Role } from '../type';
import { homeFor } from './roles';
import { useAuth } from './useAuth';

/** Signed-out visitors go to /login?next=<where they were going>. */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const { user, loading, signedOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <p className="muted page-loading" role="status">
        Loading…
      </p>
    );
  }
  if (!user) {
    const to = signedOut ? '/login' : loginPathFor(location.pathname, location.search);
    return <Navigate to={to} replace />;
  }
  return children ?? <Outlet />;
}

/** A signed-in user whose role can't use the page goes to their home page. */
export function RequireRole({ roles, children }: { roles: Role[]; children?: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children ?? <Outlet />;
}
