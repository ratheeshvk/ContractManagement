import { useState } from 'react';
import { ConfirmDialog } from '../ConfirmDialog';

export interface RejectDialogProps {
  open: boolean;
  stepLabel: string;
  contractNumber: string;
  ownerName: string;
  onConfirm: (comment: string) => Promise<void>;
  onCancel: () => void;
}

export function RejectDialog({ open, stepLabel, contractNumber, ownerName, onConfirm, onCancel }: RejectDialogProps) {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();

  return (
    <ConfirmDialog
      open={open}
      title={`Reject the ${stepLabel} step for ${contractNumber}`}
      confirmLabel="Reject contract"
      tone="danger"
      confirmDisabled={trimmed === ''}
      onCancel={onCancel}
      onConfirm={() => onConfirm(trimmed)}
    >
      <p>
        The contract becomes Rejected and returns to {ownerName}, who will see your reason.
      </p>
      <div className="field">
        <label htmlFor="reject-reason">Reason (required)</label>
        <textarea
          id="reject-reason"
          className="input"
          rows={3}
          data-autofocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </ConfirmDialog>
  );
}
