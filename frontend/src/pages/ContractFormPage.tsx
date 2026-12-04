import { useEffect, useState, type ChangeEvent, type FocusEvent, type MouseEvent, type SubmitEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import * as api from '../api';
import { ApiError } from '../api';
import { useAuth } from '../auth/useAuth';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ACCESS_LABELS, DOCUMENT_ACCEPT, documentFileError } from '../components/contract/documentFile';
import { useToast } from '../components/useToast';
import { canEdit } from '../permissions';
import type { AccessRole, Contract, ContractDetail, ContractDocument, ContractInput, Supplier } from '../type';

type SaveMode = 'draft' | 'submit';

const MISSING_DOCUMENT = 'Choose the contract document to submit';

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : 'unexpected error';
}

interface FormState {
  contract_kind: 'STANDALONE' | 'MASTER';
  supplier_id: string;
  title: string;
  contract_type: string;
  value_usd: string;
  value_ceiling_usd: string;
  start_date: string;
  end_date: string;
  notice_days: string;
  auto_renew: boolean;
}

const INITIAL_STATE: FormState = {
  contract_kind: 'STANDALONE',
  supplier_id: '',
  title: '',
  contract_type: 'SUPPLY',
  value_usd: '',
  value_ceiling_usd: '',
  start_date: '',
  end_date: '',
  notice_days: '30',
  auto_renew: false,
};

