import { useEffect, useState, type ChangeEvent, type FocusEvent, type MouseEvent, type SubmitEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as api from '../api';
import { ApiError } from '../api';
import { useAuth } from '../auth/useAuth';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useToast } from '../components/useToast';
import { canEdit } from '../permissions';
import type { ContractDetail, ContractInput, Supplier } from '../type';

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
  const { user } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [savedForm, setSavedForm] = useState<FormState>(INITIAL_STATE);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [existing, setExisting] = useState<ContractDetail | null>(null);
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
          const contract = await api.getContract(id);
          if (!active) return;
          if (user && !canEdit(user, contract)) {
            navigate(`/contracts/${id}`, { replace: true, state: { notice: 'Only the owner can edit a Draft.' } });
            return;
          }
          setExisting(contract);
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

  const dirty = (Object.keys(form) as (keyof FormState)[]).some((key) => form[key] !== savedForm[key]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const cancelTo = isEdit && id ? `/contracts/${id}` : '/contracts';

  function handleCancel(e: MouseEvent) {
    if (!dirty) return;
    e.preventDefault();
    setConfirmLeave(true);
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

  async function handleSubmit(e: SubmitEvent) {
    e.preventDefault();
    setBannerError('');
    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setSaving(true);
    setFieldErrors({});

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

    try {
      if (isEdit && id) {
        const saved = await api.updateContract(id, payload);
        toast.success('Changes saved');
        navigate(`/contracts/${saved.id}`);
      } else {
        const saved = await api.createContract(payload);
        navigate(`/contracts/${saved.id}?tab=documents`, {
          state: { notice: 'Next: upload the contract document, then submit.' },
        });
      }
    } catch (err) {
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
    } finally {
      setSaving(false);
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
              ? 'Update contract request details before submitting for review.'
              : 'Create a new draft contract request. You can upload documents after saving.'}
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

        <div className="action-bar row wrap">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || deleting || Boolean(readOnlyDraftReason)}
          >
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Save Draft'}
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
        onConfirm={() => navigate(cancelTo)}
      >
        <p>Your changes to this contract will be lost.</p>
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