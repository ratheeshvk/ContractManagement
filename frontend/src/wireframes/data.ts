import type { ContractStatus, Decision } from '../type';

export type Role = 'REQUESTER' | 'PROCUREMENT' | 'LEGAL' | 'FINANCE' | 'AUDITOR';
export type StepName = 'PROCUREMENT' | 'LEGAL' | 'FINANCE';
export type Screen = 'login' | 'contracts' | 'detail' | 'approvals' | 'new' | 'audit';
export type Tab = 'tracker' | 'details' | 'documents' | 'audit';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Step {
  step: StepName;
  decision: Decision;
  by?: string;
  at?: string;
  comment?: string;
}

export interface Doc {
  version: number;
  file: string;
  access: 'ALL' | 'LEGAL' | 'FINANCE';
  current: boolean;
  by: string;
  at: string;
}

export interface Contract {
  id: string;
  number: string;
  title: string;
  supplier: string;
  kind: 'STANDALONE' | 'MASTER' | 'CHILD';
  type: string;
  status: ContractStatus;
  value: number;
  ownerId: string;
  round: number;
  waitingDays: number | null;
  steps: Step[];
  history: Step[];
  docs: Doc[];
  start: string;
  end: string;
  noticeDays: number;
  autoRenew: boolean;
  executedAt?: string;
}

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  contract: string;
  from: string;
  to: string;
  result: 'ALLOWED' | 'DENIED';
  detail: string;
}

export const USERS: User[] = [
  { id: 'u-arun', name: 'Arun Kumar', email: 'requester1@northstar.test', role: 'REQUESTER' },
  { id: 'u-neha', name: 'Neha Patel', email: 'requester2@northstar.test', role: 'REQUESTER' },
  { id: 'u-dana', name: 'Dana Lee', email: 'procurement@northstar.test', role: 'PROCUREMENT' },
  { id: 'u-ravi', name: 'Ravi Kumar', email: 'legal@northstar.test', role: 'LEGAL' },
  { id: 'u-maria', name: 'Maria Chen', email: 'finance@northstar.test', role: 'FINANCE' },
  { id: 'u-sam', name: 'Sam Wilson', email: 'auditor@northstar.test', role: 'AUDITOR' },
];

export const REVIEWERS: Role[] = ['PROCUREMENT', 'LEGAL', 'FINANCE'];

export const ROLE_LABEL: Record<Role, string> = {
  REQUESTER: 'Requester',
  PROCUREMENT: 'Procurement',
  LEGAL: 'Legal',
  FINANCE: 'Finance',
  AUDITOR: 'Auditor',
};

export const STEP_LABEL: Record<StepName, string> = {
  PROCUREMENT: 'Procurement',
  LEGAL: 'Legal',
  FINANCE: 'Finance',
};

export const STATUS_LABEL: Record<ContractStatus, string> = {
  DRAFT: 'Draft',
  PROCUREMENT_REVIEW: 'Procurement review',
  LEGAL_FINANCE_REVIEW: 'Legal & Finance review',
  APPROVED: 'Approved · ready to execute',
  ACTIVE: 'Active',
  REJECTED: 'Rejected',
};

export const SCREEN_LABEL: Record<Screen, string> = {
  login: 'Login',
  contracts: 'Contracts',
  detail: 'Contract detail',
  approvals: 'My approvals',
  new: 'New contract',
  audit: 'Audit log',
};

export const SCREEN_STORY: Record<Screen, string> = {
  login: 'US-20 B',
  contracts: 'US-21 B',
  detail: 'US-22, US-23 A, US-24 B',
  approvals: 'US-24 A',
  new: 'US-23 B',
  audit: 'US-24 C',
};

export const SCREEN_APIS: Record<Screen, string[]> = {
  login: ['POST /api/auth/login', 'GET /api/me'],
  contracts: ['GET /api/contracts?status=&kind=&limit=50&offset=0'],
  detail: [
    'GET /api/contracts/{id}',
    'GET /api/contracts/{id}/tracker',
    'GET /api/contracts/{id}/documents',
    'GET /api/contracts/{id}/audit (owner, Auditor)',
  ],
  approvals: ['GET /api/approvals/pending', 'GET /api/contracts?status=APPROVED (Procurement)'],
  new: ['GET /api/suppliers', 'POST /api/contracts'],
  audit: ['GET /api/audit?from=&to=&result=&contract_id='],
};

export const SCREEN_NOTES: Record<Screen, string[]> = {
  login: [
    'Token kept in sessionStorage.',
    'After sign-in each role lands on its home: Requester → Contracts, reviewers → My approvals, Auditor → Audit log.',
  ],
  contracts: [
    "Requesters only get their own contracts from the server, so there is no 'My contracts' toggle for them.",
    "'Needs you' marks rows where this user can act.",
    'Filters live in the URL so dashboard tiles can link here later.',
  ],
  detail: [
    'One layout for every role; only the action bar changes.',
    'If a role can never do something, the button is hidden. If a step is still missing, the button is shown disabled with the reason.',
    "After any action, refetch the contract and tracker. A 409 shows a 'changed since you opened it' banner.",
  ],
  approvals: [
    'Oldest first; waiting days turn amber at 3 and red at 7.',
    "Procurement also gets a 'Ready to execute' list of Approved contracts.",
  ],
  new: [
    "Validation matches the server's rules; server 400/422 errors map back to the matching fields.",
    "After saving, open the Documents tab with the hint 'Next: upload, then submit'.",
  ],
  audit: [
    'Auditor only. Denied rows are tinted.',
    "Clicking a contract number opens its detail page, including the Audit trail tab.",
  ],
};

