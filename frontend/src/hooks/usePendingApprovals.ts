import { useContext } from 'react';
import { PendingApprovalsContext } from './pendingApprovalsContext';

export function usePendingApprovals() {
  const state = useContext(PendingApprovalsContext);
  if (!state) {
    throw new Error('usePendingApprovals must be used within PendingApprovalsProvider.');
  }
  return state;
}
