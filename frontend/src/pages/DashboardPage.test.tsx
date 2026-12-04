import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { errorResponse, jsonResponse, renderApp, signedInAs } from '../test/utils';
import type { ContractSummary, EndingContract, Notification, PendingApproval, Role } from '../type';

const pending: PendingApproval = {
  id: 'approval-1', contract_id: 'contract-1', contract_number: 'NS-2001',
  title: 'Cloud hosting', supplier_name: 'Acme', round: 1, step: 'LEGAL',
  decision: 'PENDING', created_at: new Date(Date.now() - 3 * 86400000 - 1000).toISOString(),
};

const recent: ContractSummary = {
  id: 'contract-2', contract_number: 'NS-2002', contract_kind: 'STANDALONE',
  title: 'Facilities', supplier: 'Northstar', owner: { id: 'u1', name: 'Arun' },
  status: 'APPROVED', value_usd: '10.00', with: [], waiting_days: null,
  updated_at: '2026-12-01T10:00:00Z',
};

const dashboard = {
  unread_notifications: 2,
  counts_by_status: {
    DRAFT: 3, PROCUREMENT_REVIEW: 0, LEGAL_FINANCE_REVIEW: 1,
    APPROVED: 1, ACTIVE: 0, REJECTED: 0,
  },
  my_pending: [pending],
  recent_contracts: [recent],
  ending_soon: [] as EndingContract[],
};

const ending = (
  number: string, days_left: number, auto_renew: boolean, notice_days = 30,
): EndingContract => ({
  id: `id-${number}`, contract_number: number, title: `Title ${number}`, supplier: 'Acme',
  owner: { id: 'u1', name: 'Arun Kumar' }, end_date: '2027-03-01', notice_days, auto_renew,
  notice_date: '2027-01-30', days_left,
});

const notifications: Notification[] = ['n1', 'n2'].map((id) => ({
  id, type: 'STEP_ASSIGNED', contract_id: 'contract-1', contract_number: 'NS-2001',
  message: 'Assignment', is_read: false, created_at: '2026-12-01T10:00:00Z', read_at: null,
}));