export const CONTRACTS: Contract[] = [
  {
    id: 'c1', number: 'NS-1001', title: 'Office supplies 2027', supplier: 'Staples Business',
    kind: 'STANDALONE', type: 'Goods', status: 'DRAFT', value: 12000, ownerId: 'u-arun', round: 0,
    waitingDays: null, steps: [], history: [], docs: [],
    start: '2027-01-01', end: '2027-12-31', noticeDays: 30, autoRenew: false,
  },
  {
    id: 'c2', number: 'NS-1002', title: 'Cloud hosting MSA', supplier: 'Acme Cloud',
    kind: 'MASTER', type: 'Services', status: 'PROCUREMENT_REVIEW', value: 250000, ownerId: 'u-arun',
    round: 1, waitingDays: 8, steps: [{ step: 'PROCUREMENT', decision: 'PENDING' }], history: [],
    docs: [
      { version: 2, file: 'acme-msa-v2.pdf', access: 'ALL', current: true, by: 'Arun Kumar', at: '22 Nov' },
      { version: 1, file: 'acme-msa.pdf', access: 'ALL', current: false, by: 'Arun Kumar', at: '20 Nov' },
    ],
    start: '2026-12-01', end: '2029-11-30', noticeDays: 90, autoRenew: true,
  },
  {
    id: 'c3', number: 'NS-1003', title: 'Data analytics services', supplier: 'Insight Co',
    kind: 'STANDALONE', type: 'Services', status: 'LEGAL_FINANCE_REVIEW', value: 84000, ownerId: 'u-neha',
    round: 1, waitingDays: 3,
    steps: [
      { step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '27 Nov 10:12' },
      { step: 'LEGAL', decision: 'PENDING' },
      { step: 'FINANCE', decision: 'APPROVED', by: 'Maria Chen', at: '28 Nov 14:03' },
    ],
    history: [],
    docs: [
      { version: 2, file: 'insight-services.pdf', access: 'ALL', current: true, by: 'Neha Patel', at: '25 Nov' },
      { version: 1, file: 'insight-nda-redlines.docx', access: 'LEGAL', current: false, by: 'Neha Patel', at: '24 Nov' },
    ],
    start: '2027-01-15', end: '2027-12-31', noticeDays: 30, autoRenew: false,
  },
  {
    id: 'c4', number: 'NS-1004', title: 'Logistics agreement', supplier: 'ShipFast',
    kind: 'STANDALONE', type: 'Services', status: 'APPROVED', value: 61000, ownerId: 'u-neha',
    round: 1, waitingDays: null,
    steps: [
      { step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '24 Nov 09:20' },
      { step: 'LEGAL', decision: 'APPROVED', by: 'Ravi Kumar', at: '26 Nov 11:05' },
      { step: 'FINANCE', decision: 'APPROVED', by: 'Maria Chen', at: '27 Nov 16:30' },
    ],
    history: [],
    docs: [{ version: 1, file: 'shipfast-agreement.pdf', access: 'ALL', current: true, by: 'Neha Patel', at: '21 Nov' }],
    start: '2027-01-01', end: '2028-12-31', noticeDays: 60, autoRenew: false,
  },
  {
    id: 'c5', number: 'NS-1005', title: 'Facilities maintenance', supplier: 'CleanCorp',
    kind: 'STANDALONE', type: 'Services', status: 'ACTIVE', value: 38000, ownerId: 'u-arun',
    round: 1, waitingDays: null,
    steps: [
      { step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '18 Nov 10:00' },
      { step: 'LEGAL', decision: 'APPROVED', by: 'Ravi Kumar', at: '20 Nov 15:42' },
      { step: 'FINANCE', decision: 'APPROVED', by: 'Maria Chen', at: '21 Nov 09:10' },
    ],
    history: [],
    docs: [{ version: 1, file: 'cleancorp-contract.pdf', access: 'ALL', current: true, by: 'Arun Kumar', at: '15 Nov' }],
    start: '2026-12-01', end: '2027-11-30', noticeDays: 30, autoRenew: true, executedAt: '29 Nov 2026',
  },
  {
    id: 'c6', number: 'NS-1006', title: 'Marketing agency retainer', supplier: 'BrightAds',
    kind: 'STANDALONE', type: 'Services', status: 'REJECTED', value: 120000, ownerId: 'u-arun',
    round: 1, waitingDays: null,
    steps: [
      { step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '25 Nov 13:30' },
      { step: 'LEGAL', decision: 'REJECTED', by: 'Ravi Kumar', at: '28 Nov 16:40', comment: 'Liability cap missing in section 9.' },
      { step: 'FINANCE', decision: 'APPROVED', by: 'Maria Chen', at: '27 Nov 10:15' },
    ],
    history: [],
    docs: [{ version: 1, file: 'brightads-retainer.pdf', access: 'ALL', current: true, by: 'Arun Kumar', at: '23 Nov' }],
    start: '2027-01-01', end: '2027-12-31', noticeDays: 30, autoRenew: false,
  },
  {
    id: 'c7', number: 'NS-1007', title: 'Laptop refresh', supplier: 'TechSource',
    kind: 'STANDALONE', type: 'Goods', status: 'PROCUREMENT_REVIEW', value: 45000, ownerId: 'u-neha',
    round: 1, waitingDays: 1, steps: [{ step: 'PROCUREMENT', decision: 'PENDING' }], history: [],
    docs: [{ version: 1, file: 'techsource-quote.pdf', access: 'ALL', current: true, by: 'Neha Patel', at: '29 Nov' }],
    start: '2027-02-01', end: '2027-03-31', noticeDays: 0, autoRenew: false,
  },
  {
    id: 'c8', number: 'NS-1008', title: 'Security monitoring', supplier: 'Acme Cloud',
    kind: 'STANDALONE', type: 'Services', status: 'LEGAL_FINANCE_REVIEW', value: 96000, ownerId: 'u-arun',
    round: 2, waitingDays: 1,
    steps: [
      { step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '28 Nov 09:45' },
      { step: 'LEGAL', decision: 'APPROVED', by: 'Ravi Kumar', at: '29 Nov 11:20' },
      { step: 'FINANCE', decision: 'PENDING' },
    ],
    history: [
      { step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '18 Nov 10:30' },
      { step: 'LEGAL', decision: 'APPROVED', by: 'Ravi Kumar', at: '19 Nov 14:00' },
      { step: 'FINANCE', decision: 'REJECTED', by: 'Maria Chen', at: '20 Nov 09:05', comment: 'Price is above the approved budget.' },
    ],
    docs: [
      { version: 2, file: 'security-monitoring-v2.pdf', access: 'ALL', current: true, by: 'Arun Kumar', at: '27 Nov' },
      { version: 1, file: 'security-monitoring.pdf', access: 'ALL', current: false, by: 'Arun Kumar', at: '16 Nov' },
    ],
    start: '2027-01-01', end: '2028-12-31', noticeDays: 60, autoRenew: true,
  },
];

