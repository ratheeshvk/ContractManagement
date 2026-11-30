import type { ContractStatus, Decision } from '../type';

const STATUS: Record<ContractStatus, { label: string; className: string }> = {
  DRAFT: { label: 'Draft', className: 'pill-draft' },
  PROCUREMENT_REVIEW: { label: 'Procurement review', className: 'pill-procurement' },
  LEGAL_FINANCE_REVIEW: { label: 'Legal & Finance review', className: 'pill-legalfin' },
  APPROVED: { label: 'Approved · ready to execute', className: 'pill-approved' },
  ACTIVE: { label: 'Active', className: 'pill-active' },
  REJECTED: { label: 'Rejected', className: 'pill-rejected' },
};

const DECISION: Record<Decision, { label: string; className: string }> = {
  PENDING: { label: 'Pending', className: 'pill-pending' },
  APPROVED: { label: 'Approved', className: 'pill-active' },
  REJECTED: { label: 'Rejected', className: 'pill-rejected' },
};

export function StatusPill({ status }: { status: ContractStatus }) {
  const { label, className } = STATUS[status];
  return <span className={`pill ${className}`}>{label}</span>;
}

export function DecisionPill({ decision }: { decision: Decision }) {
  const { label, className } = DECISION[decision];
  return <span className={`pill ${className}`}>{label}</span>;
}
