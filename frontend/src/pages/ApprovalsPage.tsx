import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listContracts } from '../api';
import { useAuth } from '../auth/useAuth';
import { usePendingApprovals } from '../hooks/usePendingApprovals';
import { WaitingDays } from '../components/WaitingDays';
import { ExecuteButton } from '../components/contract/ExecuteButton';
import type { ContractSummary } from '../type';
import { formatUsd } from '../utils/format';
import { daysWaiting } from '../utils/waitingDays';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load approvals.';
}

export function ApprovalsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = user?.role;
  const { pending, loading, error, refresh } = usePendingApprovals();
  const [readyToExecute, setReadyToExecute] = useState<ContractSummary[] | null>(null);
  const [readyError, setReadyError] = useState<string | null>(null);

  const refreshReady = useCallback(async () => {
    if (role !== 'PROCUREMENT') return;
    try {
      setReadyToExecute(await listContracts({ status: 'APPROVED' }));
      setReadyError(null);
    } catch (requestError) {
      setReadyError(errorMessage(requestError));
    }
  }, [role]);

  useEffect(() => {
    void Promise.resolve().then(refreshReady);
    window.addEventListener('focus', refreshReady);
    return () => window.removeEventListener('focus', refreshReady);
  }, [refreshReady]);

  function retry() {
    void refresh();
    void refreshReady();
  }

  function openContract(contractId: string) {
    navigate(`/contracts/${contractId}`, { state: { from: '/approvals' } });
  }

  return (
    <section className="page" aria-labelledby="approvals-heading">
      <header className="page-header">
        <div>
          <h1 id="approvals-heading">My approvals</h1>
          <p className="muted">Contracts waiting for your review, oldest first.</p>
        </div>
        {pending !== null && <span className="muted">{pending.length} pending</span>}
      </header>

      {(error || readyError) && (
        <div className="error-panel" role="alert">
          <p>
            {error && <>Could not load your approvals: {error}</>}
            {error && readyError && ' '}
            {readyError && <>Could not load approved contracts: {readyError}</>}
          </p>
          <button type="button" className="btn btn-secondary" onClick={retry}>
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
                    <tr
                      key={item.id}
                      className="row-clickable"
                      tabIndex={0}
                      onClick={() => openContract(item.contract_id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && event.target === event.currentTarget) {
                          openContract(item.contract_id);
                        }
                      }}
                    >
                      <td>
                        <Link
                          to={`/contracts/${item.contract_id}`}
                          state={{ from: '/approvals' }}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {item.contract_number}
                        </Link>
                      </td>
                      <td>{item.title}</td>
                      <td>{item.supplier_name}</td>
                      <td>{item.step}</td>
                      <td className="num">{item.round}</td>
                      <td><WaitingDays days={waiting} /></td>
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
                    <th scope="col" className="align-right">Value</th>
                    <th scope="col"><span className="visually-hidden">Action</span></th>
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
                      <td className="num align-right">{formatUsd(contract.value_usd)}</td>
                      <td className="align-right">
                        <ExecuteButton contract={contract} onExecuted={() => void refreshReady()} />
                      </td>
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
