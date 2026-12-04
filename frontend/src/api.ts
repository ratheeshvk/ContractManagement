import type {
  AccessRole,
  ApiErrorBody,
  AuditEntry,
  AuditQuery,
  Contract,
  ContractDetail,
  ContractDocument,
  ContractInput,
  ContractListQuery,
  ContractSummary,
  Dashboard,
  DecisionResult,
  DownloadedFile,
  HealthStatus,
  LoginResponse,
  Notification,
  PendingApproval,
  Supplier,
  Tracker,
  TransitionResult,
  User,
} from './type';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

export const TOKEN_KEY = 'clm-token';
export const SESSION_EXPIRED_KEY = 'clm-session-expired';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: { field: string; message: string }[];

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: { field: string; message: string }[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

// ---- token storage ----

export function getToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

// ---- 401 handling ----

type UnauthorizedHandler = () => void;

export function loginPathFor(pathname: string, search = ''): string {
  if (pathname === '/' || pathname.startsWith('/login')) return '/login';
  return `/login?next=${encodeURIComponent(`${pathname}${search}`)}`;
}

const defaultUnauthorized: UnauthorizedHandler = () => {
  window.location.assign(loginPathFor(window.location.pathname, window.location.search));
};

let unauthorizedHandler: UnauthorizedHandler = defaultUnauthorized;

/** The AuthProvider swaps in a router-aware handler; returns a function that restores the default. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler): () => void {
  unauthorizedHandler = handler;
  return () => {
    unauthorizedHandler = defaultUnauthorized;
  };
}

function handleUnauthorized(): void {
  clearToken();
  sessionStorage.setItem(SESSION_EXPIRED_KEY, '1');
  unauthorizedHandler();
}

// ---- request core ----

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string') headers.set('Content-Type', 'application/json');

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', "Can't reach the server");
  }

  if (res.ok) return res;

  const body = (await res.json().catch(() => null)) as Partial<ApiErrorBody> | null;
  const err = body?.error;
  const error = new ApiError(
    err?.status ?? res.status,
    err?.code ?? 'ERROR',
    err?.message ?? `${res.status} ${res.statusText}`.trim(),
    err?.fields,
  );
  // A 401 on login itself means "unknown email", not an expired session.
  if (res.status === 401 && token) handleUnauthorized();
  throw error;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await send(path, init);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

function json(method: string, body?: unknown): RequestInit {
  return { method, body: body === undefined ? undefined : JSON.stringify(body) };
}

function query(params: object): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') qs.set(key, String(value));
  }
  const s = qs.toString();
  return s ? `?${s}` : '';
}

function fileNameFrom(res: Response, fallback: string): string {
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const encoded = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(disposition);
  if (encoded) return decodeURIComponent(encoded[1].replace(/"/g, ''));
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  return plain ? plain[1] : fallback;
}

// ---- health ----

export function fetchHealth(): Promise<HealthStatus> {
  return request<HealthStatus>('/health');
}

// ---- auth (US-10) ----

export function login(email: string): Promise<LoginResponse> {
  return request<LoginResponse>('/api/auth/login', json('POST', { email }));
}

export function getMe(): Promise<User> {
  return request<User>('/api/me');
}

// ---- contracts and tracker (US-01, US-08) ----

export function listContracts(params: ContractListQuery = {}): Promise<ContractSummary[]> {
  return request<ContractSummary[]>(`/api/contracts${query(params)}`);
}

export function getContract(id: string): Promise<ContractDetail> {
  return request<ContractDetail>(`/api/contracts/${id}`);
}

export function getTracker(id: string): Promise<Tracker> {
  return request<Tracker>(`/api/contracts/${id}/tracker`);
}

export function createContract(input: ContractInput): Promise<Contract> {
  return request<Contract>('/api/contracts', json('POST', input));
}

export function updateContract(id: string, input: ContractInput): Promise<Contract> {
  return request<Contract>(`/api/contracts/${id}`, json('PUT', input));
}

export function deleteContract(id: string): Promise<void> {
  return request<void>(`/api/contracts/${id}`, { method: 'DELETE' });
}

export function listSuppliers(): Promise<Supplier[]> {
  return request<Supplier[]>('/api/suppliers');
}

// ---- documents (US-02) ----

export function listDocuments(contractId: string): Promise<ContractDocument[]> {
  return request<ContractDocument[]>(`/api/contracts/${contractId}/documents`);
}

export function uploadDocument(
  contractId: string,
  file: File,
  accessRole: AccessRole = 'ALL',
): Promise<ContractDocument> {
  const form = new FormData();
  form.append('file', file);
  form.append('access_role', accessRole);
  return request<ContractDocument>(`/api/contracts/${contractId}/documents`, {
    method: 'POST',
    body: form,
  });
}

export async function downloadDocument(docId: string): Promise<DownloadedFile> {
  const res = await send(`/api/documents/${docId}/download`);
  return { blob: await res.blob(), fileName: fileNameFrom(res, 'document') };
}

// ---- workflow (US-03, US-04, US-05, US-07) ----

export function submitContract(id: string): Promise<Contract> {
  return request<Contract>(`/api/contracts/${id}/submit`, { method: 'POST' });
}

export function approveContract(id: string): Promise<DecisionResult> {
  return request<DecisionResult>(`/api/contracts/${id}/approve`, { method: 'POST' });
}

export function rejectContract(id: string, comment: string): Promise<DecisionResult> {
  return request<DecisionResult>(`/api/contracts/${id}/reject`, json('POST', { comment }));
}

export function reviseContract(id: string): Promise<TransitionResult> {
  return request<TransitionResult>(`/api/contracts/${id}/revise`, { method: 'POST' });
}

export function executeContract(id: string): Promise<Contract> {
  return request<Contract>(`/api/contracts/${id}/execute`, { method: 'POST' });
}

export function listPendingApprovals(): Promise<PendingApproval[]> {
  return request<PendingApproval[]>('/api/approvals/pending');
}

export function getDashboard(): Promise<Dashboard> {
  return request<Dashboard>('/api/dashboard');
}

export function listNotifications(unread?: boolean): Promise<Notification[]> {
  return request<Notification[]>(`/api/notifications${query({ unread })}`);
}

export function markNotificationRead(id: string): Promise<Notification> {
  return request<Notification>(`/api/notifications/${id}/read`, { method: 'POST' });
}

export function markAllNotificationsRead(): Promise<{ updated: number }> {
  return request<{ updated: number }>('/api/notifications/read-all', { method: 'POST' });
}

// ---- audit (US-11) ----

export function getContractAudit(contractId: string): Promise<AuditEntry[]> {
  return request<AuditEntry[]>(`/api/contracts/${contractId}/audit`);
}

export function searchAudit(params: AuditQuery = {}): Promise<AuditEntry[]> {
  return request<AuditEntry[]>(`/api/audit${query(params)}`);
}