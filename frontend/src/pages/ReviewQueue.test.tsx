import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { jsonResponse, renderApp, signedInAs } from '../test/utils';
import type { ContractDetail, PendingApproval, Tracker } from '../type';

const ids = ['c-1', 'c-2', 'c-3'];
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();

const pendingFor = (id: string, age: number): PendingApproval => ({
  id: `a-${id}`, contract_id: id, contract_number: `NS-${id.slice(2)}00`, title: `Contract ${id}`,
  supplier_name: 'Acme', round: 1, step: 'LEGAL', decision: 'PENDING', created_at: daysAgo(age),
});

const detail = (id: string): ContractDetail => ({
  id, contract_number: `NS-${id.slice(2)}00`, contract_kind: 'STANDALONE', status: 'LEGAL_FINANCE_REVIEW',
  round: 1, title: `Contract ${id}`, contract_type: 'Services', supplier: { id: 's1', name: 'Acme' },
  owner: { id: 'u2', name: 'Neha Patel' }, parent: null, value_usd: '1000.00', value_ceiling_usd: null,
  start_date: '2026-12-01', end_date: '2027-11-30', notice_days: 30, auto_renew: false, executed_at: null,
  created_at: '2026-11-20T09:00:00Z', updated_at: '2026-11-28T14:03:00Z',
});

const tracker = (id: string, legalDone = false): Tracker => ({
  id, contract_number: `NS-${id.slice(2)}00`, contract_kind: 'STANDALONE', title: `Contract ${id}`,
  status: 'LEGAL_FINANCE_REVIEW', round: 1, with: legalDone ? [] : [{ step: 'LEGAL', role: 'LEGAL', user: null }],
  waiting_days: 1, parent: null, history: [],
  approvals: [{ round: 1, step: 'LEGAL', decision: legalDone ? 'APPROVED' : 'PENDING', by: null, at: null, comment: null }],
});

/** Legal has c-1 (oldest), c-2 and c-3 waiting. Approving one removes it from the queue. */
function setupQueue() {
  const approved = new Set<string>();
  const routes: Parameters<typeof signedInAs>[1] = {
    'GET /api/approvals/pending': () =>
      jsonResponse([pendingFor('c-2', 5), pendingFor('c-3', 1), pendingFor('c-1', 9)].filter((p) => !approved.has(p.contract_id))),
  };
  for (const id of ids) {
    routes[`GET /api/contracts/${id}`] = () => jsonResponse(detail(id));
    routes[`GET /api/contracts/${id}/tracker`] = () => jsonResponse(tracker(id, approved.has(id)));
    routes[`GET /api/contracts/${id}/documents`] = () => jsonResponse([]);
    routes[`POST /api/contracts/${id}/approve`] = () => {
      approved.add(id);
      return jsonResponse({ contract_id: id, status: 'LEGAL_FINANCE_REVIEW' });
    };
  }
  return signedInAs('LEGAL', routes);
}

const queueNav = () => screen.getByRole('navigation', { name: 'Review queue' });

describe('Review queue navigation', () => {
  it('shows the position and steps through the queue oldest first', async () => {
    const user = userEvent.setup();
    setupQueue();
    renderApp('/contracts/c-2');

    const nav = await screen.findByRole('navigation', { name: 'Review queue' });
    expect(await within(nav).findByText('2 of 3 in your queue')).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Previous in queue: NS-100' })).toHaveAttribute('href', '/contracts/c-1');
    expect(within(nav).getByRole('link', { name: 'My approvals' })).toHaveAttribute('href', '/approvals');

    await user.click(within(nav).getByRole('link', { name: 'Next in queue: NS-300' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/contracts/c-3');
    expect(await within(queueNav()).findByText('3 of 3 in your queue')).toBeInTheDocument();
    expect(within(queueNav()).getByRole('button', { name: 'Next ›' })).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Approve Legal step' })).toBeInTheDocument();
  });

  it('after an approval, says how many are left and offers the oldest remaining one', async () => {
    const user = userEvent.setup();
    setupQueue();
    renderApp('/contracts/c-2');

    await user.click(await screen.findByRole('button', { name: 'Approve Legal step' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve Legal step' }));

    expect(await within(queueNav()).findByText('Done here · 2 left in your queue')).toBeInTheDocument();
    await user.click(within(queueNav()).getByRole('link', { name: 'Next in queue: NS-100' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/contracts/c-1'));
    expect(await within(queueNav()).findByText('1 of 2 in your queue')).toBeInTheDocument();
  });

  it('is hidden on a contract that is not in the queue unless opened from it', async () => {
    signedInAs('LEGAL', {
      'GET /api/approvals/pending': () => jsonResponse([pendingFor('c-1', 9)]),
      'GET /api/contracts/c-2': () => jsonResponse(detail('c-2')),
      'GET /api/contracts/c-2/tracker': () => jsonResponse(tracker('c-2', true)),
      'GET /api/contracts/c-2/documents': () => jsonResponse([]),
    });
    renderApp('/contracts/c-2');

    expect(await screen.findByRole('heading', { name: /NS-200/ })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Review queue' })).not.toBeInTheDocument();
  });
});
