import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import * as api from '../api';
import { ApiError } from '../api';
import { useAuth } from '../auth/useAuth';
import { BackLink } from '../components/BackLink';
import { Banner } from '../components/Banner';
import { ActionBar } from '../components/contract/ActionBar';
import { AuditTrailTab } from '../components/contract/AuditTrailTab';
import { ContractHeader } from '../components/contract/ContractHeader';
import { DeleteDraftButton } from '../components/contract/DeleteDraftButton';
import { DetailsTab } from '../components/contract/DetailsTab';
import { DocumentsTab } from '../components/contract/DocumentsTab';
import { ReviewQueueNav } from '../components/contract/ReviewQueueNav';
import { SubmitButton } from '../components/contract/SubmitButton';
import { TrackerTab } from '../components/contract/TrackerTab';
import { usePendingApprovals } from '../hooks/usePendingApprovals';
import { canDelete, canEdit, canSeeAudit } from '../permissions';
import type { ContractDetail, ContractDocument, Tracker } from '../type';
import { formatDate, STEP_LABEL } from '../utils/format';

type TabKey = 'tracker' | 'details' | 'documents' | 'audit';

async function fetchContract(id: string) {
  const [contract, tracker, documents] = await Promise.all([
    api.getContract(id),
    api.getTracker(id).catch(() => null),
    api.listDocuments(id).catch(() => null),
  ]);
  return { contract, tracker, documents };
}

