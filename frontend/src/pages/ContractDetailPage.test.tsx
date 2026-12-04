import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { errorResponse, jsonResponse, renderApp, signedInAs, USERS } from '../test/utils';
import type { ApprovalStep, ContractDetail, Role, Tracker } from '../type';

const contract = (overrides: Partial<ContractDetail> = {}): ContractDetail => ({
  id: 'c-1003',
  contract_number: 'NS-1003',
  contract_kind: 'STANDALONE',
  status: 'LEGAL_FINANCE_REVIEW',
  round: 1,
  title: 'Data analytics services',
  contract_type: 'Services',
  supplier: { id: 's1', name: 'Insight Co' },
  owner: { id: 'u2', name: 'Neha Patel' },
  parent: null,
  value_usd: '84000.00',
  value_ceiling_usd: null,
  start_date: '2026-12-01',
  end_date: '2027-11-30',
  notice_days: 30,
  auto_renew: true,
  executed_at: null,
  created_at: '2026-11-20T09:00:00Z',
  updated_at: '2026-11-28T14:03:00Z',
  ...overrides,
});

const step = (s: Partial<ApprovalStep> & Pick<ApprovalStep, 'step' | 'decision'>): ApprovalStep => ({
  round: 1,
  by: null,
  at: null,
  comment: null,
  ...s,
});

const tracker = (overrides: Partial<Tracker> = {}): Tracker => ({
  id: 'c-1003',
  contract_number: 'NS-1003',
  contract_kind: 'STANDALONE',
  title: 'Data analytics services',
  status: 'LEGAL_FINANCE_REVIEW',
  round: 1,
  with: [{ step: 'LEGAL', role: 'LEGAL', user: null }],
  waiting_days: 3,
  approvals: [
    step({ step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '2026-11-27T10:12:00Z' }),
    step({ step: 'LEGAL', decision: 'PENDING' }),
    step({ step: 'FINANCE', decision: 'APPROVED', by: 'Maria Chen', at: '2026-11-28T14:03:00Z' }),
  ],
  history: [],
  parent: null,
  ...overrides,
});

interface Setup {
  role: Role;
  detail?: ContractDetail;
  track?: Tracker;
  routes?: Parameters<typeof signedInAs>[1];
}

function setup({ role, detail = contract(), track = tracker(), routes = {} }: Setup) {
  const state = { detail, track };
  const fetch = signedInAs(role, {
    'GET /api/contracts/c-1003': () => jsonResponse(state.detail),
    'GET /api/contracts/c-1003/tracker': () => jsonResponse(state.track),
    'GET /api/contracts/c-1003/documents': () => jsonResponse([]),
    ...routes,
  });
  const calls = (method: string, path: string) =>
    fetch.mock.calls.filter(
      ([url, init]) => (init?.method ?? 'GET') === method && new URL(String(url)).pathname === path,
    );
  return { fetch, state, calls };
}

const actionBar = () => screen.getByRole('region', { name: 'Actions' });

