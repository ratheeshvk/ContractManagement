import { useState, type ReactNode } from 'react';
import { DecisionPill, StatusPill } from '../components/StatusPill';
import { CONTRACT_STATUSES, type ContractStatus } from '../type';
import {
  AUDIT,
  CONTRACTS,
  ROLE_LABEL,
  STATUS_LABEL,
  STEP_LABEL,
  USERS,
  type Contract,
  type Step,
  type StepName,
  type Tab,
  type User,
} from './data';
import {
  actionsFor,
  canSee,
  canSeeAuditTab,
  contextLine,
  holdsStep,
  isOwner,
  money,
  needsYou,
  userById,
  visibleDocs,
  withText,
  type Action,
} from './rules';

export function Waiting({ days }: { days: number | null }) {
  if (days === null) return <span className="subtle">—</span>;
  const tone = days >= 7 ? 'wf-wait-late' : days >= 3 ? 'wf-wait-warn' : '';
  return <span className={`num ${tone}`}>{days} d</span>;
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`wf-chip${active ? ' active' : ''}`} aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {error ? <span className="field-error">{error}</span> : null}
    </div>
  );
}

function rowProps(onOpen: () => void) {
  return {
    className: 'wf-row-link',
    tabIndex: 0,
    onClick: onOpen,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') onOpen();
    },
  };
}

// ---------- Login ----------

export function LoginScreen({ onPick }: { onPick: (id: string) => void }) {
  return (
    <div className="wf-login">
      <div className="stack-tight">
        <h2>Sign in as…</h2>
        <p className="muted">Mock login (US-10): pick a seeded user. Calls POST /api/auth/login and lands on the role's home.</p>
      </div>
      <div className="wf-login-grid">
        {USERS.map((u) => (
          <button key={u.id} type="button" className="card wf-user-card" onClick={() => onPick(u.id)}>
            <strong>{u.name}</strong>
            <span className="muted">{ROLE_LABEL[u.role]}</span>
            <span className="subtle">{u.email}</span>
          </button>
        ))}
      </div>
      <div className="row">
        <span className="subtle">or email</span>
        <input className="input" placeholder="name@northstar.test" style={{ width: 240 }} />
        <button type="button" className="btn btn-primary">Sign in</button>
      </div>
    </div>
  );
}

// ---------- Contracts list ----------

