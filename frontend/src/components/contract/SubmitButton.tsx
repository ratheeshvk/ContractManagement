import { useEffect, useRef, useState } from 'react';
import * as api from '../../api';
import { ApiError } from '../../api';
import { useAuth } from '../../auth/useAuth';
import type { ContractDetail } from '../../type';

interface SubmitButtonProps {
  contract: ContractDetail;
  hasCurrentDocument: boolean;
  onSubmitted: () => Promise<void> | void;
  onConflictRefresh?: () => Promise<void> | void;
}

export function SubmitButton({
  contract,
  hasCurrentDocument,
  onSubmitted,
  onConflictRefresh,
}: SubmitButtonProps) {
  const { user } = useAuth();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isOwner = Boolean(
    user && user.role === 'REQUESTER' && contract.owner.id === user.id,
  );
  const canShow = isOwner && contract.status === 'DRAFT';

  useEffect(() => {
    if (!confirmOpen) return;
    confirmRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting) {
        setConfirmOpen(false);
        triggerRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmOpen, submitting]);

  if (!canShow) return null;

  async function handleConfirmSubmit() {
    setError('');
    setSubmitting(true);
    try {
      await api.submitContract(contract.id);
      setConfirmOpen(false);
      await onSubmitted();
    } catch (err) {
      setConfirmOpen(false);
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.status === 409 && onConflictRefresh) {
          await onConflictRefresh();
        }
      } else {
        setError('Unable to submit contract for approval.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="row wrap" style={{ gap: 'var(--space-2)' }}>
        <button
          ref={triggerRef}
          type="button"
          className="btn btn-primary"
          disabled={!hasCurrentDocument || submitting}
          title={
            hasCurrentDocument
              ? 'Send this draft to Procurement for review'
              : 'Upload a contract document first'
          }
          onClick={() => {
            setError('');
            setConfirmOpen(true);
          }}
        >
          Submit for approval
        </button>

        {!hasCurrentDocument && (
          <span className="muted" style={{ fontSize: 'var(--text-xs)' }}>
            Upload a contract document first
          </span>
        )}
      </div>

      {error && (
        <div className="notice" role="alert" style={{ marginTop: 'var(--space-2)' }}>
          {error}
        </div>
      )}

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-dialog-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 'var(--space-4)',
            zIndex: 50,
          }}
        >
          <div
            className="card stack"
            style={{
              maxWidth: 440,
              width: '100%',
              padding: 'var(--space-5)',
              gap: 'var(--space-3)',
            }}
          >
            <h2 id="submit-dialog-title">Submit {contract.contract_number} for approval?</h2>
            <p className="muted" style={{ fontSize: 'var(--text-sm)' }}>
              Once submitted, this contract moves to <strong>Procurement Review</strong> and
              cannot be edited until it is returned.
            </p>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={submitting}
                onClick={() => {
                  setConfirmOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                Cancel
              </button>
              <button
                ref={confirmRef}
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => void handleConfirmSubmit()}
              >
                {submitting ? 'Submitting...' : 'Submit for approval'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}