import type { ApprovalStepName, ContractKind, ContractStatus } from '../type';

export const STATUS_SHORT: Record<ContractStatus, string> = {
  DRAFT: 'Draft',
  PROCUREMENT_REVIEW: 'Proc. review',
  LEGAL_FINANCE_REVIEW: 'L&F review',
  APPROVED: 'Approved',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
};

/** "84000.00" → "$84,000"; cents are kept only when present ("$1,250.50"). */
export function formatUsd(value: string | number): string {
  const n = Number(value);
  const cents = !Number.isInteger(n);
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

export const STEP_LABEL: Record<ApprovalStepName, string> = {
  PROCUREMENT: 'Procurement',
  LEGAL: 'Legal',
  FINANCE: 'Finance',
};

export const KIND_LABEL: Record<ContractKind, string> = {
  STANDALONE: 'Standalone',
  MASTER: 'Master',
  CHILD: 'Child SOW',
};

/** "just now", "5m ago", "3h ago", "2d ago", then the date for anything older than a week. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}

/** "2026-11-28T14:03:00Z" → "28 Nov 2026". Date-only strings are read as local dates. */
export function formatDate(iso: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "2026-11-27T10:12:00Z" → "27 Nov 10:12" in local time. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day} ${time}`;
}