describe('Contract detail: header, tracker and details', () => {
  it('shows number, title, kind, supplier, value, owner, round and status', async () => {
    setup({ role: 'AUDITOR' });
    renderApp('/contracts/c-1003');

    expect(await screen.findByRole('heading', { level: 1, name: 'NS-1003 · Data analytics services' })).toBeInTheDocument();
    expect(screen.getByText(/Standalone · Insight Co/)).toHaveTextContent('Owner: Neha Patel · Round 1');
    expect(screen.getByText('$84,000')).toBeInTheDocument();
    expect(screen.getAllByText('Legal & Finance review')[0]).toHaveClass('pill');
  });

  it('shows the stepper with the current step and each parallel decision', async () => {
    setup({ role: 'AUDITOR' });
    renderApp('/contracts/c-1003');

    const stepper = await screen.findByRole('list', { name: 'Approval progress' });
    const nodes = within(stepper).getAllByRole('listitem');
    expect(nodes[1]).toHaveTextContent('Procurement (completed)');
    expect(nodes[2]).toHaveAttribute('aria-current', 'step');
    expect(nodes[2]).toHaveTextContent('Legal pending · Finance approved');
    expect(nodes[3]).toHaveTextContent('Approved (not started)');
  });

  it('marks the rejecting step red and shows a rejected banner with the reason', async () => {
    const rejected = tracker({
      status: 'REJECTED',
      with: [],
      approvals: [
        step({ step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '2026-11-27T10:12:00Z' }),
        step({ step: 'LEGAL', decision: 'REJECTED', by: 'Ravi Kumar', at: '2026-11-28T11:15:00Z', comment: 'Indemnity clause missing' }),
      ],
    });
    setup({ role: 'AUDITOR', detail: contract({ status: 'REJECTED' }), track: rejected });
    renderApp('/contracts/c-1003');

    const nodes = within(await screen.findByRole('list', { name: 'Approval progress' })).getAllByRole('listitem');
    expect(nodes[2]).toHaveClass('stepper-rejected');
    expect(nodes[2]).toHaveTextContent('(rejected)');
    const banner = screen.getAllByRole('alert').find((el) => el.textContent?.includes('Rejected by'))!;
    expect(banner).toHaveTextContent('Rejected by Legal (Ravi Kumar) on 28 Nov 2026');
    expect(banner).toHaveTextContent('Indemnity clause missing');
  });

  it('lists only the steps that exist in the current round', async () => {
    const child = tracker({
      with: [{ step: 'FINANCE', role: 'FINANCE', user: null }],
      approvals: [
        step({ step: 'PROCUREMENT', decision: 'APPROVED', by: 'Dana Lee', at: '2026-11-27T10:12:00Z' }),
        step({ step: 'FINANCE', decision: 'PENDING' }),
      ],
    });
    setup({ role: 'AUDITOR', track: child });
    renderApp('/contracts/c-1003');

    const table = await screen.findByRole('table', { name: 'Approval steps' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual(['Procurement', 'Finance']);
    expect(rows[0]).toHaveTextContent('Dana Lee');
  });

  it('lists earlier rounds newest first', async () => {
    const user = userEvent.setup();
    setup({
      role: 'AUDITOR',
      detail: contract({ round: 3 }),
      track: tracker({
        round: 3,
        history: [
          step({ round: 1, step: 'PROCUREMENT', decision: 'REJECTED', comment: 'Too expensive' }),
          step({ round: 2, step: 'LEGAL', decision: 'REJECTED', comment: 'Missing clause' }),
        ],
      }),
    });
    renderApp('/contracts/c-1003');

    await user.click(await screen.findByText('Earlier rounds'));
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(['Round 2', 'Round 1']);
  });

  it('explains that a Draft has no steps yet', async () => {
    setup({
      role: 'REQUESTER',
      detail: contract({ status: 'DRAFT', round: 0, owner: { id: USERS.REQUESTER.id, name: USERS.REQUESTER.name } }),
      track: tracker({ status: 'DRAFT', round: 0, with: [], approvals: [], waiting_days: null }),
    });
    renderApp('/contracts/c-1003');

    expect(await screen.findByText('Not submitted yet, so there are no approval steps.')).toBeInTheDocument();
  });

  it('opens a tab from ?tab= and shows contract details', async () => {
    setup({ role: 'AUDITOR', detail: contract({ contract_kind: 'MASTER', value_ceiling_usd: '500000.00' }) });
    renderApp('/contracts/c-1003?tab=details');

    expect(await screen.findByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Ceiling').nextSibling).toHaveTextContent('$500,000');
    expect(screen.getByText('Auto-renew').nextSibling).toHaveTextContent('Yes');
  });

  it('links a child SOW to its master', async () => {
    setup({ role: 'AUDITOR', detail: contract({ contract_kind: 'CHILD', parent: { id: 'm-1', contract_number: 'NS-0900' } }) });
    renderApp('/contracts/c-1003');

    expect(await screen.findByRole('link', { name: 'NS-0900' })).toHaveAttribute('href', '/contracts/m-1');
  });

  it('shows "not found" on a 404', async () => {
    signedInAs('REQUESTER', {
      'GET /api/contracts/c-1003': () => errorResponse(404, 'CONTRACT_NOT_FOUND', 'Contract not found'),
    });
    renderApp('/contracts/c-1003');

    expect(await screen.findByRole('heading', { name: "Contract not found or you don't have access" })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Contracts' })).toHaveAttribute('href', '/contracts');
  });
});

describe('Contract detail: action bar', () => {
  it('lets Legal approve its own pending step, then toasts and refetches', async () => {
    const user = userEvent.setup();
    const { state, calls } = setup({
      role: 'LEGAL',
      routes: {
        'POST /api/contracts/c-1003/approve': () => {
          state.track = tracker({ with: [], approvals: state.track.approvals.map((a) => (a.step === 'LEGAL' ? { ...a, decision: 'APPROVED' as const, by: 'Ravi Kumar', at: '2026-11-29T11:20:00Z' } : a)) });
          return jsonResponse({ contract_id: 'c-1003', status: 'APPROVED' });
        },
      },
    });
    renderApp('/contracts/c-1003');

    await user.click(await screen.findByRole('button', { name: 'Approve Legal step' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Approve Legal step' }));

    expect(await screen.findByText('Legal step approved')).toBeInTheDocument();
    expect(calls('POST', '/api/contracts/c-1003/approve')).toHaveLength(1);
    await waitFor(() => expect(calls('GET', '/api/contracts/c-1003/tracker').length).toBeGreaterThan(1));
    expect(within(actionBar()).queryByRole('button', { name: 'Approve Legal step' })).not.toBeInTheDocument();
    expect(actionBar()).toHaveTextContent('You approved on 29 Nov 2026.');
  });

  it('ignores a background refresh that started before the approval and finished after it', async () => {
    const user = userEvent.setup();
    const pendingTracker = tracker();
    let releaseStale: (() => void) | undefined;
    let trackerCalls = 0;
    const { state } = setup({
      role: 'LEGAL',
      routes: {
        'GET /api/contracts/c-1003/tracker': () => {
          trackerCalls += 1;
          if (trackerCalls !== 2) return jsonResponse(state.track);
          return new Promise<Response>((resolve) => {
            releaseStale = () => resolve(jsonResponse(pendingTracker));
          });
        },
        'POST /api/contracts/c-1003/approve': () => {
          state.track = tracker({ with: [], approvals: state.track.approvals.map((a) => (a.step === 'LEGAL' ? { ...a, decision: 'APPROVED' as const, by: 'Ravi Kumar', at: '2026-11-29T11:20:00Z' } : a)) });
          return jsonResponse({ contract_id: 'c-1003', status: 'LEGAL_FINANCE_REVIEW' });
        },
      },
    });
    renderApp('/contracts/c-1003');

    await user.click(await screen.findByRole('button', { name: 'Approve Legal step' }));
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(releaseStale).toBeDefined());
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve Legal step' }));
    await waitFor(() => expect(actionBar()).toHaveTextContent('You approved on 29 Nov 2026.'));

    releaseStale!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(actionBar()).toHaveTextContent('You approved on 29 Nov 2026.');
    expect(within(actionBar()).queryByRole('button', { name: 'Approve Legal step' })).not.toBeInTheDocument();
  });

  it('keeps Reject disabled until a reason is typed, then sends the comment', async () => {
    const user = userEvent.setup();
    let body: unknown;
    const { calls } = setup({
      role: 'LEGAL',
      routes: {
        'POST /api/contracts/c-1003/reject': (_url, init) => {
          body = JSON.parse(String(init.body));
          return jsonResponse({ contract_id: 'c-1003', status: 'REJECTED' });
        },
      },
    });
    renderApp('/contracts/c-1003');

    await user.click(await screen.findByRole('button', { name: 'Reject…' }));
    const dialog = screen.getByRole('dialog', { name: 'Reject the Legal step for NS-1003' });
    const confirm = within(dialog).getByRole('button', { name: 'Reject contract' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Reason (required)'), '   ');
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Reason (required)'), 'Indemnity clause missing');
    await user.click(confirm);

    await waitFor(() => expect(calls('POST', '/api/contracts/c-1003/reject')).toHaveLength(1));
    expect(body).toEqual({ comment: 'Indemnity clause missing' });
    expect(await screen.findByText('Legal step rejected')).toBeInTheDocument();
  });

  it('lets Procurement mark an Approved contract Executed', async () => {
    const user = userEvent.setup();
    const { state, calls } = setup({
      role: 'PROCUREMENT',
      detail: contract({ status: 'APPROVED' }),
      track: tracker({ status: 'APPROVED', with: [] }),
      routes: {
        'POST /api/contracts/c-1003/execute': () => {
          state.detail = contract({ status: 'ACTIVE', executed_at: '2026-12-03T09:00:00Z' });
          return jsonResponse(state.detail);
        },
      },
    });
    renderApp('/contracts/c-1003');

    await user.click(await screen.findByRole('button', { name: 'Mark Executed' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark Executed' }));

    expect(await screen.findByText('Active since 3 Dec 2026.')).toBeInTheDocument();
    expect(calls('POST', '/api/contracts/c-1003/execute')).toHaveLength(1);
    expect(screen.getAllByText('Active')[0]).toHaveClass('pill');
  });

  it.each([
    ['AUDITOR', contract(), tracker(), 'Read-only: Auditors can view but not change contracts.'],
    ['FINANCE', contract(), tracker(), 'You approved on 28 Nov 2026. Waiting on Legal.'],
    ['LEGAL', contract({ status: 'PROCUREMENT_REVIEW' }), tracker({ status: 'PROCUREMENT_REVIEW', with: [{ step: 'PROCUREMENT', role: 'PROCUREMENT', user: null }], approvals: [step({ step: 'PROCUREMENT', decision: 'PENDING' })] }), 'Not with Legal yet. It reaches you after Procurement approves.'],
    ['FINANCE', contract({ status: 'ACTIVE', executed_at: '2026-11-29T09:02:00Z' }), tracker({ status: 'ACTIVE', with: [] }), 'Active since 29 Nov 2026.'],
  ] as const)('shows %s the right context message', async (role, detail, track, message) => {
    setup({ role, detail, track });
    renderApp('/contracts/c-1003');

    await screen.findByRole('heading', { level: 1 });
    expect(actionBar()).toHaveTextContent(message);
  });

  it('shows the owner who has it and how long it has waited', async () => {
    setup({ role: 'REQUESTER', detail: contract({ owner: { id: USERS.REQUESTER.id, name: USERS.REQUESTER.name } }) });
    renderApp('/contracts/c-1003');

    await screen.findByRole('heading', { level: 1 });
    expect(actionBar()).toHaveTextContent('With Legal · waiting 3 days.');
  });

  it('shows a refresh banner and refetches on a 409', async () => {
    const user = userEvent.setup();
    const { calls } = setup({
      role: 'LEGAL',
      routes: {
        'POST /api/contracts/c-1003/approve': () => errorResponse(409, 'INVALID_STATUS', 'The contract status changed'),
      },
    });
    renderApp('/contracts/c-1003');

    await user.click(await screen.findByRole('button', { name: 'Approve Legal step' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve Legal step' }));

    expect(await screen.findByText('This contract changed since you opened it.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
    await waitFor(() => expect(calls('GET', '/api/contracts/c-1003').length).toBeGreaterThan(1));
  });

  it('shows the server message on a 403 and refetches', async () => {
    const user = userEvent.setup();
    const { calls } = setup({
      role: 'LEGAL',
      routes: {
        'POST /api/contracts/c-1003/approve': () => errorResponse(403, 'NOT_YOUR_STEP', 'This step is not assigned to you'),
      },
    });
    renderApp('/contracts/c-1003');

    await user.click(await screen.findByRole('button', { name: 'Approve Legal step' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve Legal step' }));

    expect(await screen.findByText('This step is not assigned to you')).toBeInTheDocument();
    await waitFor(() => expect(calls('GET', '/api/contracts/c-1003').length).toBeGreaterThan(1));
  });

  it.each(['REQUESTER', 'AUDITOR'] as Role[])('never shows Approve, Reject or Mark Executed to %s', async (role) => {
    setup({
      role,
      detail: contract({ status: 'APPROVED', owner: { id: USERS.REQUESTER.id, name: USERS.REQUESTER.name } }),
      track: tracker({ with: [{ step: 'LEGAL', role, user: null }] }),
    });
    renderApp('/contracts/c-1003');

    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject…' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mark Executed' })).not.toBeInTheDocument();
  });

  it('lets the owner revise a Rejected contract', async () => {
    const user = userEvent.setup();
    const { state, calls } = setup({
      role: 'REQUESTER',
      detail: contract({ status: 'REJECTED', owner: { id: USERS.REQUESTER.id, name: USERS.REQUESTER.name } }),
      track: tracker({ status: 'REJECTED', with: [] }),
      routes: {
        'POST /api/contracts/c-1003/revise': () => {
          state.detail = { ...state.detail, status: 'DRAFT' };
          return jsonResponse({ id: 'c-1003', contract_number: 'NS-1003', status: 'DRAFT', round: 1 });
        },
      },
    });
    renderApp('/contracts/c-1003');

    await user.click(await screen.findByRole('button', { name: 'Revise' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Revise' }));

    expect(await screen.findByText('Contract returned to Draft')).toBeInTheDocument();
    expect(calls('POST', '/api/contracts/c-1003/revise')).toHaveLength(1);
    expect(await screen.findByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/contracts/c-1003/edit');
  });

  it('focuses the action bar when opened from My approvals', async () => {
    const user = userEvent.setup();
    setup({
      role: 'LEGAL',
      routes: {
        'GET /api/approvals/pending': () =>
          jsonResponse([{ id: 'a1', contract_id: 'c-1003', contract_number: 'NS-1003', title: 'x', supplier_name: 'y', round: 1, step: 'LEGAL', decision: 'PENDING', created_at: '2026-11-28T10:00:00Z' }]),
      },
    });
    renderApp('/approvals');

    await user.click(await screen.findByRole('link', { name: 'NS-1003' }));
    await waitFor(() => expect(actionBar()).toHaveFocus());
  });
});
