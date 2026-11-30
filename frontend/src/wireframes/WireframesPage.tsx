import { useState } from 'react';
import '../App.css';
import './wireframes.css';
import { StatusPill } from '../components/StatusPill';
import { ThemeToggle } from '../components/ThemeToggle';
import { CONTRACT_STATUSES } from '../type';
import {
  CONTRACTS,
  REVIEWERS,
  ROLE_LABEL,
  SCREEN_APIS,
  SCREEN_LABEL,
  SCREEN_NOTES,
  SCREEN_STORY,
  USERS,
  type Screen,
  type Tab,
} from './data';
import { canSee, holdsStep, landing, money, screensFor, traceRules, userById } from './rules';
import { ApprovalsScreen, AuditScreen, ContractsScreen, DetailScreen, LoginScreen, NewContractScreen } from './screens';

const TIPS: string[] = [
  'View as Requester (Arun), open NS-1001: Submit is disabled until a document exists.',
  'View as Legal, open NS-1003: Approve / Reject are live; Reject needs a reason.',
  'View as Finance, open NS-1003: Finance already approved, so there are no buttons, only a status line.',
  'View as Legal, open NS-1003 Documents: the Legal-only v1 appears. As Finance it is hidden.',
  'View as Procurement, open NS-1004: Mark Executed is the only action.',
  'View as Neha, open NS-1002 (Arun\'s): you get "Contract not found" (404).',
];

const MATRIX: [string, string, string, string, string, string][] = [
  ['Create / edit / upload / delete draft', 'Owner, Draft', '—', '—', '—', '—'],
  ['Submit', 'Owner, Draft + doc', '—', '—', '—', '—'],
  ['Approve / reject', '—', 'Procurement step', 'Legal step', 'Finance step', '—'],
  ['Mark Executed', '—', 'Approved', '—', '—', '—'],
  ['Audit trail tab', 'Owner', '—', '—', '—', 'All'],
  ['Audit log page', '—', '—', '—', '—', 'Yes'],
];