describe('Dashboard', () => {
  it('shows dashboard data with links to filtered lists and contracts', async () => {
    signedInAs('LEGAL', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse(notifications),
      'GET /api/approvals/pending': () => jsonResponse([pending]),
    });
    renderApp('/');

    expect(await screen.findByRole('link', { name: /Draft.*3/i })).toHaveAttribute('href', '/contracts?status=DRAFT');
    const pendingSection = screen.getByRole('region', { name: 'My pending approvals' });
    expect(within(pendingSection).getByText(/LEGAL · 3 d/)).toBeInTheDocument();
    expect(within(pendingSection).getByRole('link', { name: /NS-2001/ }))
      .toHaveAttribute('href', '/contracts/contract-1');
    expect(screen.getByRole('link', { name: /NS-2002/ })).toHaveAttribute('href', '/contracts/contract-2');
    expect(screen.getByRole('button', { name: 'Notifications, 2 unread' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument();
  });

  it('shows empty states and never requests the reviewer queue for a requester', async () => {
    const fetch = signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse({
        ...dashboard, unread_notifications: 0, my_pending: [], recent_contracts: [],
      }),
    });
    renderApp('/');

    expect(await screen.findByText('No pending approvals.')).toBeInTheDocument();
    expect(screen.getByText('No recent contracts.')).toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => new URL(String(url)).pathname === '/api/approvals/pending'))
      .toBe(false);
  });

  it.each([
    ['REQUESTER', ['Draft', 'Rejected']],
    ['PROCUREMENT', ['Procurement review', 'Approved']],
    ['LEGAL', ['Legal & Finance review']],
    ['FINANCE', ['Legal & Finance review']],
    ['AUDITOR', ['Active', 'Rejected']],
  ] as [Role, string[]][])('spotlights the statuses %s acts on', async (role, expected) => {
    signedInAs(role, {
      'GET /api/dashboard': () => jsonResponse({
        ...dashboard,
        counts_by_status: {
          DRAFT: 1, PROCUREMENT_REVIEW: 1, LEGAL_FINANCE_REVIEW: 1, APPROVED: 1, ACTIVE: 1, REJECTED: 1,
        },
      }),
      'GET /api/approvals/pending': () => jsonResponse([]),
    });
    renderApp('/');

    const tiles = within(await screen.findByRole('region', { name: 'Contracts by status' })).getAllByRole('link');
    const focused = tiles
      .filter((tile) => tile.classList.contains('is-focus'))
      .map((tile) => tile.querySelector('.dashboard-tile-label')?.firstChild?.textContent);
    expect(focused.sort()).toEqual([...expected].sort());
    for (const tile of tiles.filter((t) => t.classList.contains('is-focus'))) {
      expect(tile).toHaveTextContent('Your focus');
    }
  });

  it('offers a requester + New contract and an auditor the audit log', async () => {
    signedInAs('REQUESTER', { 'GET /api/dashboard': () => jsonResponse({ ...dashboard, my_pending: [] }) });
    const { unmount } = renderApp('/');
    expect(await screen.findByRole('link', { name: '+ New contract' })).toHaveAttribute('href', '/contracts/new');
    expect(screen.queryByRole('link', { name: /Review next/ })).not.toBeInTheDocument();
    unmount();

    signedInAs('AUDITOR', { 'GET /api/dashboard': () => jsonResponse({ ...dashboard, my_pending: [] }) });
    renderApp('/');
    expect(await screen.findByRole('link', { name: 'Open audit log' })).toHaveAttribute('href', '/audit');
    expect(screen.queryByRole('link', { name: '+ New contract' })).not.toBeInTheDocument();
  });

  it('sends a reviewer to their oldest pending approval', async () => {
    const older = { ...pending, id: 'approval-0', contract_id: 'contract-0',
      created_at: new Date(Date.now() - 9 * 86400000).toISOString() };
    signedInAs('FINANCE', {
      'GET /api/dashboard': () => jsonResponse({ ...dashboard, my_pending: [pending, older] }),
      'GET /api/approvals/pending': () => jsonResponse([pending, older]),
    });
    renderApp('/');

    expect(await screen.findByRole('link', { name: 'Review next (2)' })).toHaveAttribute('href', '/contracts/contract-0');
    expect(screen.queryByRole('link', { name: '+ New contract' })).not.toBeInTheDocument();
  });

  it('shows a reviewer no primary action when nothing is waiting', async () => {
    signedInAs('LEGAL', {
      'GET /api/dashboard': () => jsonResponse({ ...dashboard, my_pending: [] }),
      'GET /api/approvals/pending': () => jsonResponse([]),
    });
    renderApp('/');

    expect(await screen.findByText('No pending approvals.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Review next/ })).not.toBeInTheDocument();
  });

  it('does not spotlight a focus status with nothing in it', async () => {
    signedInAs('PROCUREMENT', {
      'GET /api/dashboard': () => jsonResponse({
        ...dashboard, counts_by_status: { ...dashboard.counts_by_status, APPROVED: 0, PROCUREMENT_REVIEW: 2 },
      }),
      'GET /api/approvals/pending': () => jsonResponse([]),
    });
    renderApp('/');

    const review = await screen.findByRole('link', { name: /Procurement review/ });
    expect(review).toHaveClass('is-focus');
    expect(review).toHaveTextContent('Awaiting your review');
    const approved = screen.getByRole('link', { name: /^Approved/ });
    expect(approved).not.toHaveClass('is-focus');
    expect(approved).toHaveClass('is-clear');
    expect(approved).not.toHaveTextContent('Your focus');
    expect(approved).toHaveTextContent('All clear');
  });

  it('shows recently updated and ending-soon contracts side by side, filtered by type and window', async () => {
    signedInAs('PROCUREMENT', {
      'GET /api/dashboard': () => jsonResponse({
        ...dashboard,
        ending_soon: [ending('NS-3001', 12, true), ending('NS-3002', 45, false), ending('NS-3003', 80, true)],
      }),
      'GET /api/approvals/pending': () => jsonResponse([]),
    });
    renderApp('/');

    const recentTable = await screen.findByRole('table', { name: 'Recently updated contracts' });
    expect(within(recentTable).getByRole('link', { name: 'NS-2002' })).toHaveAttribute('href', '/contracts/contract-2');

    const section = screen.getByRole('region', { name: 'Renewals & expiries' });
    const table = within(section).getByRole('table', { name: 'Renewals and expiries' });
    const numbers = () => within(table).queryAllByRole('link').map((a) => a.textContent);
    expect(numbers()).toEqual(['NS-3001', 'NS-3002', 'NS-3003']);
    expect(within(table).getAllByText('Auto-renews')).toHaveLength(2);
    expect(within(table).getByText('Expires')).toBeInTheDocument();
    expect(within(table).getByText('in 12 d')).toHaveClass('waiting-red');

    await userEvent.click(within(section).getByRole('button', { name: 'Expiring (1)' }));
    expect(numbers()).toEqual(['NS-3002']);

    await userEvent.click(within(section).getByRole('button', { name: /^Renewing/ }));
    await userEvent.click(within(section).getByRole('button', { name: '30 days' }));
    expect(numbers()).toEqual(['NS-3001']);
    expect(within(section).getByRole('button', { name: 'Expiring (0)' })).toBeInTheDocument();
    expect(within(table).getByText('Notice period passed')).toBeInTheDocument();
  });

  it('says so when nothing ends in the window', async () => {
    signedInAs('REQUESTER', { 'GET /api/dashboard': () => jsonResponse(dashboard) });
    renderApp('/');
    expect(await screen.findByText('No active contracts end in the next 90 days.')).toBeInTheDocument();
  });

  it('shows an error and allows retry', async () => {
    let failed = true;
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => failed
        ? errorResponse(503, 'UNAVAILABLE', 'Service unavailable')
        : jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse(notifications),
    });
    renderApp('/');

    expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
    failed = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('link', { name: /Draft.*3/i })).toBeInTheDocument();
  });
});
