import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteContract } from '../../api';
import type { ContractDetail } from '../../type';
import { ConfirmDialog } from '../ConfirmDialog';
import { useToast } from '../useToast';

export function DeleteDraftButton({ contract }: { contract: ContractDetail }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);

  async function confirm() {
    try {
      await deleteContract(contract.id);
      setOpen(false);
      toast.success('Draft deleted');
      navigate('/contracts');
    } catch (err) {
      setOpen(false);
      toast.error(err instanceof Error ? err.message : 'Unable to delete draft.');
    }
  }

  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
        Delete draft
      </button>
      <ConfirmDialog
        open={open}
        title={`Delete draft ${contract.contract_number}?`}
        confirmLabel="Delete draft"
        tone="danger"
        onCancel={() => setOpen(false)}
        onConfirm={confirm}
      >
        <p>The draft and its documents are removed. This cannot be undone.</p>
      </ConfirmDialog>
    </>
  );
}
