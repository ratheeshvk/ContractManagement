import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import * as api from '../api';
import type { User } from '../type';
import { AuthContext, type AuthState } from './useAuth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(() => api.getToken() !== null);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(
    () =>
      api.setUnauthorizedHandler(() => {
        const { pathname, search } = locationRef.current;
        setUser(null);
        setLoading(false);
        navigate(api.loginPathFor(pathname, search), { replace: true });
      }),
    [navigate],
  );

  useEffect(() => {
    if (!api.getToken()) return;
    let cancelled = false;
    api
      .getMe()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch(() => {
        if (!cancelled) api.clearToken();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email: string) => {
    const res = await api.login(email);
    api.setToken(res.access_token);
    sessionStorage.removeItem(api.SESSION_EXPIRED_KEY);
    setSignedOut(false);
    setUser(res.user);
    return res.user;
  }, []);

  const signOut = useCallback(() => {
    api.clearToken();
    setSignedOut(true);
    setUser(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  const value = useMemo<AuthState>(
    () => ({ user, loading, signedOut, signIn, signOut }),
    [user, loading, signedOut, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