export function ContractDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const actionBarRef = useRef<HTMLDivElement>(null);

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [tracker, setTracker] = useState<Tracker | null>(null);
  const [documents, setDocuments] = useState<ContractDocument[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [syncError, setSyncError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [submitBanner, setSubmitBanner] = useState('');

  const requestedTab = params.get('tab');
  /** Polls, focus syncs and post-action reloads overlap; only the newest response may update state. */
  const latestFetch = useRef(0);

  const refresh = useCallback(async () => {
    if (!id) return;
    const fetchId = ++latestFetch.current;
    let data: Awaited<ReturnType<typeof fetchContract>>;
    try {
      data = await fetchContract(id);
    } catch (err) {
      if (fetchId !== latestFetch.current) return;
      throw err;
    }
    if (fetchId !== latestFetch.current) return;
    setContract(data.contract);
    setTracker(data.tracker);
    if (data.documents) setDocuments(data.documents);
    setSyncError('');
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let active = true;

    async function load(contractId: string) {
      const fetchId = ++latestFetch.current;
      setLoading(true);
      setNotFound(false);
      setError('');
      setConflict(false);
      try {
        const data = await fetchContract(contractId);
        if (!active || fetchId !== latestFetch.current) return;
        setContract(data.contract);
        setTracker(data.tracker);
        setDocuments(data.documents);
      } catch (err) {
        if (!active || fetchId !== latestFetch.current) return;
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setError(err instanceof Error ? err.message : 'Unable to load contract.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load(id);
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    function handleFocusSync() {
      if (document.visibilityState === 'visible') void refresh().catch(() => {});
    }
    window.addEventListener('focus', handleFocusSync);
    document.addEventListener('visibilitychange', handleFocusSync);
    return () => {
      window.removeEventListener('focus', handleFocusSync);
      document.removeEventListener('visibilitychange', handleFocusSync);
    };
  }, [id, refresh]);

  const isInReview = contract?.status === 'PROCUREMENT_REVIEW' || contract?.status === 'LEGAL_FINANCE_REVIEW';

  useEffect(() => {
    if (!id || !isInReview) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh().catch(() => {});
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [id, isInReview, refresh]);

  const navState = location.state as { from?: string; notice?: string } | null;
  const cameFromApprovals = navState?.from === '/approvals';
  const loaded = !loading && contract !== null;
  useEffect(() => {
    if (!loaded || !cameFromApprovals || !actionBarRef.current) return;
    actionBarRef.current.scrollIntoView?.({ block: 'center' });
    actionBarRef.current.focus();
  }, [loaded, cameFromApprovals]);

  const { refresh: refreshPending } = usePendingApprovals();
  /** After a decision the contract leaves the reviewer's queue, so the queue is reloaded too. */
  const refreshAfterAction = useCallback(async () => {
    await Promise.all([refresh(), refreshPending()]);
  }, [refresh, refreshPending]);

  const handleDocumentsChange = useCallback((docs: ContractDocument[]) => setDocuments(docs), []);

  const handleSubmitted = useCallback(async () => {
    setSubmitBanner('Contract submitted for approval. Assigned to Procurement Review.');
    try {
      await refresh();
    } catch {
      setSyncError(
        'Contract was submitted, but the latest status could not be refreshed automatically. Reload to see updated details.',
      );
    }
  }, [refresh]);

  const refreshQuietly = useCallback(async () => {
    await refresh().catch(() => {});
  }, [refresh]);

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

  if (notFound || !contract || !user) {
    return (
      <div className="page">
        <div className="card stack" style={{ padding: 'var(--space-6)', gap: 'var(--space-3)' }}>
          <h1>Contract not found or you don&apos;t have access</h1>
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

  const hasCurrentDocument = (documents ?? []).some((doc) => doc.is_current);
  const ownerActions = canEdit(user, contract) ? (
    <>
      <SubmitButton
        contract={contract}
        hasCurrentDocument={hasCurrentDocument}
        onSubmitted={handleSubmitted}
        onConflictRefresh={refreshQuietly}
      />
      <Link to={`/contracts/${contract.id}/edit`} state={{ returnBack: true }} className="btn btn-secondary">
        Edit
      </Link>
      <Link to="?tab=documents" replace className="btn btn-secondary">
        Upload…
      </Link>
      {canDelete(user, contract) && <DeleteDraftButton contract={contract} />}
    </>
  ) : null;

  const rejection = contract.status === 'REJECTED' ? tracker?.approvals.find((a) => a.decision === 'REJECTED') : undefined;

  const tabs: { key: TabKey; label: string; panel: ReactNode }[] = [
    { key: 'tracker', label: 'Tracker', panel: <TrackerTab status={contract.status} tracker={tracker} /> },
    { key: 'details', label: 'Details', panel: <DetailsTab contract={contract} /> },
    {
      key: 'documents',
      label: documents ? `Documents (${documents.length})` : 'Documents',
      panel: <DocumentsTab contract={contract} onDocumentsChange={handleDocumentsChange} />,
    },
  ];
  if (canSeeAudit(user, contract)) {
    tabs.push({ key: 'audit', label: 'Audit trail', panel: <AuditTrailTab contractId={contract.id} /> });
  }
  const activeTab = tabs.find((t) => t.key === requestedTab) ?? tabs[0];

  return (
    <div className="page" style={{ gap: 'var(--space-4)' }}>
      {!cameFromApprovals && <BackLink fallback="/contracts" />}
      <ReviewQueueNav contractId={contract.id} fromQueue={cameFromApprovals} />
      {navState?.notice && <Banner tone="info">{navState.notice}</Banner>}
      {submitBanner && <Banner tone="info">{submitBanner}</Banner>}
      {syncError && <Banner tone="warning">{syncError}</Banner>}
      {conflict && (
        <Banner
          tone="warning"
          action={{
            label: 'Refresh',
            onClick: () => {
              setConflict(false);
              void refreshQuietly();
            },
          }}
        >
          This contract changed since you opened it.
        </Banner>
      )}

      <div className="card stack" style={{ padding: 'var(--space-6)', gap: 'var(--space-4)' }}>
        <ContractHeader contract={contract} />
        <ActionBar
          ref={actionBarRef}
          user={user}
          contract={contract}
          tracker={tracker}
          ownerActions={ownerActions}
          refresh={refreshAfterAction}
          onConflict={() => setConflict(true)}
        />
      </div>

      {rejection && (
        <Banner tone="danger">
          <strong>
            Rejected by {STEP_LABEL[rejection.step]}
            {rejection.by ? ` (${rejection.by})` : ''}
            {rejection.at ? ` on ${formatDate(rejection.at)}` : ''}
          </strong>
          {rejection.comment && <div>{rejection.comment}</div>}
        </Banner>
      )}

      <div className="card" style={{ padding: 'var(--space-4) var(--space-6) var(--space-6)' }}>
        <div className="tabs" role="tablist" aria-label="Contract sections">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={t.key === activeTab.key}
              aria-controls={`panel-${t.key}`}
              className={`tab${t.key === activeTab.key ? ' active' : ''}`}
              onClick={() => {
                const next = new URLSearchParams(params);
                next.set('tab', t.key);
                setParams(next, { replace: true });
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`panel-${activeTab.key}`} aria-labelledby={`tab-${activeTab.key}`} className="tab-panel">
          {activeTab.panel}
        </div>
      </div>
    </div>
  );
}
