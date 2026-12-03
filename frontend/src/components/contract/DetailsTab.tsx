import type { ReactNode } from 'react';
import type { ContractDetail } from '../../type';
import { formatDate, formatUsd } from '../../utils/format';

interface Item {
  term: string;
  value: ReactNode;
}

export function DetailsTab({ contract }: { contract: ContractDetail }) {
  const items: Item[] = [
    { term: 'Contract type', value: contract.contract_type },
    { term: 'Value', value: <span className="num">{formatUsd(contract.value_usd)}</span> },
  ];
  if (contract.contract_kind === 'MASTER') {
    items.push({
      term: 'Ceiling',
      value: contract.value_ceiling_usd ? <span className="num">{formatUsd(contract.value_ceiling_usd)}</span> : '—',
    });
  }
  items.push(
    { term: 'Start date', value: formatDate(contract.start_date) },
    { term: 'End date', value: formatDate(contract.end_date) },
    { term: 'Notice days', value: <span className="num">{contract.notice_days}</span> },
    { term: 'Auto-renew', value: contract.auto_renew ? 'Yes' : 'No' },
    { term: 'Executed', value: contract.executed_at ? formatDate(contract.executed_at) : '—' },
  );

  return (
    <dl className="details-grid">
      {items.map(({ term, value }) => (
        <div key={term} className="details-item">
          <dt className="subtle">{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