export function ContractsScreen({ user, onOpen, onNew }: { user: User; onOpen: (id: string) => void; onNew: () => void }) {
  const [status, setStatus] = useState('ALL');
  const [kind, setKind] = useState('ALL');
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState('');
  const rows = CONTRACTS.filter((c) => canSee(user, c))
    .filter((c) => status === 'ALL' || c.status === status)
    .filter((c) => kind === 'ALL' || c.kind === kind)
    .filter((c) => !mine || c.ownerId === user.id)
    .filter((c) => !q || `${c.number} ${c.title} ${c.supplier}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="stack wf-gap">
      <div className="row">
        <h2>Contracts</h2>
        <span className="spacer" />
        {user.role === 'REQUESTER' ? <button type="button" className="btn btn-primary" onClick={onNew}>+ New contract</button> : null}
      </div>
      <div className="row wrap">
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="ALL">All statuses</option>
          {CONTRACT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind">
          <option value="ALL">All kinds</option>
          <option value="STANDALONE">Standalone</option>
          <option value="MASTER">Master</option>
          <option value="CHILD">Child SOW</option>
        </select>
        {user.role !== 'REQUESTER' ? (
          <label className="row muted">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My contracts
          </label>
        ) : null}
        <span className="spacer" />
        <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number, title, supplier" style={{ width: 240 }} />
      </div>
      <div className="card wf-table-card">
        <table className="table">
          <thead>
            <tr><th>Number</th><th>Title / Supplier</th><th className="wf-right">Value</th><th>Status</th><th>With</th><th className="wf-right">Waiting</th><th>Owner</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} {...rowProps(() => onOpen(c.id))}>
                <td><div className="stack-tight"><a>{c.number}</a><span className="subtle">{c.kind}</span></div></td>
                <td><div className="stack-tight"><span>{c.title}</span><span className="subtle">{c.supplier}</span></div></td>
                <td className="wf-right num">{money(c.value)}</td>
                <td><StatusPill status={c.status} /></td>
                <td>{withText(c)}</td>
                <td className="wf-right"><Waiting days={c.waitingDays} /></td>
                <td>{userById(c.ownerId).name.split(' ')[0]}</td>
                <td>{needsYou(user, c) ? <span className="wf-needs-you">Needs you</span> : null}</td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={8} className="muted">
                {user.role === 'REQUESTER' && status === 'ALL' && !q ? 'No contracts yet. Create your first contract request.' : 'No contracts match these filters.'}
              </td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
      <div className="row">
        <span className="subtle">Showing {rows.length} · page 1</span>
        <span className="spacer" />
        <button type="button" className="btn btn-ghost" disabled>‹ Prev</button>
        <button type="button" className="btn btn-ghost" disabled>Next ›</button>
      </div>
    </div>
  );
}

// ---------- Contract detail ----------

const STEPPER = ['Draft', 'Procurement', 'Legal & Finance', 'Approved', 'Active'];

function Stepper({ c }: { c: Contract }) {
  const rejectedAt = c.status === 'REJECTED'
    ? (c.steps.find((s) => s.decision === 'REJECTED')?.step === 'PROCUREMENT' ? 1 : 2)
    : -1;
  const index: Record<ContractStatus, number> = {
    DRAFT: 0, PROCUREMENT_REVIEW: 1, LEGAL_FINANCE_REVIEW: 2, APPROVED: 3, ACTIVE: 4, REJECTED: rejectedAt,
  };
  const current = index[c.status];
  const parallel = c.steps.filter((s) => s.step !== 'PROCUREMENT');

  return (
    <ol className="wf-stepper">
      {STEPPER.map((label, i) => {
        const done = i < current || (c.status === 'ACTIVE' && i === current);
        const isCurrent = i === current && c.status !== 'ACTIVE';
        const state = isCurrent && c.status === 'REJECTED' ? 'rejected' : done ? 'done' : isCurrent ? 'current' : 'todo';
        return (
          <li key={label} className={`wf-step wf-step-${state}${i < current ? ' wf-step-passed' : ''}`}>
            <span className="wf-step-dot" />
            <span className="wf-step-label">{label}</span>
            {i === 2 && parallel.length > 0 ? (
              <span className="wf-step-sub">
                {parallel.map((s) => (
                  <span key={s.step}>{STEP_LABEL[s.step]} {s.decision.toLowerCase()}</span>
                ))}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function StepTable({ steps }: { steps: Step[] }) {
  return (
    <div className="card wf-table-card">
      <table className="table">
        <thead><tr><th>Step</th><th>Decision</th><th>By</th><th>When</th><th>Comment</th></tr></thead>
        <tbody>
          {steps.map((s) => (
            <tr key={s.step}>
              <td>{STEP_LABEL[s.step]}</td>
              <td><DecisionPill decision={s.decision} /></td>
              <td>{s.by ?? '—'}</td>
              <td className="num">{s.at ?? '—'}</td>
              <td>{s.comment ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AuditTable({ entries, onOpenNumber }: { entries: typeof AUDIT; onOpenNumber?: (n: string) => void }) {
  return (
    <div className="card wf-table-card">
      <table className="table">
        <thead>
          <tr><th>When</th><th>Actor</th><th>Action</th>{onOpenNumber ? <th>Contract</th> : null}<th>From → To</th><th>Result</th><th>Detail</th></tr>
        </thead>
        <tbody>
          {entries.map((a) => (
            <tr key={`${a.at}-${a.action}-${a.contract}`} className={a.result === 'DENIED' ? 'wf-denied' : undefined}>
              <td className="num">{a.at}</td>
              <td>{a.actor}</td>
              <td>{a.action}</td>
              {onOpenNumber ? <td><a href="#" onClick={(e) => { e.preventDefault(); onOpenNumber(a.contract); }}>{a.contract}</a></td> : null}
              <td className="subtle">{a.from} → {a.to}</td>
              <td>{a.result === 'DENIED' ? 'Denied' : 'Allowed'}</td>
              <td className="muted">{a.detail}</td>
            </tr>
          ))}
          {entries.length === 0 ? <tr><td colSpan={7} className="muted">No entries match these filters.</td></tr> : null}
        </tbody>
      </table>
    </div>
  );
}

export function DetailScreen({
  user, c, tab, setTab, onBack, notice, setNotice,
}: {
  user: User;
  c: Contract;
  tab: Tab;
  setTab: (t: Tab) => void;
  onBack: () => void;
  notice: string | null;
  setNotice: (s: string | null) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [access, setAccess] = useState<'ALL' | 'LEGAL' | 'FINANCE'>('ALL');

  if (!canSee(user, c)) {
    return (
      <div className="wf-empty">
        <h2>Contract not found</h2>
        <p className="muted">It doesn't exist or you don't have access to it.</p>
        <p className="subtle">The server returns 404 CONTRACT_NOT_FOUND to Requesters who don't own the contract.</p>
        <button type="button" className="btn btn-secondary" onClick={onBack}>Back to contracts</button>
      </div>
    );
  }

  const actions = actionsFor(user, c);
  const owner = userById(c.ownerId);
  const docs = visibleDocs(user, c);
  const showAudit = canSeeAuditTab(user, c);
  const activeTab: Tab = tab === 'audit' && !showAudit ? 'tracker' : tab;
  const rejection = c.steps.find((s) => s.decision === 'REJECTED');

  const run = (a: Action) => {
    if (a.key === 'reject') {
      setRejecting(true);
      return;
    }
    setNotice(`${a.label}: would call ${a.api}, then refetch the contract and tracker.`);
  };

  const tabs: [Tab, string][] = [
    ['tracker', 'Tracker'],
    ['details', 'Details'],
    ['documents', `Documents (${docs.length})`],
    ...(showAudit ? [['audit', 'Audit trail'] as [Tab, string]] : []),
  ];

  return (
    <div className="stack wf-gap">
      <a href="#" onClick={(e) => { e.preventDefault(); onBack(); }}>← Contracts</a>

      <div className="row wf-align-start">
        <div className="stack-tight">
          <h2>{c.number} · {c.title}</h2>
          <span className="muted">
            {c.kind} · {c.supplier} · <span className="num">{money(c.value)}</span> · Owner: {owner.name} · Round {c.round}
          </span>
        </div>
        <span className="spacer" />
        <StatusPill status={c.status} />
      </div>

      {c.status === 'REJECTED' && rejection ? (
        <div className="wf-banner wf-banner-danger" role="alert">
          <strong>Rejected by {STEP_LABEL[rejection.step]} ({rejection.by}) on {rejection.at}</strong>
          <span>{rejection.comment}</span>
        </div>
      ) : null}

      <div className="action-bar stack">
        <div className="row">
          <span className="wf-eyebrow">Action bar</span>
          <span className="spacer" />
          {c.waitingDays !== null ? (
            <span className="muted">With {withText(c)} · waiting <Waiting days={c.waitingDays} /></span>
          ) : null}
        </div>
        {actions.length > 0 ? (
          <div className="row wrap">
            {actions.map((a) => (
              <button key={a.key} type="button" className={`btn btn-${a.variant}`} disabled={a.disabled} onClick={() => run(a)}>
                {a.label}
              </button>
            ))}
            {actions.filter((a) => a.disabled && a.reason).map((a) => (
              <span key={`${a.key}-reason`} className="subtle">{a.reason}</span>
            ))}
          </div>
        ) : (
          <span className="muted">{contextLine(user, c)}</span>
        )}
      </div>

      {rejecting ? (
        <div className="card wf-dialog" role="dialog" aria-label="Reject contract">
          <strong>Reject the {STEP_LABEL[user.role as StepName]} step for {c.number}</strong>
          <p className="muted">The contract becomes Rejected and returns to {owner.name}, who will see your reason.</p>
          <Field label="Reason (required)">
            <textarea className="input wf-textarea" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="What needs to change?" />
          </Field>
          <div className="row">
            <span className="spacer" />
            <button type="button" className="btn btn-ghost" onClick={() => { setRejecting(false); setReason(''); }}>Cancel</button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={reason.trim().length === 0}
              onClick={() => {
                setNotice(`Reject: would call POST /api/contracts/${c.number}/reject with { "comment": "${reason.trim()}" }.`);
                setRejecting(false);
                setReason('');
              }}
            >
              Reject contract
            </button>
          </div>
        </div>
      ) : null}

      {notice ? <div className="wf-banner wf-banner-info" role="status">{notice}</div> : null}

      <div className="row" role="tablist">
        {tabs.map(([key, label]) => (
          <Chip key={key} active={activeTab === key} onClick={() => setTab(key)}>{label}</Chip>
        ))}
      </div>

      {activeTab === 'tracker' ? (
        <div className="stack wf-gap">
          <Stepper c={c} />
          {c.steps.length > 0 ? (
            <div className="stack">
              <span className="subtle">Current round ({c.round})</span>
              <StepTable steps={c.steps} />
            </div>
          ) : (
            <p className="muted">Not submitted yet, so there are no approval steps.</p>
          )}
          {c.history.length > 0 ? (
            <div className="stack">
              <a href="#" onClick={(e) => { e.preventDefault(); setShowHistory(!showHistory); }}>
                {showHistory ? '▾' : '▸'} Earlier rounds (1)
              </a>
              {showHistory ? (
                <>
                  <span className="subtle">Round 1</span>
                  <StepTable steps={c.history} />
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'details' ? (
        <dl className="wf-details">
          {([
            ['Contract type', c.type],
            ['Kind', c.kind],
            ['Supplier', c.supplier],
            ['Value (USD)', money(c.value)],
            ['Start date', c.start],
            ['End date', c.end],
            ['Notice days', String(c.noticeDays)],
            ['Auto-renew', c.autoRenew ? 'Yes' : 'No'],
            ['Executed at', c.executedAt ?? '—'],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
      ) : null}

      {activeTab === 'documents' ? (
        <div className="stack wf-gap">
          {isOwner(user, c) && c.status === 'DRAFT' ? (
            <div className="row wrap">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setNotice(`Upload: would call POST /api/contracts/${c.number}/documents (multipart, access ${access}).`)}
              >
                Upload new version
              </button>
              <span className="subtle">Access</span>
              {(['ALL', 'LEGAL', 'FINANCE'] as const).map((a) => (
                <Chip key={a} active={access === a} onClick={() => setAccess(a)}>
                  {a === 'ALL' ? 'All' : `${a[0]}${a.slice(1).toLowerCase()}`}
                </Chip>
              ))}
              <span className="subtle">PDF, DOC, DOCX</span>
            </div>
          ) : null}
          {docs.length > 0 ? (
            <div className="card wf-table-card">
              <table className="table">
                <thead><tr><th>Version</th><th>File</th><th>Access</th><th>Status</th><th>Uploaded</th><th /></tr></thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.version} className={d.current ? undefined : 'wf-muted-row'}>
                      <td>v{d.version}</td>
                      <td>{d.file}</td>
                      <td>{d.access === 'ALL' ? 'All' : `${d.access[0]}${d.access.slice(1).toLowerCase()} only`}</td>
                      <td>{d.current ? <span className="pill pill-approved">Current</span> : <span className="subtle">Superseded</span>}</td>
                      <td>{d.by} · {d.at}</td>
                      <td>
                        <a href="#" onClick={(e) => { e.preventDefault(); setNotice(`Download: GET /api/documents/{doc_id}/download for v${d.version}.`); }}>
                          Download
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">No documents yet. Upload the contract document before submitting.</p>
          )}
        </div>
      ) : null}

      {activeTab === 'audit' ? <AuditTable entries={AUDIT.filter((a) => a.contract === c.number)} /> : null}
    </div>
  );
}

// ---------- My approvals ----------

export function ApprovalsScreen({ user, onOpen }: { user: User; onOpen: (id: string) => void }) {
  const queue = CONTRACTS.filter((c) => holdsStep(user, c)).sort((a, b) => (b.waitingDays ?? 0) - (a.waitingDays ?? 0));
  const ready = user.role === 'PROCUREMENT' ? CONTRACTS.filter((c) => c.status === 'APPROVED') : [];
  return (
    <div className="stack wf-gap">
      <div className="row">
        <h2>My approvals</h2>
        <span className="wf-count">{queue.length}</span>
      </div>
      {queue.length > 0 ? (
        <div className="card wf-table-card">
          <table className="table">
            <thead><tr><th>Number</th><th>Title</th><th>Supplier</th><th>Step</th><th className="wf-right">Round</th><th className="wf-right">Waiting</th></tr></thead>
            <tbody>
              {queue.map((c) => (
                <tr key={c.id} {...rowProps(() => onOpen(c.id))}>
                  <td><a>{c.number}</a></td>
                  <td>{c.title}</td>
                  <td>{c.supplier}</td>
                  <td>{STEP_LABEL[user.role as StepName]}</td>
                  <td className="wf-right">{c.round}</td>
                  <td className="wf-right"><Waiting days={c.waitingDays} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">You're all caught up.</p>
      )}
      {ready.length > 0 ? (
        <div className="stack">
          <h3>Ready to execute</h3>
          <div className="card wf-table-card">
            <table className="table">
              <thead><tr><th>Number</th><th>Title</th><th>Supplier</th><th className="wf-right">Value</th><th>Status</th></tr></thead>
              <tbody>
                {ready.map((c) => (
                  <tr key={c.id} {...rowProps(() => onOpen(c.id))}>
                    <td><a>{c.number}</a></td>
                    <td>{c.title}</td>
                    <td>{c.supplier}</td>
                    <td className="wf-right num">{money(c.value)}</td>
                    <td><StatusPill status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ---------- New contract ----------

export function NewContractScreen({ onSave, onCancel }: { onSave: () => void; onCancel: () => void }) {
  const [kind, setKind] = useState<'STANDALONE' | 'MASTER'>('STANDALONE');
  const [supplier, setSupplier] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState('Services');
  const [value, setValue] = useState('');
  const [ceiling, setCeiling] = useState('');
  const [start, setStart] = useState('2027-01-01');
  const [end, setEnd] = useState('2026-12-31');
  const [notice, setNotice] = useState('30');
  const [autoRenew, setAutoRenew] = useState(false);
  const dateError = start && end && end < start ? 'End date must be on or after the start date' : undefined;
  const missing = !supplier || !title.trim() || !value;

  return (
    <div className="stack wf-gap wf-form">
      <h2>New contract</h2>
      <Field label="Kind">
        <div className="row">
          <Chip active={kind === 'STANDALONE'} onClick={() => setKind('STANDALONE')}>Standalone</Chip>
          <Chip active={kind === 'MASTER'} onClick={() => setKind('MASTER')}>Master</Chip>
        </div>
      </Field>
      <div className="wf-form-grid">
        <Field label="Supplier (GET /api/suppliers)">
          <select className="input" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
            <option value="">Choose a supplier</option>
            {['Acme Cloud', 'BrightAds', 'CleanCorp', 'Insight Co', 'ShipFast'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Contract type">
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            {['Services', 'Goods', 'Software', 'Consulting'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Title (max 200)">
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Cloud hosting MSA" />
      </Field>
      <div className="wf-form-grid">
        <Field label="Value (USD)">
          <input className="input" type="number" min={0} value={value} onChange={(e) => setValue(e.target.value)} placeholder="0.00" />
        </Field>
        {kind === 'MASTER' ? (
          <Field label="Value ceiling (USD, master only)">
            <input className="input" type="number" min={0} value={ceiling} onChange={(e) => setCeiling(e.target.value)} placeholder="Optional" />
          </Field>
        ) : <div />}
        <Field label="Start date">
          <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="End date" error={dateError}>
          <input className="input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} aria-invalid={Boolean(dateError)} />
        </Field>
        <Field label="Notice days (0–3650)">
          <input className="input" type="number" min={0} max={3650} value={notice} onChange={(e) => setNotice(e.target.value)} />
        </Field>
        <Field label="Renewal">
          <label className="row muted wf-check">
            <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)} /> Auto-renew
          </label>
        </Field>
      </div>
      <div className="row">
        <span className="spacer" />
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn btn-primary" disabled={missing || Boolean(dateError)} onClick={onSave}>Save draft</button>
      </div>
      <p className="subtle">Save stays disabled until required fields are filled and the dates are in order. The end date starts invalid here to show the inline error.</p>
    </div>
  );
}

// ---------- Audit log ----------

export function AuditScreen({ onOpenNumber }: { onOpenNumber: (n: string) => void }) {
  const [result, setResult] = useState('ALL');
  const [num, setNum] = useState('');
  const rows = AUDIT.filter((a) => result === 'ALL' || a.result === result)
    .filter((a) => !num || a.contract.toLowerCase().includes(num.toLowerCase()));
  return (
    <div className="stack wf-gap">
      <h2>Audit log</h2>
      <div className="row wrap">
        <input className="input" type="date" aria-label="From" />
        <input className="input" type="date" aria-label="To" />
        <select className="input" value={result} onChange={(e) => setResult(e.target.value)} aria-label="Result">
          <option value="ALL">All results</option>
          <option value="ALLOWED">Allowed</option>
          <option value="DENIED">Denied</option>
        </select>
        <input className="input" value={num} onChange={(e) => setNum(e.target.value)} placeholder="Contract number" />
      </div>
      <AuditTable entries={rows} onOpenNumber={onOpenNumber} />
      <div className="row">
        <span className="subtle">Newest first · 50 per page · read-only, no export in v1</span>
        <span className="spacer" />
        <button type="button" className="btn btn-ghost" disabled>‹ Prev</button>
        <button type="button" className="btn btn-ghost" disabled>Next ›</button>
      </div>
    </div>
  );
}
