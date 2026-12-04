import { useState } from 'react';
import * as api from '../../api';
import { useAuth } from '../../auth/useAuth';
import { canExecute } from '../../permissions';
import type { ContractStatus } from '../../type';
import { ConfirmDialog } from '../ConfirmDialog';
import { useToast } from '../useToast';

export interface ExecuteButtonProps {
  contract: { id: string; contract_number: string; status: ContractStatus };
  onExecuted: () => void;
}

/**
 * Marks an Approved contract Executed straight from a list row. Renders nothing for anyone else.
 * Events are stopped here because rows are clickable, and React bubbles events out of the portalled
 * dialog to the row too.
 */
export function ExecuteButton({ contract, onExecuted }: ExecuteButtonProps) {
  const { user } = useAuth();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);

  if (!user || !canExecute(user, contract)) return null;

  async function execute() {
    try {
      await api.executeContract(contract.id);
      toast.success(`${contract.contract_number} marked Executed`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not mark the contract Executed.');
    }
    setConfirming(false);
    onExecuted();
  }

  return (
    <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        aria-label={`Execute ${contract.contract_number}`}
        onClick={() => setConfirming(true)}
      >
        Execute
      </button>
      <ConfirmDialog
        open={confirming}
        title={`Mark ${contract.contract_number} Executed?`}
        confirmLabel="Mark Executed"
        onCancel={() => setConfirming(false)}
        onConfirm={execute}
      >
        <p>All approvals are done. The contract becomes Active from today.</p>
      </ConfirmDialog>
    </span>
  );
}
