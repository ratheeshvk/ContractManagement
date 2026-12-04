import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { listPendingApprovals } from '../api';
import { REVIEWER_ROLES } from '../auth/roles';
import { useAuth } from '../auth/useAuth';
import { PendingApprovalsContext, type PendingApprovalsState } from './pendingApprovalsContext';

export function PendingApprovalsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const [pending, setPending] = useState<PendingApprovalsState['pending']>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Route changes, focus and post-decision reloads overlap; only the newest response may update state. */
  const latestFetch = useRef(0);

  const refresh = useCallback(async () => {
    if (!user || !REVIEWER_ROLES.includes(user.role)) return;
    const fetchId = ++latestFetch.current;
    setLoading(true);
    try {
      const result = await listPendingApprovals();
      if (fetchId !== latestFetch.current) return;
      setPending(result);
      setError(null);
    } catch (requestError) {
      if (fetchId !== latestFetch.current) return;
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not refresh the approvals count.',
      );
    } finally {
      if (fetchId === latestFetch.current) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user || !REVIEWER_ROLES.includes(user.role)) return;
    void Promise.resolve().then(refresh);
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [location.pathname, refresh, user]);

  return (
    <PendingApprovalsContext.Provider value={{ pending, loading, error, refresh }}>
      {children}
    </PendingApprovalsContext.Provider>
  );
}
