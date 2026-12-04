import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { EndingContract } from '../type';
import { formatDate } from '../utils/format';
import { DataTable, type Column } from './DataTable';

type Kind = 'all' | 'renewing' | 'expiring';
type Window = 30 | 90;

const KIND_LABEL: Record<Kind, string> = { all: 'All', renewing: 'Renewing', expiring: 'Expiring' };

function daysClass(days: number): string {
  if (days <= 30) return 'num waiting-red';
  if (days <= 60) return 'num waiting-amber';
  return 'num';
}

function Segmented<T extends string | number>({ label, options, value, render, onChange }: {
  label: string;
  options: T[];
  value: T;
  render: (option: T) => string;
  onChange: (option: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>
          {render(option)}
        </button>
      ))}
    </div>
  );
}

export function EndingSoonTable({ contracts }: { contracts: EndingContract[] }) {
  const navigate = useNavigate();
  const [kind, setKind] = useState<Kind>('all');
  const [within, setWithin] = useState<Window>(90);

  const inWindow = contracts.filter((c) => c.days_left <= within);
  const count = (k: Kind) =>
    inWindow.filter((c) => k === 'all' || c.auto_renew === (k === 'renewing')).length;
  const rows = inWindow.filter((c) => kind === 'all' || c.auto_renew === (kind === 'renewing'));

  const columns: Column<EndingContract>[] = [
    {
      key: 'contract',
      header: 'Contract',
      render: (c) => (
        <>
          <Link to={`/contracts/${c.id}`} onClick={(e) => e.stopPropagation()} tabIndex={-1}>
            {c.contract_number}
          </Link>
          <span className="cell-sub">{c.title} · {c.supplier}</span>
        </>
      ),
    },
    {
      key: 'ends',
      header: 'Ends',
      render: (c) => (
        <>
          <span className="num">{formatDate(c.end_date)}</span>
          <span className={`cell-sub ${daysClass(c.days_left)}`}>
            {c.days_left === 0 ? 'Today' : `in ${c.days_left} d`}
          </span>
        </>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (c) =>
        c.auto_renew ? (
          <>
            <span className="pill pill-approved">Auto-renews</span>
            <span className="cell-sub">
              {c.notice_days > 0 && c.days_left > c.notice_days
                ? `Notice by ${formatDate(c.notice_date)}`
                : 'Notice period passed'}
            </span>
          </>
        ) : (
          <>
            <span className="pill pill-rejected">Expires</span>
            <span className="cell-sub">Renew or let lapse</span>
          </>
        ),
    },
  ];

  const empty =
    kind === 'all'
      ? `No active contracts end in the next ${within} days.`
      : `No ${kind === 'renewing' ? 'auto-renewing' : 'expiring'} contracts in the next ${within} days.`;

  return (
    <div className="stack" style={{ gap: 'var(--space-3)' }}>
      <div className="row wrap" style={{ gap: 'var(--space-2)' }}>
        <Segmented
          label="Contract type"
          options={['all', 'renewing', 'expiring'] as Kind[]}
          value={kind}
          render={(k) => `${KIND_LABEL[k]} (${count(k)})`}
          onChange={setKind}
        />
        <span className="spacer" />
        <Segmented
          label="Ending within"
          options={[30, 90] as Window[]}
          value={within}
          render={(w) => `${w} days`}
          onChange={setWithin}
        />
      </div>
      <DataTable
        label="Renewals and expiries"
        columns={columns}
        rows={rows}
        rowKey={(c) => c.id}
        emptyMessage={empty}
        onRowClick={(c) => navigate(`/contracts/${c.id}`)}
      />
    </div>
  );
}
