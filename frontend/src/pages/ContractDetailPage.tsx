import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as api from '../api';
import { ApiError } from '../api';
import { useAuth } from '../auth/useAuth';
import { StatusPill } from '../components/StatusPill';
import { DocumentsTab } from '../components/contract/DocumentsTab';
import type { ContractDetail } from '../type';

export function ContractDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;

    async function load() {
      setLoading(true);
      setNotFound(false);
      setError('');
      try {
        const data = await api.getContract(id!);
        if (!active) return;
        setContract(data);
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

  return (
    <div className="page" style={{ gap: 'var(--space-4)' }}>
      <div className="card stack" style={{ padding: 'var(--space-5)', gap: 'var(--space-2)' }}>
        <div className="row wrap">
          <div className="row" style={{ gap: 'var(--space-3)' }}>
            <h1>
              {contract.contract_number} &middot; {contract.title}
            </h1>
            <StatusPill status={contract.status} />
          </div>
          <div className="spacer" />
          <div className="row">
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

        <p className="muted" style={{ fontSize: 'var(--text-sm)' }}>
          {contract.contract_kind} &middot; {contract.supplier.name} &middot;{' '}
          <span className="num">
            ${Number(contract.value_usd).toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </span>{' '}
          &middot; Owner: {contract.owner.name} &middot; Round {contract.round}
        </p>
      </div>

      <section aria-label="Contract Documents">
        <DocumentsTab contract={contract} />
      </section>
    </div>
  );
}