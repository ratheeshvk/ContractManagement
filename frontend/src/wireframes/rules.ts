import {
  REVIEWERS,
  ROLE_LABEL,
  STATUS_LABEL,
  STEP_LABEL,
  USERS,
  type Contract,
  type Doc,
  type Role,
  type Screen,
  type Step,
  type StepName,
  type User,
} from './data';

export function userById(id: string): User {
  return USERS.find((u) => u.id === id) ?? USERS[0];
}

export function canSee(u: User, c: Contract): boolean {
  return u.role !== 'REQUESTER' || c.ownerId === u.id;
}

export function isOwner(u: User, c: Contract): boolean {
  return u.role === 'REQUESTER' && c.ownerId === u.id;
}

export function pendingSteps(c: Contract): Step[] {
  return c.steps.filter((s) => s.decision === 'PENDING');
}

export function holdsStep(u: User, c: Contract): boolean {
  return REVIEWERS.includes(u.role) && pendingSteps(c).some((s) => s.step === u.role);
}

export function canSeeAuditTab(u: User, c: Contract): boolean {
  return u.role === 'AUDITOR' || isOwner(u, c);
}

export function visibleDocs(u: User, c: Contract): Doc[] {
  return c.docs.filter((d) => d.access === 'ALL' || d.access === u.role);
}

export function money(n: number): string {
  return `$${n.toLocaleString('en-US')}`;
}

export function withText(c: Contract): string {
  const p = pendingSteps(c);
  return p.length === 0 ? '—' : p.map((s) => STEP_LABEL[s.step]).join(', ');
}

export function needsYou(u: User, c: Contract): boolean {
  return holdsStep(u, c) || (u.role === 'PROCUREMENT' && c.status === 'APPROVED');
}

export interface Action {
  key: string;
  label: string;
  variant: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  reason?: string;
  api: string;
}

export function actionsFor(u: User, c: Contract): Action[] {
  const out: Action[] = [];
  const base = `/api/contracts/${c.number}`;
  if (isOwner(u, c) && c.status === 'DRAFT') {
    const hasDoc = c.docs.some((d) => d.current);
    out.push({
      key: 'submit', label: 'Submit for approval', variant: 'primary', disabled: !hasDoc,
      reason: hasDoc ? undefined : 'Upload a contract document first', api: `POST ${base}/submit`,
    });
    out.push({ key: 'edit', label: 'Edit', variant: 'secondary', api: `PUT ${base}` });
    out.push({ key: 'upload', label: 'Upload document', variant: 'secondary', api: `POST ${base}/documents` });
    if (c.round === 0) out.push({ key: 'delete', label: 'Delete draft', variant: 'danger', api: `DELETE ${base}` });
  }
  if (isOwner(u, c) && c.status === 'REJECTED') {
    out.push({
      key: 'revise', label: 'Revise', variant: 'primary', disabled: true,
      reason: 'Available once US-06 (revise) ships', api: `POST ${base}/revise`,
    });
  }
  if (holdsStep(u, c)) {
    out.push({ key: 'approve', label: `Approve ${STEP_LABEL[u.role as StepName]} step`, variant: 'primary', api: `POST ${base}/approve` });
    out.push({ key: 'reject', label: 'Reject…', variant: 'secondary', api: `POST ${base}/reject` });
  }
  if (u.role === 'PROCUREMENT' && c.status === 'APPROVED') {
    out.push({ key: 'execute', label: 'Mark Executed', variant: 'primary', api: `POST ${base}/execute` });
  }
  return out;
}

export function contextLine(u: User, c: Contract): string {
  if (u.role === 'AUDITOR') return 'Read-only: Auditors can view but not change contracts.';
  if (c.status === 'ACTIVE') return `Active since ${c.executedAt}.`;
  if (c.status === 'APPROVED') return 'Approved. Waiting for Procurement to mark it Executed.';
  if (c.status === 'REJECTED') return 'Rejected. Waiting for the owner to revise and resubmit.';
  if (c.status === 'DRAFT') return 'Draft. The owner is still preparing it.';
  if (REVIEWERS.includes(u.role)) {
    const mine = c.steps.find((s) => s.step === u.role);
    if (mine && mine.decision !== 'PENDING') {
      return `You ${mine.decision.toLowerCase()} on ${mine.at}. Waiting on ${withText(c)}.`;
    }
    if (!mine && c.status === 'PROCUREMENT_REVIEW') {
      return `Not with ${ROLE_LABEL[u.role]} yet. It reaches you after Procurement approves.`;
    }
  }
  return `With ${withText(c)} · waiting ${c.waitingDays ?? 0} days.`;
}

export function traceRules(u: User, c: Contract): [string, boolean, string][] {
  const owner = isOwner(u, c);
  const role = ROLE_LABEL[u.role];
  const status = STATUS_LABEL[c.status];
  const draftReason = u.role !== 'REQUESTER'
    ? `${role} users never edit contracts`
    : !owner ? 'Not the owner'
    : c.status !== 'DRAFT' ? `Status is ${status}, not Draft` : '';
  const ownsDraft = owner && c.status === 'DRAFT';
  const hasDoc = c.docs.some((d) => d.current);

  let decide: [boolean, string];
  if (!REVIEWERS.includes(u.role)) decide = [false, `${role} users never approve`];
  else {
    const mine = c.steps.find((s) => s.step === u.role);
    if (mine?.decision === 'PENDING') decide = [true, `${role} step is pending in round ${c.round}`];
    else if (mine) decide = [false, `${role} step already ${mine.decision.toLowerCase()}`];
    else decide = [false, `No ${role} step in the current round`];
  }

  const execute: [boolean, string] = u.role !== 'PROCUREMENT'
    ? [false, 'Only Procurement executes']
    : c.status !== 'APPROVED' ? [false, `Status is ${status}, not Approved`] : [true, 'Procurement and status Approved'];

  const audit = canSeeAuditTab(u, c);
  return [
    ['Edit / Upload', ownsDraft, ownsDraft ? 'Owner of a Draft' : draftReason],
    ['Submit', ownsDraft, ownsDraft ? (hasDoc ? 'Owner of a Draft with a current document' : 'Shown disabled: no current document') : draftReason],
    ['Delete', ownsDraft && c.round === 0, ownsDraft ? (c.round === 0 ? 'Never submitted' : 'Was submitted before') : draftReason],
    ['Approve / Reject', decide[0], decide[1]],
    ['Mark Executed', execute[0], execute[1]],
    ['Revise', owner && c.status === 'REJECTED', owner && c.status === 'REJECTED' ? 'Shown disabled until US-06' : 'Owner of a Rejected contract only'],
    ['Audit trail tab', audit, audit ? (u.role === 'AUDITOR' ? 'Auditor' : 'Owner') : 'Owner or Auditor only (403/404)'],
  ];
}

export function screensFor(r: Role): Screen[] {
  const s: Screen[] = ['login', 'contracts', 'detail'];
  if (r === 'REQUESTER') s.push('new');
  if (REVIEWERS.includes(r)) s.push('approvals');
  if (r === 'AUDITOR') s.push('audit');
  return s;
}

export function landing(r: Role): Screen {
  if (r === 'REQUESTER') return 'contracts';
  if (r === 'AUDITOR') return 'audit';
  return 'approvals';
}
