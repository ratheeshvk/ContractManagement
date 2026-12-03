import { useEffect, useState } from 'react';
import { getContractAudit } from '../../api';
import type { AuditEntry } from '../../type';
import { AuditTable } from '../AuditEntryRow';
import { Banner } from '../Banner';

interface Result {
  entries?: AuditEntry[];
  error?: string;
}

export function AuditTrailTab({ contractId }: { contractId: string }) {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getContractAudit(contractId).then(
      (entries) => {
        if (active) setResult({ entries });
      },
      (err: unknown) => {
        if (active) setResult({ error: err instanceof Error ? err.message : 'Could not load the audit trail.' });
      },
    );
    return () => {
      active = false;
    };
  }, [contractId, attempt]);

  if (!result) {
    return (
      <div className="stack" role="status" aria-label="Loading audit trail">
        <div className="skeleton" style={{ height: 28 }} />
        <div className="skeleton" style={{ height: 28 }} />
        <div className="skeleton" style={{ height: 28 }} />
      </div>
    );
  }
  if (result.error) {
    return (
      <Banner tone="danger" action={{ label: 'Retry', onClick: () => setAttempt((n) => n + 1) }}>
        Could not load the audit trail: {result.error}
      </Banner>
    );
  }
  if (!result.entries?.length) return <p className="muted">No recorded actions yet.</p>;
  return <AuditTable entries={result.entries} label="Audit trail" />;
}
