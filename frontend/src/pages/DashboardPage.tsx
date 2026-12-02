import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { getDashboard } from '../api';
import { StatusPill } from '../components/StatusPill';
import { NotificationsPanel } from '../components/NotificationsPanel';
import type { NotificationsState } from '../hooks/useNotifications';
import { CONTRACT_STATUSES, type ContractStatus, type Dashboard } from '../type';
import { daysWaiting } from '../utils/waitingDays';

const STATUS_LABELS: Record<ContractStatus, string> = {
  DRAFT: 'Draft',
  PROCUREMENT_REVIEW: 'Procurement review',
  LEGAL_FINANCE_REVIEW: 'Legal & Finance review',
  APPROVED: 'Approved',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
};

export function DashboardPage() {
  const notifications = useOutletContext<NotificationsState>();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getDashboard().then((data) => {
      if (active) {
        setDashboard(data);
        setError(null);
      }
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : 'Could not load dashboard.');
    });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section className="page dashboard" aria-labelledby="dashboard-heading">
      <header className="page-header">
        <div>
          <h1 id="dashboard-heading">Dashboard</h1>
          <p className="muted">Your work at a glance.</p>
        </div>
        {notifications.unreadCount !== null && (
          <p className="notice">{notifications.unreadCount} unread notifications</p>
        )}
      </header>

      {error && (
        <div className="error-panel" role="alert">
          <p>Could not load dashboard: {error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => setAttempt((n) => n + 1)}>
            Retry
          </button>
        </div>
      )}
      {!dashboard && !error && <p className="page-loading muted" role="status">Loading dashboard…</p>}

      {dashboard && (
        <>
          <NotificationsPanel notifications={notifications} />
          <section aria-labelledby="status-heading">
            <h2 id="status-heading">Contracts by status</h2>
            <div className="dashboard-tiles">
              {CONTRACT_STATUSES.map((status) => (
                <Link key={status} className="card dashboard-tile" to={`/contracts?status=${status}`}>
                  <span>{STATUS_LABELS[status]}</span>
                  <strong className="num">{dashboard.counts_by_status[status]}</strong>
                </Link>
              ))}
            </div>
          </section>

          <section className="dashboard-section" aria-labelledby="pending-heading">
            <h2 id="pending-heading">My pending approvals</h2>
            {dashboard.my_pending.length === 0 ? (
              <p className="muted">No pending approvals.</p>
            ) : (
              <ul className="dashboard-list card">
                {dashboard.my_pending.map((item) => (
                  <li key={item.id}>
                    <Link to={`/contracts/${item.contract_id}`}>{item.contract_number} · {item.title}</Link>
                    <span className="muted">{item.step} · {daysWaiting(item.created_at)} d</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="dashboard-section" aria-labelledby="recent-heading">
            <h2 id="recent-heading">Recently updated contracts</h2>
            {dashboard.recent_contracts.length === 0 ? (
              <p className="muted">No recent contracts.</p>
            ) : (
              <ul className="dashboard-list card">
                {dashboard.recent_contracts.map((contract) => (
                  <li key={contract.id}>
                    <Link to={`/contracts/${contract.id}`}>{contract.contract_number} · {contract.title}</Link>
                    <StatusPill status={contract.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}