export default function WireframesPage() {
  const [userId, setUserId] = useState('u-ravi');
  const [screen, setScreen] = useState<Screen>('detail');
  const [contractId, setContractId] = useState('c3');
  const [tab, setTab] = useState<Tab>('tracker');
  const [notice, setNotice] = useState<string | null>(null);

  const user = userById(userId);
  const contract = CONTRACTS.find((c) => c.id === contractId) ?? CONTRACTS[0];
  const screens = screensFor(user.role);
  const current: Screen = screens.includes(screen) ? screen : landing(user.role);

  const switchUser = (id: string) => {
    const u = userById(id);
    setUserId(id);
    setNotice(null);
    if (!screensFor(u.role).includes(current)) setScreen(landing(u.role));
  };
  const openContract = (id: string) => {
    setContractId(id);
    setTab('tracker');
    setNotice(null);
    setScreen('detail');
  };
  const go = (s: Screen) => {
    setNotice(null);
    setScreen(s);
  };

  const route = current === 'detail' ? `/contracts/${contract.number}`
    : current === 'new' ? '/contracts/new'
    : current === 'login' ? '/login'
    : `/${current}`;
  const pendingCount = CONTRACTS.filter((c) => holdsStep(user, c)).length;
  const nav: [Screen, string][] = [['contracts', 'Contracts']];
  if (REVIEWERS.includes(user.role)) nav.push(['approvals', 'My approvals']);
  if (user.role === 'AUDITOR') nav.push(['audit', 'Audit log']);

  return (
    <div className="wf-page">
      <header className="wf-header">
        <div className="stack-tight">
          <h1>Northstar CLM · interactive wireframes</h1>
          <span className="muted">
            Mock data and the real theme. Switch role and screen to see what each user sees. Specs: docs/05-ux-design.md and docs/06-ui-user-stories.md.
          </span>
        </div>
        <span className="spacer" />
        <a className="btn btn-ghost" href="/">Theme page</a>
        <ThemeToggle />
      </header>

      <section className="card wf-controls">
        <div className="wf-control-row">
          <span className="wf-eyebrow">View as</span>
          <div className="row wrap">
            {USERS.map((u) => (
              <button key={u.id} type="button" className={`wf-chip${u.id === userId ? ' active' : ''}`} aria-pressed={u.id === userId} onClick={() => switchUser(u.id)}>
                {u.name.split(' ')[0]} · {ROLE_LABEL[u.role]}
              </button>
            ))}
          </div>
        </div>
        <div className="wf-control-row">
          <span className="wf-eyebrow">Screen</span>
          <div className="row wrap">
            {screens.map((s) => (
              <button key={s} type="button" className={`wf-chip${s === current ? ' active' : ''}`} aria-pressed={s === current} onClick={() => go(s)}>
                {SCREEN_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
        {current === 'detail' ? (
          <div className="wf-control-row">
            <span className="wf-eyebrow">Contract</span>
            <select className="input" value={contractId} onChange={(e) => openContract(e.target.value)}>
              {CONTRACTS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.number} · {c.title}{canSee(user, c) ? '' : ' (not visible to this user)'}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </section>

      <div className="wf-layout">
        <div className="wf-browser">
          <div className="wf-browser-bar">
            <span className="wf-dots"><i /><i /><i /></span>
            <span className="wf-url">localhost:5173{route}</span>
          </div>
          {current === 'login' ? (
            <div className="wf-login-wrap"><LoginScreen onPick={(id) => { const u = userById(id); setUserId(id); go(landing(u.role)); }} /></div>
          ) : (
            <div className="wf-shell">
              <aside className="sidebar">
                <div className="brand"><span className="brand-mark">N</span>Northstar CLM</div>
                <nav className="nav">
                  {nav.map(([s, label]) => (
                    <a
                      key={s}
                      href="#"
                      className={`nav-item${current === s || (s === 'contracts' && (current === 'detail' || current === 'new')) ? ' active' : ''}`}
                      onClick={(e) => { e.preventDefault(); go(s); }}
                    >
                      {label}
                      {s === 'approvals' && pendingCount > 0 ? <span className="nav-badge">{pendingCount}</span> : null}
                    </a>
                  ))}
                </nav>
              </aside>
              <div className="main">
                <div className="topbar">
                  <span className="muted">{SCREEN_LABEL[current]}</span>
                  <span className="spacer" />
                  <span className="user-chip">{user.name} · {ROLE_LABEL[user.role]}</span>
                  <a href="#" className="subtle" onClick={(e) => { e.preventDefault(); go('login'); }}>Sign out</a>
                </div>
                <div className="content wf-content">
                  {current === 'contracts' ? <ContractsScreen user={user} onOpen={openContract} onNew={() => go('new')} /> : null}
                  {current === 'detail' ? (
                    <DetailScreen user={user} c={contract} tab={tab} setTab={setTab} onBack={() => go('contracts')} notice={notice} setNotice={setNotice} />
                  ) : null}
                  {current === 'approvals' ? <ApprovalsScreen user={user} onOpen={openContract} /> : null}
                  {current === 'new' ? <NewContractScreen onSave={() => openContract('c1')} onCancel={() => go('contracts')} /> : null}
                  {current === 'audit' ? (
                    <AuditScreen onOpenNumber={(n) => { const c = CONTRACTS.find((x) => x.number === n); if (c) openContract(c.id); }} />
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="wf-notes">
          <div className="card wf-note">
            <span className="wf-eyebrow">Screen · {SCREEN_STORY[current]}</span>
            <strong>{SCREEN_LABEL[current]}</strong>
            <span className="subtle">APIs</span>
            <ul className="wf-code-list">
              {SCREEN_APIS[current].map((a) => <li key={a}><code>{a}</code></li>)}
            </ul>
            <span className="subtle">Notes</span>
            <ul>
              {SCREEN_NOTES[current].map((n) => <li key={n}>{n}</li>)}
            </ul>
          </div>

          {current === 'detail' && canSee(user, contract) ? (
            <div className="card wf-note">
              <span className="wf-eyebrow">Why this view</span>
              <span className="muted">{user.name} ({ROLE_LABEL[user.role]}) on {contract.number}</span>
              <div className="row"><StatusPill status={contract.status} /><span className="subtle num">{money(contract.value)}</span></div>
              <table className="table wf-rules">
                <tbody>
                  {traceRules(user, contract).map(([action, ok, why]) => (
                    <tr key={action}>
                      <td>{action}</td>
                      <td className={ok ? 'wf-yes' : 'wf-no'}>{ok ? 'Yes' : 'No'}</td>
                      <td className="muted">{why}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="card wf-note">
            <span className="wf-eyebrow">Try this</span>
            <ul>{TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        </aside>
      </div>

      <div className="wf-bottom">
        <section className="card wf-note">
          <span className="wf-eyebrow">Who can change status</span>
          <div className="wf-table-scroll">
            <table className="table">
              <thead>
                <tr><th>Action</th><th>Requester</th><th>Procurement</th><th>Legal</th><th>Finance</th><th>Auditor</th></tr>
              </thead>
              <tbody>
                {MATRIX.map((row) => (
                  <tr key={row[0]}>{row.map((cell, i) => <td key={i} className={cell === '—' ? 'subtle' : undefined}>{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <span className="subtle">Everyone can view contracts they can see and their tracker. Requesters only see their own contracts.</span>
        </section>
        <section className="card wf-note">
          <span className="wf-eyebrow">Status legend</span>
          <div className="row wrap">
            {CONTRACT_STATUSES.map((s) => <StatusPill key={s} status={s} />)}
          </div>
          <span className="subtle">Waiting days: <span className="wf-wait-warn">amber at 3+</span>, <span className="wf-wait-late">red at 7+</span>.</span>
        </section>
      </div>
    </div>
  );
}
