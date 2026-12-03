import { useState } from 'react';
import { Banner } from '../components/Banner';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DataTable } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { Pager } from '../components/Pager';
import { DecisionPill, StatusPill } from '../components/StatusPill';
import { useToast } from '../components/useToast';
import { WaitingDays } from '../components/WaitingDays';
import { CONTRACT_STATUSES, type Decision } from '../type';

const SURFACE_TOKENS = ['--bg', '--surface', '--surface-sunken', '--border', '--text', '--text-muted', '--accent', '--accent-soft', '--sidebar-bg', '--danger'];

const STEPS: { step: string; decision: Decision; by: string; at: string; comment?: string }[] = [
  { step: 'Procurement', decision: 'APPROVED', by: 'Dana Lee', at: '27 Nov 10:12' },
  { step: 'Legal', decision: 'PENDING', by: '—', at: '—' },
  { step: 'Finance', decision: 'APPROVED', by: 'Maria Chen', at: '28 Nov 14:03' },
];

function SharedComponentsPreview() {
  const toast = useToast();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [offset, setOffset] = useState(0);

  return (
    <section className="card preview-section">
      <h3>Shared components</h3>
      <Banner tone="info">The contract is with Legal and Finance.</Banner>
      <Banner tone="warning" action={{ label: 'Refresh', onClick: () => toast.success('Refreshed') }}>
        This contract changed since you opened it.
      </Banner>
      <Banner tone="danger">Rejected by Legal (Ravi Kumar) on 28 Nov: indemnity clause missing.</Banner>

      <div className="row wrap">
        <button type="button" className="btn btn-secondary" onClick={() => setRejectOpen(true)}>
          Open reject dialog
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => toast.success('Legal step approved')}>
          Success toast
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => toast.error('Could not reach the server')}>
          Error toast
        </button>
      </div>
      <ConfirmDialog
        open={rejectOpen}
        title="Reject the Legal step for NS-1003"
        confirmLabel="Reject contract"
        tone="danger"
        confirmDisabled={rejectReason.trim() === ''}
        onCancel={() => setRejectOpen(false)}
        onConfirm={async () => {
          await new Promise((r) => setTimeout(r, 800));
          setRejectOpen(false);
          toast.success('Legal step rejected');
        }}
      >
        <p>The contract becomes Rejected and returns to Neha Patel, who will see your reason.</p>
        <div className="field">
          <label htmlFor="preview-reject-reason">Reason (required)</label>
          <textarea
            id="preview-reject-reason"
            className="input"
            rows={3}
            data-autofocus
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </div>
      </ConfirmDialog>

      <div className="row wrap">
        <span className="subtle">Waiting:</span>
        <WaitingDays days={1} />
        <WaitingDays days={4} />
        <WaitingDays days={9} />
        <WaitingDays days={null} />
      </div>

      <DataTable label="Loading example" columns={PREVIEW_COLUMNS} rows={null} rowKey={(r) => r} loading />
      <Pager offset={offset} limit={50} count={50} onChange={setOffset} />
      <EmptyState message="No contracts match these filters." />
    </section>
  );
}

const PREVIEW_COLUMNS = [
  { key: 'number', header: 'Number', render: (r: string) => r },
  { key: 'title', header: 'Title', render: (r: string) => r },
  { key: 'status', header: 'Status', render: (r: string) => r },
];

export function ThemePreview() {
  const [reason, setReason] = useState('');

  return (
    <div className="preview">
      <header className="preview-header">
        <h1>Theme</h1>
        <p className="muted">
          Deep teal and navy, in light and dark mode. Components use only the semantic tokens in
          <code> src/theme/tokens.css</code>.
        </p>
      </header>

      <section className="card preview-section">
        <h3>Semantic tokens</h3>
        <div className="swatches">
          {SURFACE_TOKENS.map((token) => (
            <div key={token} className="swatch">
              <span className="swatch-chip" style={{ background: `var(${token})` }} />
              <code>{token}</code>
            </div>
          ))}
        </div>
      </section>

      <div className="preview-grid">
        <section className="card preview-section">
          <h3>Contract status</h3>
          <div className="stack">
            {CONTRACT_STATUSES.map((status) => (
              <div key={status} className="row">
                <StatusPill status={status} />
                <span className="subtle">{status}</span>
              </div>
            ))}
          </div>
          <h3>Approval decision</h3>
          <div className="row">
            <DecisionPill decision="PENDING" />
            <DecisionPill decision="APPROVED" />
            <DecisionPill decision="REJECTED" />
          </div>
        </section>

        <section className="card preview-section">
          <h3>Buttons</h3>
          <div className="row wrap">
            <button type="button" className="btn btn-primary">Approve Legal step</button>
            <button type="button" className="btn btn-secondary">Reject…</button>
            <button type="button" className="btn btn-ghost">Cancel</button>
            <button type="button" className="btn btn-danger">Delete draft</button>
            <button type="button" className="btn btn-primary" disabled>Submit for approval</button>
          </div>
          <h3>Form</h3>
          <div className="field">
            <label htmlFor="reason">Reason (required)</label>
            <input
              id="reason"
              className="input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="What needs to change?"
              aria-invalid={reason.length > 0 && reason.trim().length === 0}
            />
          </div>
          <div className="field">
            <label htmlFor="end-date">End date</label>
            <input id="end-date" className="input" defaultValue="2026-12-31" aria-invalid="true" />
            <span className="field-error">End date must be on or after the start date</span>
          </div>
          <h3>Loading</h3>
          <div className="stack">
            <div className="skeleton" style={{ height: 14, width: '70%' }} />
            <div className="skeleton" style={{ height: 14, width: '45%' }} />
          </div>
        </section>
      </div>

      <section className="card preview-section">
        <div className="row">
          <div className="stack-tight">
            <h2>NS-1003 · Data analytics services</h2>
            <span className="muted">STANDALONE · Insight Co · <span className="num">$84,000</span> · Owner: Neha Patel · Round 1</span>
          </div>
          <span className="spacer" />
          <StatusPill status="LEGAL_FINANCE_REVIEW" />
        </div>

        <div className="action-bar row wrap">
          <button type="button" className="btn btn-primary">Approve Legal step</button>
          <button type="button" className="btn btn-secondary">Reject…</button>
          <span className="spacer" />
          <span className="muted">With Legal · waiting <strong className="waiting-warn">3 d</strong></span>
        </div>

        <table className="table">
          <thead>
            <tr><th>Step</th><th>Decision</th><th>By</th><th>When</th></tr>
          </thead>
          <tbody>
            {STEPS.map((s) => (
              <tr key={s.step}>
                <td>{s.step}</td>
                <td><DecisionPill decision={s.decision} /></td>
                <td>{s.by}</td>
                <td className="num">{s.at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <SharedComponentsPreview />
    </div>
  );
}
