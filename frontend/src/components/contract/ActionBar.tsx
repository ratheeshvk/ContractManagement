import { useState, type ReactNode, type Ref } from 'react';
import * as api from '../../api';
import { ApiError } from '../../api';
import { canDecide, canExecute, canRevise, heldStep } from '../../permissions';
import type { ContractDetail, Tracker, User } from '../../type';
import { STEP_LABEL } from '../../utils/format';
import { ConfirmDialog } from '../ConfirmDialog';
import { useToast } from '../useToast';
import { WaitingDays } from '../WaitingDays';
import { contextMessage, withSteps } from './actionMessage';
import { RejectDialog } from './RejectDialog';

export interface ActionBarProps {
  user: User;
  contract: ContractDetail;
  tracker: Tracker | null;
  /** Owner buttons for a Draft (submit, edit, delete), rendered in place of a context message. */
  ownerActions?: ReactNode;
  refresh: () => Promise<void>;
  /** Called on a 409: the contract changed underneath us. */
  onConflict: () => void;
  ref?: Ref<HTMLDivElement>;
}

type Pending = 'approve' | 'reject' | 'execute' | 'revise' | null;

export function ActionBar({ user, contract, tracker, ownerActions, refresh, onConflict, ref }: ActionBarProps) {
  const toast = useToast();
  const [pending, setPending] = useState<Pending>(null);

  const held = tracker ? heldStep(user, tracker) : undefined;
  const decide = tracker ? canDecide(user, tracker) : false;
  const execute = canExecute(user, contract);
  const revise = canRevise(user, contract);
  const stepLabel = held ? STEP_LABEL[held.step] : '';

  async function run(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      setPending(null);
      toast.success(success);
    } catch (err) {
      setPending(null);
      if (err instanceof ApiError && err.status === 409) {
        onConflict();
      } else {
        toast.error(err instanceof Error ? err.message : 'Something went wrong.');
      }
    }
    await refresh().catch(() => {});
  }

  const message = contextMessage(user, contract, tracker);
  const showWith = (tracker?.with.length ?? 0) > 0 && !message?.startsWith('With ');

  return (
    <div ref={ref} tabIndex={-1} className="action-bar row wrap" aria-label="Actions" role="region">
      {decide && (
        <>
          <button type="button" className="btn btn-primary" onClick={() => setPending('approve')}>
            Approve {stepLabel} step
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setPending('reject')}>
            Reject…
          </button>
        </>
      )}
      {execute && (
        <button type="button" className="btn btn-primary" onClick={() => setPending('execute')}>
          Mark Executed
        </button>
      )}
      {revise && (
        <button type="button" className="btn btn-primary" onClick={() => setPending('revise')}>
          Revise
        </button>
      )}
      {ownerActions}
      {!decide && !execute && message && <span className="muted">{message}</span>}
      <span className="spacer" />
      {showWith && tracker && (
        <span className="muted">
          With: <strong>{withSteps(tracker)}</strong> · waiting <WaitingDays days={tracker.waiting_days} />
        </span>
      )}

      <ConfirmDialog
        open={pending === 'approve'}
        title={`Approve the ${stepLabel} step for ${contract.contract_number}?`}
        confirmLabel={`Approve ${stepLabel} step`}
        onCancel={() => setPending(null)}
        onConfirm={() => run(() => api.approveContract(contract.id), `${stepLabel} step approved`)}
      />
      {pending === 'reject' && (
        <RejectDialog
          open
          stepLabel={stepLabel}
          contractNumber={contract.contract_number}
          ownerName={contract.owner.name}
          onCancel={() => setPending(null)}
          onConfirm={(comment) => run(() => api.rejectContract(contract.id, comment), `${stepLabel} step rejected`)}
        />
      )}
      <ConfirmDialog
        open={pending === 'execute'}
        title={`Mark ${contract.contract_number} Executed?`}
        confirmLabel="Mark Executed"
        onCancel={() => setPending(null)}
        onConfirm={() => run(() => api.executeContract(contract.id), 'Contract marked Executed')}
      >
        <p>The contract becomes Active from today.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={pending === 'revise'}
        title={`Revise ${contract.contract_number}?`}
        confirmLabel="Revise"
        onCancel={() => setPending(null)}
        onConfirm={() => run(() => api.reviseContract(contract.id), 'Contract returned to Draft')}
      >
        <p>It returns to Draft so you can edit it, upload a new document and submit it again.</p>
      </ConfirmDialog>
    </div>
  );
}
