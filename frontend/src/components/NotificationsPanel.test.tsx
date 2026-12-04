import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { errorResponse, jsonResponse, renderApp, signedInAs } from '../test/utils';
import type { Notification } from '../type';

const olderUnread: Notification = {
  id: 'n1', type: 'STEP_REJECTED', contract_id: 'c1', contract_number: 'NS-1001',
  message: 'Rejected: Missing clause', is_read: false,
  created_at: '2026-12-01T10:00:00Z', read_at: null,
};
const newerRead: Notification = {
  id: 'n2', type: 'STEP_APPROVED', contract_id: 'c2', contract_number: 'NS-1002',
  message: 'Approved', is_read: true,
  created_at: '2026-12-02T10:00:00Z', read_at: '2026-12-02T11:00:00Z',
};
const dashboard = {
  unread_notifications: 1,
  counts_by_status: {
    DRAFT: 0, PROCUREMENT_REVIEW: 0, LEGAL_FINANCE_REVIEW: 0,
    APPROVED: 0, ACTIVE: 0, REJECTED: 0,
  },
  my_pending: [],
  recent_contracts: [],
  ending_soon: [],
};

async function openBell(name: string | RegExp = /Notifications/) {
  await userEvent.click(await screen.findByRole('button', { name }));
  return screen.findByRole('region', { name: 'Notifications' });
}

describe('Notifications', () => {
  it('shows the unread count on the bell and hides the badge when nothing is unread', async () => {
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse([newerRead]),
    });
    renderApp('/');
    const bell = await screen.findByRole('button', { name: 'Notifications, 0 unread' });
    expect(bell).toHaveTextContent('');
  });

  it('lists unread first, styled as unread, and marks an item read before navigating', async () => {
    let rows = [newerRead, olderUnread];
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse(rows),
      'POST /api/notifications/n1/read': () => {
        const updated = { ...olderUnread, is_read: true, read_at: '2026-12-03T10:00:00Z' };
        rows = [newerRead, updated];
        return jsonResponse(updated);
      },
    });
    renderApp('/');

    const panel = await openBell('Notifications, 1 unread');
    expect(screen.getByRole('button', { name: 'Notifications, 1 unread' })).toHaveTextContent('1');
    const items = within(await within(panel).findByRole('list')).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Rejected: Missing clause');
    expect(items[0]).toHaveClass('is-unread');
    expect(items[1]).toHaveClass('is-read');

    await userEvent.click(within(panel).getByRole('button', { name: /^Unread: Rejected: Missing clause/ }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/contracts/c1'));
    expect(screen.getByRole('button', { name: 'Notifications, 0 unread' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument();
  });

  it('marks a single item read without leaving the page', async () => {
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse([olderUnread]),
      'POST /api/notifications/n1/read': () => jsonResponse({ ...olderUnread, is_read: true }),
    });
    renderApp('/');

    const panel = await openBell('Notifications, 1 unread');
    await userEvent.click(within(panel).getByRole('button', { name: 'Mark "Rejected: Missing clause" as read' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications, 0 unread' })).toBeInTheDocument());
    expect(within(panel).getByRole('listitem')).toHaveClass('is-read');
    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });

  it('filters to unread only', async () => {
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse([olderUnread, newerRead]),
    });
    renderApp('/');

    const panel = await openBell('Notifications, 1 unread');
    await userEvent.click(within(panel).getByRole('button', { name: 'Unread (1)' }));
    expect(within(panel).getAllByRole('listitem')).toHaveLength(1);
    expect(within(panel).queryByText('Approved')).not.toBeInTheDocument();
  });

  it('marks all read and refreshes the count', async () => {
    let rows = [olderUnread, newerRead];
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse(rows),
      'POST /api/notifications/read-all': () => {
        rows = rows.map((row) => ({ ...row, is_read: true, read_at: row.read_at ?? '2026-12-03T10:00:00Z' }));
        return jsonResponse({ updated: 1 });
      },
    });
    renderApp('/');

    const panel = await openBell('Notifications, 1 unread');
    await userEvent.click(within(panel).getByRole('button', { name: 'Mark all read' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications, 0 unread' })).toBeInTheDocument());
  });

  it('closes on Escape', async () => {
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse([olderUnread]),
    });
    renderApp('/');

    await openBell('Notifications, 1 unread');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument();
  });

  it('does not navigate on a failed mark-read request and shows the error', async () => {
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/notifications': () => jsonResponse([olderUnread]),
      'POST /api/notifications/n1/read': () => errorResponse(503, 'UNAVAILABLE', 'Please retry'),
    });
    renderApp('/');

    const panel = await openBell('Notifications, 1 unread');
    await userEvent.click(within(panel).getByRole('button', { name: /^Unread: Rejected: Missing clause/ }));
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Please retry');
    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });
});
