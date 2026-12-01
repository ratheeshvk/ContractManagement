import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listContracts, listPendingApprovals } from '../api';
import { useAuth } from '../auth/useAuth';
import type { ContractSummary, PendingApproval } from '../type';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

function daysWaiting(createdAt: string): number {
  const createdAtMs = new Date(createdAt).getTime();
  if (!Number.isFinite(createdAtMs)) {
    throw new Error('The approvals queue returned an invalid creation date.');
  }
  return Math.max(0, Math.floor((Date.now() - createdAtMs) / DAY_IN_MS));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load approvals.';
}

export function ApprovalsPage() {
  const { user } = useAuth();
  const role = user?.role;
  const [pending, setPending] = useState<PendingApproval[] | null>(null);
  const [readyToExecute, setReadyToExecute] = useState<ContractSummary[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [pendingItems, approvedContracts] = await Promise.all([
        listPendingApprovals(),
        role === 'PROCUREMENT'
          ? listContracts({ status: 'APPROVED' })
          : Promise.resolve([]),
      ]);
      setError(null);
      setPending(pendingItems);
      setReadyToExecute(approvedContracts);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    const refreshAfterRender = () => {
      void Promise.resolve().then(refresh);
    };
    refreshAfterRender();
    window.addEventListener('focus', refreshAfterRender);
    return () => window.removeEventListener('focus', refreshAfterRender);
  }, [refresh]);

  return (
    <section className="page" aria-labelledby="approvals-heading">
      <header className="page-header">
        <div>
          <h1 id="approvals-heading">My approvals</h1>
          <p className="muted">Contracts waiting for your review, oldest first.</p>
        </div>
        {pending !== null && <span className="muted">{pending.length} pending</span>}
      </header>

      {error && (
        <div className="error-panel" role="alert">
          <p>Could not load your approvals: {error}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      )}

      {loading && pending === null ? (
        <p className="muted page-loading" role="status">Loading your approvals…</p>
      ) : pending?.length === 0 ? (
        <p className="notice" role="status">You're all caught up.</p>
      ) : (
        pending && (
          <div className="card approvals-table-wrap">
            <table className="table" aria-label="Pending approvals">
              <thead>
                <tr>
                  <th scope="col">Number</th>
                  <th scope="col">Title</th>
                  <th scope="col">Supplier</th>
                  <th scope="col">Step</th>
                  <th scope="col">Round</th>
                  <th scope="col">Waiting</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((item) => {
                  const waiting = daysWaiting(item.created_at);
                  return (
                    <tr key={item.id}>
                      <td>
                        <Link to={`/contracts/${item.contract_id}`} state={{ from: '/approvals' }}>
                          {item.contract_number}
                        </Link>
                      </td>
                      <td>{item.title}</td>
                      <td>{item.supplier_name}</td>
                      <td>{item.step}</td>
                      <td className="num">{item.round}</td>
                      <td className={waiting >= 7 ? 'waiting-warn num' : 'num'}>
                        {waiting} d
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {role === 'PROCUREMENT' && readyToExecute !== null && (
        <section className="approvals-ready" aria-labelledby="ready-heading">
          <h2 id="ready-heading">Ready to execute</h2>
          {readyToExecute.length === 0 ? (
            <p className="muted">No approved contracts are ready to execute.</p>
          ) : (
            <div className="card approvals-table-wrap">
              <table className="table" aria-label="Ready to execute">
                <thead>
                  <tr>
                    <th scope="col">Number</th>
                    <th scope="col">Title</th>
                    <th scope="col">Supplier</th>
                    <th scope="col">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {readyToExecute.map((contract) => (
                    <tr key={contract.id}>
                      <td>
                        <Link to={`/contracts/${contract.id}`}>
                          {contract.contract_number}
                        </Link>
                      </td>
                      <td>{contract.title}</td>
                      <td>{contract.supplier}</td>
                      <td className="num">${Number(contract.value_usd).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
