// Pure permission rules from UX design section 4.2. The server enforces every rule; these only
// decide what the UI offers, so a hidden button never replaces a server check.
import { REVIEWER_ROLES } from './auth/roles';
import type { ContractStatus, Holder, User } from './type';

interface HeldContract {
  status: ContractStatus;
  with: Holder[];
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

export function needsYou(user: User, contract: HeldContract): boolean {
  return canDecide(user, contract) || canExecute(user, contract);
}
