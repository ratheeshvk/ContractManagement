import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog } from './Dialog';

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  /** Keeps Confirm disabled, e.g. until a required reason has text. */
  confirmDisabled?: boolean;
  /** Handles its own errors; the dialog only tracks whether it is still running. */
  onConfirm: () => Promise<unknown> | void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  tone = 'primary',
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [running, setRunning] = useState(false);
  const runningRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function handleConfirm() {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    try {
      await onConfirm();
    } finally {
      runningRef.current = false;
      if (mountedRef.current) setRunning(false);
    }
  }

  const cancel = () => {
    if (!runningRef.current) onCancel();
  };

  return (
    <Dialog
      open={open}
      title={title}
      onClose={cancel}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={cancel} disabled={running}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => void handleConfirm()}
            disabled={running || confirmDisabled}
          >
            {running ? 'Working…' : confirmLabel}
          </button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
