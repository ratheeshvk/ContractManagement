// Pure permission rules from UX design section 4.2. The server enforces every rule; these only
// decide what the UI offers, so a hidden button never replaces a server check.
import { REVIEWER_ROLES } from './auth/roles';
import type { ContractStatus, Holder, Person, User } from './type';

interface OwnedContract {
  status: ContractStatus;
  owner: Person;
  round: number;
}

interface HeldContract {
  status: ContractStatus;
  with: Holder[];
}

export function isOwner(user: User, contract: { owner: Person }): boolean {
  return user.role === 'REQUESTER' && contract.owner.id === user.id;
}

function ownsDraft(user: User, contract: OwnedContract): boolean {
  return isOwner(user, contract) && contract.status === 'DRAFT';
}

export function canEdit(user: User, contract: OwnedContract): boolean {
  return ownsDraft(user, contract);
}

export function canUpload(user: User, contract: OwnedContract): boolean {
  return ownsDraft(user, contract);
}

/** Only a Draft that was never submitted can be deleted. */
export function canDelete(user: User, contract: OwnedContract): boolean {
  return ownsDraft(user, contract) && contract.round === 0;
}

export interface SubmitPermission {
  show: boolean;
  /** Set when the button is shown but disabled. */
  reason: string | null;
}

export function canSubmit(user: User, contract: OwnedContract, hasCurrentDocument: boolean): SubmitPermission {
  if (!ownsDraft(user, contract)) return { show: false, reason: null };
  return { show: true, reason: hasCurrentDocument ? null : 'Upload a contract document first' };
}

/** The pending step the user holds: same role, and assigned to nobody or to them by name. */
export function heldStep(user: User, contract: HeldContract): Holder | undefined {
  if (!REVIEWER_ROLES.includes(user.role)) return undefined;
  return contract.with.find((h) => h.role === user.role && (!h.user || h.user === user.name));
}

export function canDecide(user: User, contract: HeldContract): boolean {
  return heldStep(user, contract) !== undefined;
}

export function canExecute(user: User, contract: { status: ContractStatus }): boolean {
  return user.role === 'PROCUREMENT' && contract.status === 'APPROVED';
}

export function canRevise(user: User, contract: OwnedContract): boolean {
  return isOwner(user, contract) && contract.status === 'REJECTED';
}

export function canSeeAudit(user: User, contract: { owner: Person }): boolean {
  return user.role === 'AUDITOR' || isOwner(user, contract);
}

export function needsYou(user: User, contract: HeldContract): boolean {
  return canDecide(user, contract) || canExecute(user, contract);
}
