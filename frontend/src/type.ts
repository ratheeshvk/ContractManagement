// Shapes mirror backend/*/models.py. UUIDs, dates and datetimes arrive as ISO strings;
// Decimal money values arrive as strings (e.g. "125000.00").

export interface HealthStatus {
  status: string;
}

export const CONTRACT_STATUSES = [
  'DRAFT',
  'PROCUREMENT_REVIEW',
  'LEGAL_FINANCE_REVIEW',
  'APPROVED',
  'ACTIVE',
  'REJECTED',
] as const;

export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export type Decision = 'PENDING' | 'APPROVED' | 'REJECTED';

export const ROLES = ['REQUESTER', 'PROCUREMENT', 'LEGAL', 'FINANCE', 'AUDITOR'] as const;

export type Role = (typeof ROLES)[number];

export type ApprovalStepName = 'PROCUREMENT' | 'LEGAL' | 'FINANCE';

export type ContractKind = 'STANDALONE' | 'MASTER' | 'CHILD';

export type AccessRole = 'ALL' | 'LEGAL' | 'FINANCE';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    status: number;
    fields?: { field: string; message: string }[];
  };
}

// ---- auth (backend/auth/models.py) ----

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface LoginResponse {
  access_token: string;
  token_type: 'bearer';
  user: User;
}

// ---- contracts (backend/contracts/models.py) ----

export interface Person {
  id: string;
  name: string;
}

export interface ContractInput {
  contract_kind?: 'STANDALONE' | 'MASTER';
  supplier_id: string;
  title: string;
  contract_type: string;
  value_usd: number | string;
  value_ceiling_usd?: number | string | null;
  start_date: string;
  end_date: string;
  notice_days?: number;
  auto_renew?: boolean;
}

export interface Contract {
  id: string;
  contract_number: string;
  contract_kind: ContractKind;
  status: ContractStatus;
  round: number;
  supplier_id: string;
  title: string;
  contract_type: string;
  value_usd: string;
  value_ceiling_usd: string | null;
  start_date: string;
  end_date: string;
  notice_days: number;
  auto_renew: boolean;
  owner: Person;
  executed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Supplier {
  id: string;
  name: string;
  category: string | null;
}

export interface PendingApproval {
  id: string;
  contract_id: string;
  contract_number: string;
  title: string;
  supplier_name: string;
  round: number;
  step: ApprovalStepName;
  decision: Decision;
  created_at: string;
}

export interface DecisionResult {
  contract_id: string;
  status: ContractStatus;
}

export interface TransitionResult {
  id: string;
  contract_number: string;
  status: ContractStatus;
  round: number;
}

// ---- tracker (backend/tracker/models.py) ----

export interface ParentSummary {
  id: string;
  contract_number: string;
}

/** Who the contract is with now: one PENDING step of the current round. */
export interface Holder {
  step: ApprovalStepName;
  role: Role;
  user: string | null;
}

export interface ApprovalStep {
  round: number;
  step: ApprovalStepName;
  decision: Decision;
  by: string | null;
  at: string | null;
  comment: string | null;
}

export interface ContractSummary {
  id: string;
  contract_number: string;
  contract_kind: ContractKind;
  title: string;
  supplier: string;
  owner: Person;
  status: ContractStatus;
  value_usd: string;
  with: Holder[];
  waiting_days: number | null;
  updated_at: string;
}

/** An Active contract ending within 90 days: it auto-renews, or it expires. */
export interface EndingContract {
  id: string;
  contract_number: string;
  title: string;
  supplier: string;
  owner: Person;
  end_date: string;
  notice_days: number;
  auto_renew: boolean;
  /** Last day to give notice: end_date - notice_days. */
  notice_date: string;
  days_left: number;
}

export interface Dashboard {
  unread_notifications: number;
  counts_by_status: Record<ContractStatus, number>;
  my_pending: PendingApproval[];
  recent_contracts: ContractSummary[];
  ending_soon: EndingContract[];
}

export interface Notification {
  id: string;
  type: 'STEP_ASSIGNED' | 'STEP_APPROVED' | 'STEP_REJECTED' | 'READY_TO_EXECUTE';
  contract_id: string | null;
  contract_number: string | null;
  message: string;
  is_read: boolean;
  created_at: string;
  read_at: string | null;
}

export interface ContractDetail {
  id: string;
  contract_number: string;
  contract_kind: ContractKind;
  status: ContractStatus;
  round: number;
  title: string;
  contract_type: string;
  supplier: Person;
  owner: Person;
  parent: ParentSummary | null;
  value_usd: string;
  value_ceiling_usd: string | null;
  start_date: string;
  end_date: string;
  notice_days: number;
  auto_renew: boolean;
  executed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Tracker {
  id: string;
  contract_number: string;
  contract_kind: ContractKind;
  title: string;
  status: ContractStatus;
  round: number;
  with: Holder[];
  waiting_days: number | null;
  approvals: ApprovalStep[];
  history: ApprovalStep[];
  parent: ParentSummary | null;
}

export interface ContractListQuery {
  status?: ContractStatus;
  kind?: ContractKind;
  limit?: number;
  offset?: number;
}

// ---- documents (backend/documents/models.py) ----

export interface ContractDocument {
  id: string;
  contract_id: string;
  version: number;
  file_name: string;
  access_role: AccessRole;
  is_current: boolean;
  status: 'CURRENT' | 'SUPERSEDED';
  uploaded_by: Person;
  uploaded_at: string;
}

export interface DownloadedFile {
  blob: Blob;
  fileName: string;
}

// ---- audit (backend/audit_trail/models.py) ----

export type AuditResult = 'ALLOWED' | 'DENIED';

export interface AuditEntry {
  id: number;
  contract_id: string | null;
  contract_number: string | null;
  actor: Person;
  action: string;
  from_status: ContractStatus | null;
  to_status: ContractStatus | null;
  result: AuditResult;
  detail: Record<string, unknown>;
  created_at: string;
}

export interface AuditQuery {
  from?: string;
  to?: string;
  result?: AuditResult;
  contract_id?: string;
  limit?: number;
  offset?: number;
}
