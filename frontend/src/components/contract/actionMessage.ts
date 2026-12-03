import { REVIEWER_ROLES, ROLE_LABEL } from '../../auth/roles';
import { isOwner } from '../../permissions';
import type { ContractDetail, Tracker, User } from '../../type';
import { formatDate, STEP_LABEL } from '../../utils/format';

export function withSteps(tracker: Tracker | null): string {
  return (tracker?.with ?? []).map((h) => STEP_LABEL[h.step]).join(', ');
}

/** The message shown when the user has no action (UX design section 6.3, action bar variants). */
export function contextMessage(user: User, contract: ContractDetail, tracker: Tracker | null): string | null {
  if (user.role === 'AUDITOR') return 'Read-only: Auditors can view but not change contracts.';
  if (contract.status === 'ACTIVE') {
    return contract.executed_at ? `Active since ${formatDate(contract.executed_at)}.` : 'Active.';
  }
  const waitingOn = withSteps(tracker);
  if (REVIEWER_ROLES.includes(user.role)) {
    const mine = tracker?.approvals.find((a) => a.step === user.role);
    if (mine && mine.decision !== 'PENDING') {
      const when = mine.at ? ` on ${formatDate(mine.at)}` : '';
      const tail = waitingOn ? ` Waiting on ${waitingOn}.` : '';
      return `You ${mine.decision.toLowerCase()}${when}.${tail}`;
    }
    if (contract.status === 'PROCUREMENT_REVIEW' && user.role !== 'PROCUREMENT') {
      return `Not with ${ROLE_LABEL[user.role]} yet. It reaches you after Procurement approves.`;
    }
  }
  if (contract.status === 'APPROVED') return 'Approved. Waiting for Procurement to mark it Executed.';
  if (contract.status === 'REJECTED') {
    return isOwner(user, contract) ? null : 'Rejected. Waiting for the owner to revise and resubmit.';
  }
  if (contract.status === 'DRAFT') return isOwner(user, contract) ? null : 'Draft. The owner is still preparing it.';
  const days = tracker?.waiting_days ?? 0;
  return `With ${waitingOn || 'the reviewers'} · waiting ${days} ${days === 1 ? 'day' : 'days'}.`;
}
