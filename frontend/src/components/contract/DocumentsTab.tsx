import { useEffect, useRef, useState, type ChangeEvent, type SubmitEvent } from 'react';
import * as api from '../../api';
import { ApiError } from '../../api';
import { useAuth } from '../../auth/useAuth';
import type { AccessRole, ContractDetail, ContractDocument } from '../../type';
import { useToast } from '../useToast';

interface DocumentsTabProps {
  contract: ContractDetail;
  onDocumentsChange?: (docs: ContractDocument[]) => void;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx'];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ACCESS_LABELS: Record<AccessRole, string> = {
  ALL: 'All',
  LEGAL: 'Legal only',
  FINANCE: 'Finance only',
};

function hasAllowedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DocumentsTab({ contract, onDocumentsChange }: DocumentsTabProps) {
  const { user } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [documents, setDocuments] = useState<ContractDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [accessRole, setAccessRole] = useState<AccessRole>('ALL');
  const [fileError, setFileError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [uploading, setUploading] = useState(false);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState('');

  const isOwner = Boolean(user && user.role === 'REQUESTER' && contract.owner.id === user.id);
  const canUpload = isOwner && contract.status === 'DRAFT';

  useEffect(() => {
    let active = true;

    async function fetchDocuments() {
      setLoading(true);
      setLoadError('');
      try {
        const list = await api.listDocuments(contract.id);
        if (!active) return;
        setDocuments(list);
        onDocumentsChange?.(list);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load contract documents.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchDocuments();
    return () => {
      active = false;
    };
  }, [contract.id, onDocumentsChange]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setFileError('');
    setUploadError('');
    setUploadSuccess('');

    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!hasAllowedExtension(file.name)) {
      setSelectedFile(null);
      setFileError('Only PDF, DOC and DOCX files can be uploaded');
      return;
    }

    if (file.size === 0) {
      setSelectedFile(null);
      setFileError('The file is empty');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setFileError('The file is larger than 10 MB');
      return;
    }

    setSelectedFile(file);
  }

  async function handleUpload(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setFileError('');
    setUploadError('');
    setUploadSuccess('');

    if (!selectedFile) {
      setFileError('Choose a file to upload');
      return;
    }

    if (!hasAllowedExtension(selectedFile.name)) {
      setFileError('Only PDF, DOC and DOCX files can be uploaded');
      return;
    }

    setUploading(true);
    try {
      const created = await api.uploadDocument(contract.id, selectedFile, accessRole);
      const refreshed = await api.listDocuments(contract.id);
      setDocuments(refreshed);
      onDocumentsChange?.(refreshed);

      setSelectedFile(null);
      setAccessRole('ALL');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadSuccess(`Uploaded ${created.file_name} as v${created.version} (Current).`);
      toast.success(`v${created.version} uploaded`);
    } catch (err) {
      if (err instanceof ApiError) {
        setUploadError(err.message);
      } else {
        setUploadError('Failed to upload document.');
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc: ContractDocument) {
    setDownloadError('');
    setDownloadingId(doc.id);
    try {
      const { blob, fileName } = await api.downloadDocument(doc.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName || doc.file_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : `Unable to download ${doc.file_name}.`,
      );
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="stack" style={{ gap: 'var(--space-4)' }}>
      {canUpload ? (
        <form
          onSubmit={handleUpload}
          className="card stack"
          style={{ padding: 'var(--space-4)', gap: 'var(--space-3)' }}
          noValidate
        >
          <div className="stack-tight">
            <h3>Upload Contract Document</h3>
            <p className="subtle">
              Accepted formats: PDF, DOC, DOCX (max 10 MB). Uploading a new version supersedes the
              previous current document.
            </p>
          </div>

          {uploadError && (
            <div className="notice" role="alert">
              {uploadError}
            </div>
          )}

          {uploadSuccess && (
            <div
              role="status"
              style={{
                padding: 'var(--space-2) var(--space-3)',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--status-approved-bg)',
                color: 'var(--status-approved-fg)',
                fontSize: 'var(--text-sm)',
              }}
            >
              {uploadSuccess}
            </div>
          )}

          <div
            className="row wrap"
            style={{ alignItems: 'flex-end', gap: 'var(--space-3)' }}
          >
            <div className="field" style={{ flex: '1 1 280px' }}>
              <label htmlFor="contract-doc-file">Document File (.pdf, .doc, .docx) *</label>
              <input
                ref={fileInputRef}
                id="contract-doc-file"
                type="file"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="input"
                style={{ paddingTop: 5 }}
                onChange={handleFileChange}
                aria-invalid={Boolean(fileError)}
                disabled={uploading}
              />
            </div>

            <div className="field" style={{ minWidth: 180 }}>
              <label htmlFor="contract-doc-access">Visibility / Access</label>
              <select
                id="contract-doc-access"
                className="input"
                value={accessRole}
                onChange={(e) => setAccessRole(e.target.value as AccessRole)}
                disabled={uploading}
              >
                <option value="ALL">All</option>
                <option value="LEGAL">Legal only</option>
                <option value="FINANCE">Finance only</option>
              </select>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={uploading || !selectedFile}
            >
              {uploading ? 'Uploading...' : 'Upload Document'}
            </button>
          </div>

          {fileError && <span className="field-error">{fileError}</span>}
        </form>
      ) : (
        <div className="action-bar row wrap">
          <span className="muted" style={{ fontSize: 'var(--text-sm)' }}>
            {!isOwner
              ? 'Only the owner can upload documents to this contract.'
              : 'Documents can only be uploaded while the contract is a Draft.'}
          </span>
        </div>
      )}

      {downloadError && (
        <div className="notice" role="alert">
          {downloadError}
        </div>
      )}

      {loadError && (
        <div className="notice" role="alert">
          {loadError}
        </div>
      )}

      <div className="card" style={{ overflowX: 'auto' }}>
        {loading ? (
          <div className="stack" style={{ padding: 'var(--space-4)' }}>
            <div className="skeleton" style={{ height: 28 }} />
            <div className="skeleton" style={{ height: 28 }} />
            <div className="skeleton" style={{ height: 28 }} />
          </div>
        ) : documents.length === 0 ? (
          <div style={{ padding: 'var(--space-6)', textAlign: 'center' }}>
            <p className="muted">
              {canUpload
                ? 'No documents yet. Upload the contract document before submitting.'
                : 'No documents uploaded for this contract yet.'}
            </p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Version</th>
                <th>File</th>
                <th>Access</th>
                <th>Status</th>
                <th>Uploaded</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => {
                const isRestricted = doc.access_role !== 'ALL';
                return (
                  <tr
                    key={doc.id}
                    style={{
                      opacity: doc.is_current ? 1 : 0.65,
                    }}
                  >
                    <td className="num" style={{ fontWeight: doc.is_current ? 600 : 400 }}>
                      v{doc.version}
                    </td>
                    <td style={{ fontWeight: doc.is_current ? 500 : 400 }}>{doc.file_name}</td>
                    <td>
                      <span className="row" style={{ gap: 6, fontSize: 'var(--text-xs)' }}>
                        {isRestricted && <span aria-hidden="true">&#128274;</span>}
                        <span>{ACCESS_LABELS[doc.access_role]}</span>
                      </span>
                    </td>
                    <td>
                      {doc.is_current ? (
                        <span className="pill pill-active">Current</span>
                      ) : (
                        <span className="pill pill-draft">Superseded</span>
                      )}
                    </td>
                    <td className="muted" style={{ fontSize: 'var(--text-xs)' }}>
                      {doc.uploaded_by.name} &middot; {formatDateTime(doc.uploaded_at)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => void handleDownload(doc)}
                        disabled={downloadingId === doc.id}
                      >
                        {downloadingId === doc.id ? 'Downloading...' : 'Download'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}