import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listContracts, searchAudit } from '../api';
import { AuditTable } from '../components/AuditEntryRow';
import { Banner } from '../components/Banner';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { Pager } from '../components/Pager';
import type { AuditEntry, AuditQuery, AuditResult } from '../type';

export const AUDIT_PAGE_SIZE = 50;
const CONTRACT_LOOKUP_PAGE = 200;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The audit API filters by contract id; Auditors see every contract, so look the number up. */
async function resolveContractId(numberOrId: string): Promise<string | null> {
  if (UUID_RE.test(numberOrId)) return numberOrId;
  const wanted = numberOrId.toUpperCase();
  for (let offset = 0; ; offset += CONTRACT_LOOKUP_PAGE) {
    const page = await listContracts({ limit: CONTRACT_LOOKUP_PAGE, offset });
    const match = page.find((c) => c.contract_number.toUpperCase() === wanted);
    if (match) return match.id;
    if (page.length < CONTRACT_LOOKUP_PAGE) return null;
  }
}

function parseResult(value: string | null): AuditResult | undefined {
  return value === 'ALLOWED' || value === 'DENIED' ? value : undefined;
}

interface Loaded {
  key: string;
  entries?: AuditEntry[];
  error?: string;
}

export function AuditLogPage() {
  const [params, setParams] = useSearchParams();
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const result = parseResult(params.get('result'));
  const contract = params.get('contract') ?? '';
  const offset = Math.max(0, Number(params.get('offset')) || 0);

  const [draft, setDraft] = useState({ from, to, result: result ?? '', contract });
  const [formError, setFormError] = useState('');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  const key = JSON.stringify({ from, to, result, contract, offset });

  useEffect(() => {
    let active = true;
    async function load() {
      const query: AuditQuery = {
        from: from || undefined,
        to: to || undefined,
        result,
        limit: AUDIT_PAGE_SIZE,
        offset,
      };
      if (contract) {
        const id = await resolveContractId(contract);
        if (!id) throw new Error(`No contract found with number ${contract}.`);
        query.contract_id = id;
      }
      return searchAudit(query);
    }
    load().then(
      (entries) => {
        if (active) setLoaded({ key, entries });
      },
      (err: unknown) => {
        if (active) setLoaded({ key, error: err instanceof Error ? err.message : 'Could not load the audit log.' });
      },
    );
    return () => {
      active = false;
    };
  }, [key, from, to, result, contract, offset, attempt]);

  function apply(event: FormEvent) {
    event.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setFormError('From must be on or before To');
      return;
    }
    setFormError('');
    const next = new URLSearchParams();
    if (draft.from) next.set('from', draft.from);
    if (draft.to) next.set('to', draft.to);
    if (draft.result) next.set('result', draft.result);
    if (draft.contract.trim()) next.set('contract', draft.contract.trim());
    setParams(next);
  }

  function goTo(nextOffset: number) {
    const next = new URLSearchParams(params);
    if (nextOffset > 0) next.set('offset', String(nextOffset));
    else next.delete('offset');
    setParams(next);
  }

  const current = loaded?.key === key ? loaded : null;
  const entries = current?.entries ?? null;

  return (
    <section className="page" aria-labelledby="audit-heading" style={{ gap: 'var(--space-4)' }}>
      <PageHeader
        headingId="audit-heading"
        title="Audit log"
        description="Every recorded action, allowed or denied, newest first."
      />

      <form className="filters" onSubmit={apply} noValidate aria-label="Audit filters">
        <div className="field">
          <label htmlFor="audit-from">From</label>
          <input
            id="audit-from"
            type="date"
            className="input"
            value={draft.from}
            aria-invalid={Boolean(formError) || undefined}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="audit-to">To</label>
          <input
            id="audit-to"
            type="date"
            className="input"
            value={draft.to}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="audit-result">Result</label>
          <select
            id="audit-result"
            className="input"
            value={draft.result}
            onChange={(e) => setDraft({ ...draft, result: e.target.value })}
          >
            <option value="">All</option>
            <option value="ALLOWED">Allowed</option>
            <option value="DENIED">Denied</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="audit-contract">Contract</label>
          <input
            id="audit-contract"
            className="input"
            placeholder="NS-____"
            value={draft.contract}
            onChange={(e) => setDraft({ ...draft, contract: e.target.value })}
          />
        </div>
        <button type="submit" className="btn btn-primary">
          Apply
        </button>
        {formError && (
          <span className="field-error" role="alert" style={{ alignSelf: 'center' }}>
            {formError}
          </span>
        )}
      </form>

      {current?.error && (
        <Banner tone="danger" action={{ label: 'Retry', onClick: () => setAttempt((n) => n + 1) }}>
          {current.error}
        </Banner>
      )}

      {!current ? (
        <div className="card stack" role="status" aria-label="Loading audit log" style={{ padding: 'var(--space-4)' }}>
          <div className="skeleton" style={{ height: 28 }} />
          <div className="skeleton" style={{ height: 28 }} />
          <div className="skeleton" style={{ height: 28 }} />
        </div>
      ) : entries && entries.length === 0 ? (
        <div className="card" style={{ padding: 'var(--space-8)' }}>
          <EmptyState message="No audit entries match these filters." />
        </div>
      ) : (
        entries && <AuditTable entries={entries} label="Audit log" showContract />
      )}

      {entries && (entries.length > 0 || offset > 0) && (
        <Pager offset={offset} limit={AUDIT_PAGE_SIZE} count={entries.length} onChange={goTo} />
      )}
    </section>
  );
}
