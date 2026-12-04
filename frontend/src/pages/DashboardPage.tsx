import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDashboard } from '../api';
import { useAuth } from '../auth/useAuth';
import { StatusPill } from '../components/StatusPill';
import { CONTRACT_STATUSES, type ContractStatus, type Dashboard, type Role } from '../type';
import { daysWaiting } from '../utils/waitingDays';

/** The statuses each role acts on, with the reason shown on the spotlighted tile. */
const FOCUS_BY_ROLE: Record<Role, Partial<Record<ContractStatus, string>>> = {
  REQUESTER: { DRAFT: 'Finish and submit', REJECTED: 'Revise and resubmit' },
  PROCUREMENT: { PROCUREMENT_REVIEW: 'Awaiting your review', APPROVED: 'Ready to execute' },
  LEGAL: { LEGAL_FINANCE_REVIEW: 'Awaiting your review' },
  FINANCE: { LEGAL_FINANCE_REVIEW: 'Awaiting your review' },
  AUDITOR: { REJECTED: 'Check the decisions', ACTIVE: 'Contracts in force' },
};

const STATUS_TONE: Record<ContractStatus, string> = {
  DRAFT: 'draft',
  PROCUREMENT_REVIEW: 'procurement',
  LEGAL_FINANCE_REVIEW: 'legalfin',
  APPROVED: 'approved',
  ACTIVE: 'active',
  REJECTED: 'rejected',
};

const STATUS_LABELS: Record<ContractStatus, string> = {
  DRAFT: 'Draft',
  PROCUREMENT_REVIEW: 'Procurement review',
  LEGAL_FINANCE_REVIEW: 'Legal & Finance review',
  APPROVED: 'Approved',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
};

export function DashboardPage() {
  const { user } = useAuth();
  const focus = user ? FOCUS_BY_ROLE[user.role] : {};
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
          <section aria-labelledby="status-heading">
            <h2 id="status-heading">Contracts by status</h2>
            <div className="dashboard-tiles">
              {CONTRACT_STATUSES.map((status) => {
                const hint = focus[status];
                const count = dashboard.counts_by_status[status];
                const spotlight = Boolean(hint) && count > 0;
                const clear = Boolean(hint) && count === 0;
                const state = spotlight ? ' is-focus' : clear ? ' is-clear' : '';
                return (
                  <Link
                    key={status}
                    className={`card dashboard-tile tone-${STATUS_TONE[status]}${state}`}
                    to={`/contracts?status=${status}`}
                  >
                    <span className="dashboard-tile-label">
                      {STATUS_LABELS[status]}
                      {spotlight && <span className="dashboard-tile-tag">Your focus</span>}
                    </span>
                    <strong className="num">{count}</strong>
                    {spotlight && <span className="dashboard-tile-hint">{hint}</span>}
                    {clear && <span className="dashboard-tile-clear">✓ All clear</span>}
                  </Link>
                );
              })}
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