export const AUDIT: AuditEntry[] = [
  { at: '29 Nov 11:20', actor: 'Ravi Kumar', action: 'APPROVE', contract: 'NS-1008', from: 'LEGAL_FINANCE_REVIEW', to: 'LEGAL_FINANCE_REVIEW', result: 'ALLOWED', detail: 'step LEGAL' },
  { at: '29 Nov 09:02', actor: 'Dana Lee', action: 'EXECUTE', contract: 'NS-1005', from: 'APPROVED', to: 'ACTIVE', result: 'ALLOWED', detail: '' },
  { at: '28 Nov 16:40', actor: 'Ravi Kumar', action: 'REJECT', contract: 'NS-1006', from: 'LEGAL_FINANCE_REVIEW', to: 'REJECTED', result: 'ALLOWED', detail: 'Liability cap missing in section 9.' },
  { at: '28 Nov 14:03', actor: 'Maria Chen', action: 'APPROVE', contract: 'NS-1003', from: 'LEGAL_FINANCE_REVIEW', to: 'LEGAL_FINANCE_REVIEW', result: 'ALLOWED', detail: 'step FINANCE' },
  { at: '28 Nov 11:15', actor: 'Arun Kumar', action: 'APPROVE', contract: 'NS-1002', from: 'PROCUREMENT_REVIEW', to: '—', result: 'DENIED', detail: 'ROLE_NOT_ALLOWED' },
  { at: '27 Nov 10:12', actor: 'Dana Lee', action: 'APPROVE', contract: 'NS-1003', from: 'PROCUREMENT_REVIEW', to: 'LEGAL_FINANCE_REVIEW', result: 'ALLOWED', detail: 'step PROCUREMENT' },
  { at: '26 Nov 15:48', actor: 'Sam Wilson', action: 'EXECUTE', contract: 'NS-1004', from: 'APPROVED', to: '—', result: 'DENIED', detail: 'ROLE_NOT_ALLOWED' },
  { at: '22 Nov 09:30', actor: 'Arun Kumar', action: 'SUBMIT', contract: 'NS-1002', from: 'DRAFT', to: 'PROCUREMENT_REVIEW', result: 'ALLOWED', detail: '' },
  { at: '22 Nov 09:12', actor: 'Arun Kumar', action: 'UPLOAD_DOCUMENT', contract: 'NS-1002', from: 'DRAFT', to: 'DRAFT', result: 'ALLOWED', detail: 'v2 acme-msa-v2.pdf' },
];
