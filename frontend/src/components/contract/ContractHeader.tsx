import { Link } from 'react-router-dom';
import type { ContractDetail } from '../../type';
import { formatUsd, KIND_LABEL } from '../../utils/format';
import { StatusPill } from '../StatusPill';

export function ContractHeader({ contract }: { contract: ContractDetail }) {
  return (
    <header className="contract-header stack">
      <Link to="/contracts" className="subtle">
        ← Contracts
      </Link>
      <div className="row wrap" style={{ gap: 'var(--space-3)' }}>
        <h1>
          {contract.contract_number} · {contract.title}
        </h1>
        <span className="spacer" />
        <StatusPill status={contract.status} />
      </div>
      <p className="muted contract-meta">
        {KIND_LABEL[contract.contract_kind]} · {contract.supplier.name} ·{' '}
        <span className="num">{formatUsd(contract.value_usd)}</span> · Owner: {contract.owner.name} · Round{' '}
        {contract.round}
        {contract.parent && (
          <>
            {' '}
            · Under master <Link to={`/contracts/${contract.parent.id}`}>{contract.parent.contract_number}</Link>
          </>
        )}
      </p>
    </header>
  );
}
