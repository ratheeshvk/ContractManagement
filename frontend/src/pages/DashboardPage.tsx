import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getDashboard } from '../api';
import { REVIEWER_ROLES } from '../auth/roles';
import { useAuth } from '../auth/useAuth';
import { DataTable, type Column } from '../components/DataTable';
import { EndingSoonTable } from '../components/EndingSoonTable';
import { PageHeader } from '../components/PageHeader';
import { StatusPill } from '../components/StatusPill';
import {
  CONTRACT_STATUSES, type ContractStatus, type ContractSummary, type Dashboard, type Role,
} from '../type';
import { formatDateTime, formatRelative } from '../utils/format';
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

const recentColumns: Column<ContractSummary>[] = [
  {
    key: 'contract',
    header: 'Contract',
    render: (c) => (
      <>
        <Link to={`/contracts/${c.id}`} onClick={(e) => e.stopPropagation()} tabIndex={-1}>
          {c.contract_number}
        </Link>
        <span className="cell-sub">{c.title}</span>
      </>
    ),
  },
  { key: 'status', header: 'Status', render: (c) => <StatusPill status={c.status} /> },
  {
    key: 'updated',
    header: 'Updated',
    render: (c) => (
      <time className="muted" dateTime={c.updated_at} title={formatDateTime(c.updated_at)}>
        {formatRelative(c.updated_at)}
      </time>
    ),
  },
];

/** The one thing each role most often starts from the dashboard. Reviewers only get one when work is waiting. */
function primaryAction(role: Role, dashboard: Dashboard | null): ReactNode {
  if (role === 'REQUESTER') {
    return <Link to="/contracts/new" className="btn btn-primary">+ New contract</Link>;
  }
  if (role === 'AUDITOR') {
    return <Link to="/audit" className="btn btn-primary">Open audit log</Link>;
  }
  if (REVIEWER_ROLES.includes(role) && dashboard && dashboard.my_pending.length > 0) {
    const oldest = [...dashboard.my_pending].sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    return (
      <Link to={`/contracts/${oldest.contract_id}`} state={{ from: '/approvals' }} className="btn btn-primary">
        Review next ({dashboard.my_pending.length})
      </Link>
    );
  }
  return null;
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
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
      <PageHeader
        headingId="dashboard-heading"
        title="Dashboard"
        description="Your work at a glance."
        actions={user ? primaryAction(user.role, dashboard) : null}
      />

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

          <div className="dashboard-split">
            <section className="dashboard-section" aria-labelledby="recent-heading">
              <h2 id="recent-heading">Recently updated contracts</h2>
              <DataTable
                label="Recently updated contracts"
                columns={recentColumns}
                rows={dashboard.recent_contracts}
                rowKey={(c) => c.id}
                emptyMessage="No recent contracts."
                onRowClick={(c) => navigate(`/contracts/${c.id}`)}
              />
            </section>

            <section className="dashboard-section" aria-labelledby="ending-heading">
              <h2 id="ending-heading">Renewals &amp; expiries</h2>
              <EndingSoonTable contracts={dashboard.ending_soon} />
            </section>
          </div>
        </>
      )}
    </section>
  );
}
