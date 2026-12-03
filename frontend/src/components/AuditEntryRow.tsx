import { Link } from 'react-router-dom';
import type { AuditEntry } from '../type';
import { formatDateTime, STATUS_SHORT } from '../utils/format';

const DETAIL_LABEL: Record<string, string> = {
  code: 'Error code',
  message: 'Message',
  comment: 'Comment',
  step: 'Step',
  round: 'Round',
};

function detailSummary(entry: AuditEntry): string | null {
  const { code, step, comment } = entry.detail as Record<string, unknown>;
  if (entry.result === 'DENIED' && typeof code === 'string') return code;
  if (typeof step === 'string') return `step ${step}`;
  if (typeof comment === 'string') return 'comment';
  return Object.keys(entry.detail).length > 0 ? 'details' : null;
}

function display(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export function AuditEntryRow({ entry, showContract = false }: { entry: AuditEntry; showContract?: boolean }) {
  const denied = entry.result === 'DENIED';
  const summary = detailSummary(entry);
  const from = entry.from_status ? STATUS_SHORT[entry.from_status] : '—';
  const to = !denied && entry.to_status ? STATUS_SHORT[entry.to_status] : '—';

  return (
    <tr className={denied ? 'audit-denied' : undefined}>
      <td className="num">{formatDateTime(entry.created_at)}</td>
      <td>{entry.actor.name}</td>
      <td>
        <code>{entry.action}</code>
      </td>
      {showContract && (
        <td>
          {entry.contract_id && entry.contract_number ? (
            <Link to={`/contracts/${entry.contract_id}?tab=audit`}>{entry.contract_number}</Link>
          ) : (
            '—'
          )}
        </td>
      )}
      <td>
        {from} → {to}
      </td>
      <td>
        <span className={`pill ${denied ? 'pill-rejected' : 'pill-active'}`}>{denied ? 'Denied' : 'Allowed'}</span>
      </td>
      <td>
        {summary && (
          <details className="audit-detail">
            <summary>{summary}</summary>
            <dl>
              {Object.entries(entry.detail).map(([key, value]) => (
                <div key={key}>
                  <dt>{DETAIL_LABEL[key] ?? key}</dt>
                  <dd>{display(value)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </td>
    </tr>
  );
}

export function AuditTable({
  entries,
  label,
  showContract = false,
}: {
  entries: AuditEntry[];
  label: string;
  showContract?: boolean;
}) {
  return (
    <div className="card table-wrap">
      <table className="table" aria-label={label}>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Actor</th>
            <th scope="col">Action</th>
            {showContract && <th scope="col">Contract</th>}
            <th scope="col">From → To</th>
            <th scope="col">Result</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <AuditEntryRow key={entry.id} entry={entry} showContract={showContract} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
