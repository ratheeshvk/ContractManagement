import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { Banner } from '../components/Banner';
import { DataTable, type Column } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { Pager } from '../components/Pager';
import { StatusPill } from '../components/StatusPill';
import { WaitingDays } from '../components/WaitingDays';
import { ExecuteButton } from '../components/contract/ExecuteButton';
import { useContracts } from '../hooks/useContracts';
import { canExecute, needsYou } from '../permissions';
import { CONTRACT_STATUSES, type ContractKind, type ContractStatus, type ContractSummary } from '../type';
import { firstName, formatUsd, KIND_LABEL, STEP_LABEL } from '../utils/format';

export const PAGE_SIZE = 50;

const STATUS_OPTION_LABEL: Record<ContractStatus, string> = {
  DRAFT: 'Draft',
  PROCUREMENT_REVIEW: 'Procurement review',
  LEGAL_FINANCE_REVIEW: 'Legal & Finance review',
  APPROVED: 'Approved',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
};

const KINDS: ContractKind[] = ['STANDALONE', 'MASTER', 'CHILD'];

function parseStatus(value: string | null): ContractStatus | undefined {
  return CONTRACT_STATUSES.find((s) => s === value);
}

function parseKind(value: string | null): ContractKind | undefined {
  return KINDS.find((k) => k === value);
}

export function ContractsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');

  const status = parseStatus(params.get('status'));
  const kind = parseKind(params.get('kind'));
  const mine = params.get('mine') === '1';
  const offset = Math.max(0, Number(params.get('offset')) || 0);
  const isRequester = user?.role === 'REQUESTER';

  const { contracts, loading, error, refresh } = useContracts({ status, kind, limit: PAGE_SIZE, offset });

  function updateParams(changes: Record<string, string | undefined>, resetOffset = true) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (resetOffset) next.delete('offset');
    setParams(next);
  }

  const visible = useMemo(() => {
    if (!contracts || !user) return contracts;
    const term = search.trim().toLowerCase();
    return contracts.filter((c) => {
      if (mine && !isRequester && c.owner.id !== user.id) return false;
      if (!term) return true;
      return [c.contract_number, c.title, c.supplier].some((v) => v.toLowerCase().includes(term));
    });
  }, [contracts, search, mine, isRequester, user]);

  if (!user) return null;

  const columns: Column<ContractSummary>[] = [
    {
      key: 'number',
      header: 'Number',
      render: (c) => (
        <>
          <Link to={`/contracts/${c.id}`} onClick={(e) => e.stopPropagation()} tabIndex={-1}>
            {c.contract_number}
          </Link>
          <span className="cell-sub">{KIND_LABEL[c.contract_kind]}</span>
        </>
      ),
    },
    {
      key: 'title',
      header: 'Title / Supplier',
      render: (c) => (
        <>
          {c.title}
          <span className="cell-sub">{c.supplier}</span>
        </>
      ),
    },
    { key: 'value', header: 'Value', align: 'right', render: (c) => formatUsd(c.value_usd) },
    { key: 'status', header: 'Status', render: (c) => <StatusPill status={c.status} /> },
    {
      key: 'with',
      header: 'With',
      render: (c) =>
        c.with.length === 0 ? <span className="muted">—</span> : c.with.map((h) => STEP_LABEL[h.step]).join(', '),
    },
    { key: 'waiting', header: 'Waiting', render: (c) => <WaitingDays days={c.waiting_days} /> },
    { key: 'owner', header: 'Owner', render: (c) => firstName(c.owner.name) },
    {
      key: 'needs',
      header: <span className="visually-hidden">Action</span>,
      render: (c) =>
        canExecute(user, c) ? (
          <ExecuteButton contract={c} onExecuted={refresh} />
        ) : needsYou(user, c) ? (
          <span className="tag-needs-you">Needs you</span>
        ) : null,
    },
  ];

  const unfiltered = !status && !kind && offset === 0 && !search.trim();
  const newButton = isRequester && (
    <Link to="/contracts/new" className="btn btn-primary">
      + New contract
    </Link>
  );
  const emptyMessage =
    isRequester && unfiltered ? (
      <EmptyState message="No contracts yet. Create your first contract request." action={newButton} />
    ) : (
      'No contracts match these filters.'
    );

  return (
    <section className="page" aria-labelledby="contracts-heading" style={{ gap: 'var(--space-4)' }}>
      <PageHeader
        headingId="contracts-heading"
        title="Contracts"
        description={isRequester ? 'Contracts you own.' : 'Every contract, with who has it now.'}
        actions={newButton}
      />

      <div className="filters">
        <div className="field">
          <label htmlFor="filter-status">Status</label>
          <select
            id="filter-status"
            className="input"
            value={status ?? ''}
            onChange={(e) => updateParams({ status: e.target.value })}
          >
            <option value="">All</option>
            {CONTRACT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_OPTION_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="filter-kind">Kind</label>
          <select
            id="filter-kind"
            className="input"
            value={kind ?? ''}
            onChange={(e) => updateParams({ kind: e.target.value })}
          >
            <option value="">All</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        {!isRequester && (
          <label className="field-inline" style={{ height: 34 }}>
            <input
              type="checkbox"
              checked={mine}
              onChange={(e) => updateParams({ mine: e.target.checked ? '1' : undefined }, false)}
            />
            My contracts
          </label>
        )}
        <span className="spacer" />
        <div className="field">
          <label htmlFor="filter-search">Search</label>
          <input
            id="filter-search"
            className="input"
            type="search"
            placeholder="Number, title or supplier"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <Banner tone="danger" action={{ label: 'Retry', onClick: refresh }}>
          Could not load contracts: {error}
        </Banner>
      )}

      <DataTable
        label="Contracts"
        columns={columns}
        rows={visible}
        rowKey={(c) => c.id}
        loading={loading}
        emptyMessage={emptyMessage}
        onRowClick={(c) => navigate(`/contracts/${c.id}`)}
      />

      {contracts && (contracts.length > 0 || offset > 0) && (
        <Pager
          offset={offset}
          limit={PAGE_SIZE}
          count={contracts.length}
          onChange={(next) => updateParams({ offset: next > 0 ? String(next) : undefined }, false)}
        />
      )}
    </section>
  );
}
