export interface HealthStatus {
  status: string;
}

export const CONTRACT_STATUSES = [
  'DRAFT',
  'PROCUREMENT_REVIEW',
  'LEGAL_FINANCE_REVIEW',
  'APPROVED',
  'ACTIVE',
  'REJECTED',
] as const;

export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export type Decision = 'PENDING' | 'APPROVED' | 'REJECTED';
