import { useCallback, useEffect, useState, type ReactNode } from 'react';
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

  const refresh = useCallback(async () => {
    if (!user || !REVIEWER_ROLES.includes(user.role)) return;
    setLoading(true);
    try {
      setPending(await listPendingApprovals());
      setError(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not refresh the approvals count.',
      );
    } finally {
      setLoading(false);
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
