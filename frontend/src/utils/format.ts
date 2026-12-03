import type { ApprovalStepName, ContractKind } from '../type';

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

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}
