import type { Role } from '../type';

export const ROLE_LABEL: Record<Role, string> = {
  REQUESTER: 'Requester',
  PROCUREMENT: 'Procurement',
  LEGAL: 'Legal',
  FINANCE: 'Finance',
  AUDITOR: 'Auditor',
};

export const REVIEWER_ROLES: Role[] = ['PROCUREMENT', 'LEGAL', 'FINANCE'];

export function homeFor(role: Role): string {
  if (role === 'AUDITOR') return '/audit';
  if (REVIEWER_ROLES.includes(role)) return '/approvals';
  return '/contracts';
}

export interface NavItem {
  to: string;
  label: string;
  roles: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', roles: ['REQUESTER', 'PROCUREMENT', 'LEGAL', 'FINANCE', 'AUDITOR'] },
  { to: '/contracts', label: 'Contracts', roles: ['REQUESTER', 'PROCUREMENT', 'LEGAL', 'FINANCE', 'AUDITOR'] },
  { to: '/approvals', label: 'My approvals', roles: REVIEWER_ROLES },
  { to: '/audit', label: 'Audit log', roles: ['AUDITOR'] },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

/** The login page's user picker. There is no "list users" endpoint; this mirrors the seed data. */
export const SEEDED_USERS: { name: string; email: string; role: Role }[] = [
  { name: 'Arun Kumar', email: 'requester1@northstar.test', role: 'REQUESTER' },
  { name: 'Neha Patel', email: 'requester2@northstar.test', role: 'REQUESTER' },
  { name: 'Dana Lee', email: 'procurement@northstar.test', role: 'PROCUREMENT' },
  { name: 'Ravi Kumar', email: 'legal@northstar.test', role: 'LEGAL' },
  { name: 'Maria Chen', email: 'finance@northstar.test', role: 'FINANCE' },
  { name: 'Sam Wilson', email: 'auditor@northstar.test', role: 'AUDITOR' },
];
