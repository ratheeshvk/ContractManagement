import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as api from '../api';
import { ApiError } from '../api';
import { useAuth } from '../auth/useAuth';
import { StatusPill } from '../components/StatusPill';
import { DocumentsTab } from '../components/contract/DocumentsTab';
import { SubmitButton } from '../components/contract/SubmitButton';
import type { ContractDetail, ContractDocument, Tracker } from '../type';

export function ContractDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [tracker, setTracker] = useState<Tracker | null>(null);
  const [documents, setDocuments] = useState<ContractDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [submitBanner, setSubmitBanner] = useState('');

  const refreshAll = useCallback(async () => {
    if (!id) return;
    const [contractData, trackerData] = await Promise.all([
      api.getContract(id),
      api.getTracker(id).catch(() => null),
    ]);
    setContract(contractData);
    setTracker(trackerData);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let active = true;

    async function load() {
      setLoading(true);
      setNotFound(false);
      setError('');
      try {
        const [contractData, trackerData] = await Promise.all([
          api.getContract(id!),
          api.getTracker(id!).catch(() => null),
        ]);
        if (!active) return;
        setContract(contractData);
        setTracker(trackerData);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load contract.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id]);

  const handleDocumentsChange = useCallback((docs: ContractDocument[]) => {
    setDocuments(docs);
  }, []);

  const handleSubmitted = useCallback(async () => {
    await refreshAll();
    setSubmitBanner('Contract submitted for approval. Assigned to Procurement Review.');
  }, [refreshAll]);

  if (loading) {
    return (
      <div className="page">
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <div className="skeleton" style={{ height: 28, width: 280, marginBottom: 12 }} />
          <div className="skeleton" style={{ height: 180 }} />
        </div>
      </div>
    );
  }

  if (notFound || !contract) {
    return (
      <div className="page">
        <div className="card stack" style={{ padding: 'var(--space-6)', gap: 'var(--space-3)' }}>
          <h2>Contract not found or you don&apos;t have access</h2>
          <p className="muted">
            {error || 'The contract may not exist or your role does not have permission to view it.'}
          </p>
          <div>
            <Link to="/contracts" className="btn btn-secondary">
              Back to Contracts
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const canEditDraft =
    user?.role === 'REQUESTER' &&
    contract.owner.id === user.id &&
    contract.status === 'DRAFT';

  const hasCurrentDocument = documents.some((doc) => doc.is_current);
  const holderLabels = tracker?.with?.map((h) => h.role) ?? [];

  return (
    <div className="page" style={{ gap: 'var(--space-4)' }}>
      {submitBanner && (
        <div
          role="status"
          style={{
            padding: 'var(--space-3) var(--space-4)',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--status-approved-bg)',
            color: 'var(--status-approved-fg)',
            fontSize: 'var(--text-sm)',
          }}
        >
          {submitBanner}
        </div>
      )}

      <div className="card stack" style={{ padding: 'var(--space-5)', gap: 'var(--space-3)' }}>
        <div className="row wrap">
          <div className="row" style={{ gap: 'var(--space-3)' }}>
            <h1>
              {contract.contract_number} &middot; {contract.title}
            </h1>
            <StatusPill status={contract.status} />
          </div>
          <div className="spacer" />
          <div className="row wrap" style={{ gap: 'var(--space-2)' }}>
            <SubmitButton
              contract={contract}
              hasCurrentDocument={hasCurrentDocument}
              onSubmitted={handleSubmitted}
            />
            {canEditDraft && (
              <Link to={`/contracts/${contract.id}/edit`} className="btn btn-secondary">
                Edit Draft
              </Link>
            )}
            <Link to="/contracts" className="btn btn-ghost">
              All Contracts
            </Link>
          </div>
        </div>

        <div className="row wrap" style={{ justifyContent: 'space-between' }}>
          <p className="muted" style={{ fontSize: 'var(--text-sm)' }}>
            {contract.contract_kind} &middot; {contract.supplier.name} &middot;{' '}
            <span className="num">
              ${Number(contract.value_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>{' '}
            &middot; Owner: {contract.owner.name} &middot; Round {contract.round}
          </p>

          {holderLabels.length > 0 && (
            <span className="muted" style={{ fontSize: 'var(--text-sm)' }}>
              With: <strong>{holderLabels.join(', ')}</strong>
              {tracker?.waiting_days != null ? ` · waiting ${tracker.waiting_days} d` : ''}
            </span>
          )}
        </div>
      </div>

      <section aria-label="Contract Documents">
        <DocumentsTab contract={contract} onDocumentsChange={handleDocumentsChange} />
      </section>
    </div>
  );
}