import { createContext } from 'react';
import type { PendingApproval } from '../type';

export interface PendingApprovalsState {
  pending: PendingApproval[] | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export const PendingApprovalsContext = createContext<PendingApprovalsState | null>(null);