export function ContractFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [savedForm, setSavedForm] = useState<FormState>(INITIAL_STATE);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [existing, setExisting] = useState<ContractDetail | null>(null);
  const [currentDocument, setCurrentDocument] = useState<ContractDocument | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [accessRole, setAccessRole] = useState<AccessRole>('ALL');
  const [fileError, setFileError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [bannerError, setBannerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setBannerError('');
      try {
        const supplierList = await api.listSuppliers();
        if (!active) return;
        setSuppliers(supplierList);

        if (id) {
          const [contract, documents] = await Promise.all([
            api.getContract(id),
            api.listDocuments(id).catch(() => [] as ContractDocument[]),
          ]);
          if (!active) return;
          if (user && !canEdit(user, contract)) {
            navigate(`/contracts/${id}`, { replace: true, state: { notice: 'Only the owner can edit a Draft.' } });
            return;
          }
          setExisting(contract);
          setCurrentDocument(documents.find((d) => d.is_current) ?? null);
          const loaded: FormState = {
            contract_kind: contract.contract_kind === 'MASTER' ? 'MASTER' : 'STANDALONE',
            supplier_id: contract.supplier.id,
            title: contract.title,
            contract_type: contract.contract_type,
            value_usd: contract.value_usd,
            value_ceiling_usd: contract.value_ceiling_usd ?? '',
            start_date: contract.start_date,
            end_date: contract.end_date,
            notice_days: String(contract.notice_days),
            auto_renew: contract.auto_renew,
          };
          setForm(loaded);
          setSavedForm(loaded);
        } else {
          const blank = { ...INITIAL_STATE, supplier_id: supplierList[0]?.id || '' };
          setForm(blank);
          setSavedForm(blank);
        }
      } catch (err) {
        if (!active) return;
        setBannerError(err instanceof Error ? err.message : 'Failed to load form data');
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id, user, navigate]);

  const dirty =
    file !== null || (Object.keys(form) as (keyof FormState)[]).some((key) => form[key] !== savedForm[key]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const cancelTo = isEdit && id ? `/contracts/${id}` : '/contracts';
  /** Opened from the detail page: go back to it so it isn't stacked twice and its Back link still works. */
  const returnBack = isEdit && (location.state as { returnBack?: boolean } | null)?.returnBack === true;

  function returnToDetail(detail: string) {
    if (returnBack) navigate(-1);
    else navigate(detail);
  }

  function handleCancel(e: MouseEvent) {
    if (dirty) {
      e.preventDefault();
      setConfirmLeave(true);
    } else if (returnBack) {
      e.preventDefault();
      navigate(-1);
    }
  }

  function handleBlur(e: FocusEvent<HTMLFormElement>) {
    const field = e.target as EventTarget;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
    const { name } = field;
    if (!name || !(name in form)) return;
    const message = validateClient()[name];
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (message) next[name] = message;
      else delete next[name];
      return next;
    });
  }

  function handleChange(e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value, type } = e.target;
    const checked = e.target instanceof HTMLInputElement ? e.target.checked : false;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    }
  }

  function validateClient(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (!form.supplier_id) errors.supplier_id = 'Select an active supplier';
    if (!form.title.trim()) errors.title = 'Title is required';
    if (!form.contract_type.trim()) errors.contract_type = 'Contract type is required';
    if (form.value_usd === '' || Number(form.value_usd) < 0) {
      errors.value_usd = 'Value must be 0 or greater';
    }
    if (form.value_ceiling_usd !== '' && Number(form.value_ceiling_usd) < 0) {
      errors.value_ceiling_usd = 'Ceiling must be 0 or greater';
    }
    if (!form.start_date) errors.start_date = 'Start date is required';
    if (!form.end_date) errors.end_date = 'End date is required';
    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      errors.end_date = 'End date must be on or after start date';
    }
    const notice = Number(form.notice_days);
    if (!Number.isInteger(notice) || notice < 0 || notice > 3650) {
      errors.notice_days = 'Notice days must be between 0 and 3650';
    }
    return errors;
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null;
    const error = picked ? documentFileError(picked) : null;
    setFileError(error ?? '');
    setFile(error ? null : picked);
  }

  /** Shows every problem in place. Submitting also needs a document: a newly chosen one or the current one. */
  function checkBeforeSave(mode: SaveMode): boolean {
    const clientErrors = validateClient();
    setFieldErrors(clientErrors);
    let docError = '';
    if (mode === 'submit' && !file) docError = fileError || (currentDocument ? '' : MISSING_DOCUMENT);
    if (docError) setFileError(docError);
    return Object.keys(clientErrors).length === 0 && !docError;
  }

  function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    if (checkBeforeSave('draft')) void persist('draft');
  }

  function handleSubmitClick() {
    if (checkBeforeSave('submit')) setConfirmSubmit(true);
  }

  /**
   * Saves the contract, uploads the chosen document, then submits if asked. The calls aren't one
   * transaction, so once the contract exists any later failure lands on it instead of retrying here,
   * which would create a second contract.
   */
  async function persist(mode: SaveMode) {
    setBannerError('');
    setSaving(true);

    const payload: ContractInput = {
      contract_kind: form.contract_kind,
      supplier_id: form.supplier_id,
      title: form.title.trim(),
      contract_type: form.contract_type.trim(),
      value_usd: form.value_usd,
      value_ceiling_usd: form.value_ceiling_usd === '' ? null : form.value_ceiling_usd,
      start_date: form.start_date,
      end_date: form.end_date,
      notice_days: Number(form.notice_days),
      auto_renew: form.auto_renew,
    };

    let saved: Contract;
    try {
      saved = isEdit && id ? await api.updateContract(id, payload) : await api.createContract(payload);
    } catch (err) {
      setConfirmSubmit(false);
      setSaving(false);
      if (err instanceof ApiError) {
        setBannerError(err.message);
        if (err.fields?.length) {
          const mapped: Record<string, string> = {};
          for (const f of err.fields) mapped[f.field] = f.message;
          setFieldErrors(mapped);
        }
      } else {
        setBannerError('Unable to save contract request');
      }
      return;
    }

    const detail = `/contracts/${saved.id}`;
    const number = saved.contract_number;

    if (file) {
      try {
        await api.uploadDocument(saved.id, file, accessRole);
      } catch (err) {
        navigate(`${detail}?tab=documents`, {
          state: {
            notice: `${number} is saved as a draft, but the document didn't upload (${messageOf(err)}). Upload it here, then submit.`,
          },
        });
        return;
      }
    }

    if (mode === 'submit') {
      try {
        await api.submitContract(saved.id);
      } catch (err) {
        navigate(detail, {
          state: { notice: `${number} is saved as a draft, but it wasn't submitted (${messageOf(err)}).` },
        });
        return;
      }
      toast.success(`${number} submitted for approval`);
      returnToDetail(detail);
      return;
    }

    if (isEdit) {
      toast.success('Changes saved');
      returnToDetail(detail);
    } else if (file) {
      navigate(detail, { state: { notice: 'Draft saved with its document. Submit it when you’re ready.' } });
    } else {
      navigate(`${detail}?tab=documents`, {
        state: { notice: 'Next: upload the contract document, then submit.' },
      });
    }
  }

  async function handleDeleteDraft() {
    if (!id || !existing) return;
    setDeleting(true);
    setBannerError('');
    try {
      await api.deleteContract(id);
      setConfirmDelete(false);
      toast.success('Draft deleted');
      navigate('/contracts');
    } catch (err) {
      setConfirmDelete(false);
      setBannerError(err instanceof Error ? err.message : 'Unable to delete draft');
      setDeleting(false);
    }
  }

  const readOnlyDraftReason =
    isEdit && existing
      ? existing.status !== 'DRAFT'
        ? `This contract is ${existing.status}. Only Draft contracts can be edited.`
        : user && existing.owner.id !== user.id
          ? 'Only the contract owner can edit this draft.'
          : ''
      : '';

  if (loading) {
    return (
      <div className="page">
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <div className="skeleton" style={{ height: 24, width: 220, marginBottom: 16 }} />
          <div className="skeleton" style={{ height: 240 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="page" style={{ maxWidth: 760 }}>
      <div className="row wrap">
        <div className="stack-tight">
          <h1>{isEdit ? `Edit Draft ${existing?.contract_number ?? ''}` : 'New Contract Request'}</h1>
          <p className="muted">
            {isEdit
              ? 'Update the details or replace the document, then save or submit for review.'
              : 'Fill in the details and attach the contract document. Save a draft to check it later, or submit it for approval.'}
          </p>
        </div>
        <div className="spacer" />
        <Link to={cancelTo} className="btn btn-secondary" onClick={handleCancel}>
          Cancel
        </Link>
      </div>

      {bannerError && (
        <div className="notice" role="alert">
          {bannerError}
        </div>
      )}

      {readOnlyDraftReason && (
        <div className="notice" role="status">
          {readOnlyDraftReason}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        onBlur={handleBlur}
        className="card stack"
        style={{ padding: 'var(--space-6)', gap: 'var(--space-4)' }}
        noValidate
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 'var(--space-4)',
          }}
        >
          <div className="field">
            <label htmlFor="contract_kind">Contract Kind</label>
            <select
              id="contract_kind"
              name="contract_kind"
              className="input"
              value={form.contract_kind}
              onChange={handleChange}
              disabled={Boolean(readOnlyDraftReason)}
            >
              <option value="STANDALONE">Standalone</option>
              <option value="MASTER">Master Agreement</option>
            </select>
            {fieldErrors.contract_kind && (
              <span className="field-error">{fieldErrors.contract_kind}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="supplier_id">Supplier *</label>
            <select
              id="supplier_id"
              name="supplier_id"
              className="input"
              value={form.supplier_id}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.supplier_id)}
              disabled={Boolean(readOnlyDraftReason)}
            >
              <option value="">-- Select an active supplier --</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.category ? `(${s.category})` : ''}
                </option>
              ))}
            </select>
            {fieldErrors.supplier_id && (
              <span className="field-error">{fieldErrors.supplier_id}</span>
            )}
          </div>
        </div>

        <div className="field">
          <label htmlFor="title">Contract Title *</label>
          <input
            id="title"
            name="title"
            className="input"
            maxLength={200}
            placeholder="e.g., Annual Cloud Hosting Agreement"
            value={form.title}
            onChange={handleChange}
            aria-invalid={Boolean(fieldErrors.title)}
            disabled={Boolean(readOnlyDraftReason)}
          />
          {fieldErrors.title && <span className="field-error">{fieldErrors.title}</span>}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 'var(--space-4)',
          }}
        >
          <div className="field">
            <label htmlFor="contract_type">Contract Type *</label>
            <input
              id="contract_type"
              name="contract_type"
              className="input"
              maxLength={50}
              placeholder="e.g., SUPPLY, IT_SERVICES"
              value={form.contract_type}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.contract_type)}
              disabled={Boolean(readOnlyDraftReason)}
            />
            {fieldErrors.contract_type && (
              <span className="field-error">{fieldErrors.contract_type}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="value_usd">Contract Value (USD) *</label>
            <input
              id="value_usd"
              name="value_usd"
              type="number"
              step="0.01"
              min="0"
              className="input num"
              placeholder="0.00"
              value={form.value_usd}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.value_usd)}
              disabled={Boolean(readOnlyDraftReason)}
            />
            {fieldErrors.value_usd && <span className="field-error">{fieldErrors.value_usd}</span>}
          </div>

          {form.contract_kind === 'MASTER' && (
            <div className="field">
              <label htmlFor="value_ceiling_usd">Master Value Ceiling (USD)</label>
              <input
                id="value_ceiling_usd"
                name="value_ceiling_usd"
                type="number"
                step="0.01"
                min="0"
                className="input num"
                placeholder="Optional ceiling"
                value={form.value_ceiling_usd}
                onChange={handleChange}
                aria-invalid={Boolean(fieldErrors.value_ceiling_usd)}
                disabled={Boolean(readOnlyDraftReason)}
              />
              {fieldErrors.value_ceiling_usd && (
                <span className="field-error">{fieldErrors.value_ceiling_usd}</span>
              )}
            </div>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 'var(--space-4)',
          }}
        >
          <div className="field">
            <label htmlFor="start_date">Start Date *</label>
            <input
              id="start_date"
              name="start_date"
              type="date"
              className="input"
              value={form.start_date}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.start_date)}
              disabled={Boolean(readOnlyDraftReason)}
            />
            {fieldErrors.start_date && (
              <span className="field-error">{fieldErrors.start_date}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="end_date">End Date *</label>
            <input
              id="end_date"
              name="end_date"
              type="date"
              className="input"
              value={form.end_date}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.end_date)}
              disabled={Boolean(readOnlyDraftReason)}
            />
            {fieldErrors.end_date && <span className="field-error">{fieldErrors.end_date}</span>}
          </div>

          <div className="field">
            <label htmlFor="notice_days">Notice Period (Days)</label>
            <input
              id="notice_days"
              name="notice_days"
              type="number"
              min="0"
              max="3650"
              className="input num"
              value={form.notice_days}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.notice_days)}
              disabled={Boolean(readOnlyDraftReason)}
            />
            {fieldErrors.notice_days && (
              <span className="field-error">{fieldErrors.notice_days}</span>
            )}
          </div>
        </div>

        <label className="row" style={{ gap: 'var(--space-2)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            name="auto_renew"
            checked={form.auto_renew}
            onChange={handleChange}
            disabled={Boolean(readOnlyDraftReason)}
          />
          <span>Auto-renew at end of term</span>
        </label>

        <fieldset className="form-section" disabled={Boolean(readOnlyDraftReason)}>
          <legend>Contract document</legend>
          {currentDocument && (
            <p className="muted">
              Current: <strong>{currentDocument.file_name}</strong> (v{currentDocument.version},{' '}
              {ACCESS_LABELS[currentDocument.access_role]}). Choose a file only to replace it.
            </p>
          )}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 'var(--space-4)',
            }}
          >
            <div className="field">
              <label htmlFor="contract_document">
                {currentDocument ? 'Replace document' : 'Document'} (PDF, DOC, DOCX · max 10 MB)
              </label>
              <input
                id="contract_document"
                type="file"
                accept={DOCUMENT_ACCEPT}
                className="input"
                style={{ paddingTop: 5 }}
                onChange={handleFileChange}
                aria-invalid={Boolean(fileError)}
                aria-describedby={fileError ? 'contract_document-error' : 'contract_document-hint'}
              />
              {fileError ? (
                <span id="contract_document-error" className="field-error">{fileError}</span>
              ) : (
                <span id="contract_document-hint" className="subtle">
                  Needed to submit. You can also save the draft now and attach it later.
                </span>
              )}
            </div>
            <div className="field">
              <label htmlFor="contract_document_access">Visibility / Access</label>
              <select
                id="contract_document_access"
                className="input"
                value={accessRole}
                onChange={(e) => setAccessRole(e.target.value as AccessRole)}
              >
                {(Object.keys(ACCESS_LABELS) as AccessRole[]).map((role) => (
                  <option key={role} value={role}>{ACCESS_LABELS[role]}</option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>

        <div className="action-bar row wrap">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || deleting || Boolean(readOnlyDraftReason)}
          >
            {saving && !confirmSubmit ? 'Saving...' : isEdit ? 'Save Changes' : 'Save Draft'}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleSubmitClick}
            disabled={saving || deleting || Boolean(readOnlyDraftReason)}
          >
            Submit for approval
          </button>

          <Link to={cancelTo} className="btn btn-ghost" onClick={handleCancel}>
            Cancel
          </Link>

          <div className="spacer" />

          {isEdit && existing?.status === 'DRAFT' && existing.round === 0 && !readOnlyDraftReason && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setConfirmDelete(true)}
              disabled={saving || deleting}
            >
              Delete Draft
            </button>
          )}
        </div>
      </form>

      <ConfirmDialog
        open={confirmLeave}
        title="Leave without saving?"
        confirmLabel="Leave"
        tone="danger"
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => returnToDetail(cancelTo)}
      >
        <p>Your changes to this contract will be lost.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmSubmit}
        title={existing ? `Submit ${existing.contract_number} for approval?` : 'Submit for approval?'}
        confirmLabel="Submit for approval"
        onCancel={() => setConfirmSubmit(false)}
        onConfirm={() => persist('submit')}
      >
        <p>
          The contract is saved
          {file ? <> with <strong>{file.name}</strong></> : currentDocument ? <> with <strong>{currentDocument.file_name}</strong></> : null}
          {' '}and sent to <strong>Procurement Review</strong>. You can&apos;t edit it until it&apos;s returned.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmDelete}
        title={`Delete draft ${existing?.contract_number ?? ''}?`}
        confirmLabel="Delete draft"
        tone="danger"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDeleteDraft}
      >
        <p>The draft and its documents are removed. This cannot be undone.</p>
      </ConfirmDialog>
    </div>
  );
}