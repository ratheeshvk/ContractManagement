import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { errorResponse, jsonResponse, renderApp, signedInAs } from '../test/utils';
import type { ContractSummary, Notification, PendingApproval } from '../type';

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
};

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

    expect(await screen.findByText('2 unread notifications')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Draft.*3/i })).toHaveAttribute('href', '/contracts?status=DRAFT');
    const pendingSection = screen.getByRole('region', { name: 'My pending approvals' });
    expect(within(pendingSection).getByText(/LEGAL · 3 d/)).toBeInTheDocument();
    expect(within(pendingSection).getByRole('link', { name: /NS-2001/ }))
      .toHaveAttribute('href', '/contracts/contract-1');
    expect(screen.getByRole('link', { name: /NS-2002/ })).toHaveAttribute('href', '/contracts/contract-2');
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
    expect(await screen.findByText('2 unread notifications')).toBeInTheDocument();
  });
});
