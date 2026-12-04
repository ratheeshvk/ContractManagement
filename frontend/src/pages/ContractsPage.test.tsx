import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { jsonResponse, renderApp, signedInAs, USERS } from '../test/utils';
import type { ContractSummary } from '../type';

const summary = (overrides: Partial<ContractSummary> = {}): ContractSummary => ({
  id: 'c-1003',
  contract_number: 'NS-1003',
  contract_kind: 'STANDALONE',
  title: 'Data analytics services',
  supplier: 'Insight Co',
  owner: { id: 'u2', name: 'Neha Patel' },
  status: 'LEGAL_FINANCE_REVIEW',
  value_usd: '84000.00',
  with: [{ step: 'LEGAL', role: 'LEGAL', user: null }],
  waiting_days: 3,
  updated_at: '2026-11-29T10:00:00Z',
  ...overrides,
});

const contractsCalls = (fetch: ReturnType<typeof signedInAs>) =>
  fetch.mock.calls
    .map(([url]) => new URL(String(url)))
    .filter((url) => url.pathname === '/api/contracts');

describe('Contracts list', () => {
  it('shows number, kind, title, supplier, value, status, With, waiting days and owner first name', async () => {
    signedInAs('AUDITOR', { 'GET /api/contracts': () => jsonResponse([summary()]) });
    renderApp('/contracts');

    const row = await screen.findByRole('row', { name: /NS-1003/ });
    for (const text of ['Standalone', 'Data analytics services', 'Insight Co', '$84,000', 'Legal & Finance review', 'Legal', '3 d', 'Neha']) {
      expect(within(row).getByText(text)).toBeInTheDocument();
    }
    expect(within(row).getByText('$84,000')).toHaveClass('align-right');
    expect(within(row).getByText('3 d')).toHaveClass('waiting-amber');
  });

  it('gives a Requester their own contracts, a New contract button and no My contracts toggle', async () => {
    signedInAs('REQUESTER', {
      'GET /api/contracts': () => jsonResponse([summary({ owner: { id: USERS.REQUESTER.id, name: 'Arun Kumar' } })]),
    });
    renderApp('/contracts');

    expect(await screen.findByRole('row', { name: /NS-1003/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+ New contract' })).toHaveAttribute('href', '/contracts/new');
    expect(screen.queryByLabelText('My contracts')).not.toBeInTheDocument();
  });

  it('shows the My contracts toggle and no New contract button to other roles', async () => {
    signedInAs('PROCUREMENT', { 'GET /api/contracts': () => jsonResponse([]) });
    renderApp('/contracts');

    expect(await screen.findByLabelText('My contracts')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '+ New contract' })).not.toBeInTheDocument();
  });

  it('sends status and kind filters with offset 0 and keeps them in the URL', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('PROCUREMENT', { 'GET /api/contracts': () => jsonResponse([summary()]) });
    renderApp('/contracts?offset=50');
    await screen.findByRole('row', { name: /NS-1003/ });
    expect(contractsCalls(fetch).at(-1)?.searchParams.get('offset')).toBe('50');

    await user.selectOptions(screen.getByLabelText('Status'), 'REJECTED');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/contracts?status=REJECTED'));
    await waitFor(() => {
      const last = contractsCalls(fetch).at(-1)!;
      expect(last.searchParams.get('status')).toBe('REJECTED');
      expect(last.searchParams.get('offset')).toBe('0');
      expect(last.searchParams.get('limit')).toBe('50');
    });

    await user.selectOptions(screen.getByLabelText('Kind'), 'MASTER');
    await waitFor(() => expect(contractsCalls(fetch).at(-1)?.searchParams.get('kind')).toBe('MASTER'));
    expect(screen.getByTestId('location')).toHaveTextContent('/contracts?status=REJECTED&kind=MASTER');
  });

  it('preselects a status from the URL', async () => {
    const fetch = signedInAs('LEGAL', { 'GET /api/contracts': () => jsonResponse([]) });
    renderApp('/contracts?status=APPROVED');

    expect(await screen.findByText('No contracts match these filters.')).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('APPROVED');
    expect(contractsCalls(fetch)[0].searchParams.get('status')).toBe('APPROVED');
  });

  it('pages forward by 50 and disables Next on a short page', async () => {
    const user = userEvent.setup();
    const full = Array.from({ length: 50 }, (_, i) =>
      summary({ id: `c-${i}`, contract_number: `NS-${2000 + i}` }),
    );
    const fetch = signedInAs('FINANCE', {
      'GET /api/contracts': (url) =>
        jsonResponse(new URL(url).searchParams.get('offset') === '50' ? [summary()] : full),
    });
    renderApp('/contracts');

    await screen.findByRole('row', { name: /NS-2000/ });
    await user.click(screen.getByRole('button', { name: 'Next ›' }));

    expect(await screen.findByRole('row', { name: /NS-1003/ })).toBeInTheDocument();
    expect(contractsCalls(fetch).at(-1)?.searchParams.get('offset')).toBe('50');
    expect(screen.getByRole('button', { name: 'Next ›' })).toBeDisabled();
  });

  it('filters the loaded page by number, title or supplier', async () => {
    const user = userEvent.setup();
    signedInAs('AUDITOR', {
      'GET /api/contracts': () =>
        jsonResponse([summary(), summary({ id: 'c-2', contract_number: 'NS-1004', title: 'Logistics', supplier: 'ShipFast' })]),
    });
    renderApp('/contracts');
    await screen.findByRole('row', { name: /NS-1004/ });

    await user.type(screen.getByLabelText('Search'), 'shipf');
    expect(screen.queryByRole('row', { name: /NS-1003/ })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /NS-1004/ })).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Search'));
    await user.type(screen.getByLabelText('Search'), 'zzz');
    expect(screen.getByText('No contracts match these filters.')).toBeInTheDocument();
  });

  it('tags rows that need the signed-in reviewer', async () => {
    signedInAs('PROCUREMENT', {
      'GET /api/contracts': () =>
        jsonResponse([
          summary({ id: 'a', contract_number: 'NS-1002', status: 'PROCUREMENT_REVIEW', with: [{ step: 'PROCUREMENT', role: 'PROCUREMENT', user: null }] }),
          summary({ id: 'b', contract_number: 'NS-1004', status: 'APPROVED', with: [] }),
          summary({ id: 'c', contract_number: 'NS-1003' }),
        ]),
    });
    renderApp('/contracts');

    expect(within(await screen.findByRole('row', { name: /NS-1002/ })).getByText('Needs you')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /NS-1004/ })).getByRole('button', { name: 'Execute NS-1004' }))
      .toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /NS-1003/ })).queryByText('Needs you')).not.toBeInTheDocument();
  });

  it('lets Procurement execute an approved contract from its row without opening it', async () => {
    const user = userEvent.setup();
    let executed = false;
    const fetch = signedInAs('PROCUREMENT', {
      'GET /api/contracts': () =>
        jsonResponse([summary({ id: 'b', contract_number: 'NS-1004', status: executed ? 'ACTIVE' : 'APPROVED', with: [] })]),
      'POST /api/contracts/b/execute': () => {
        executed = true;
        return jsonResponse({});
      },
    });
    renderApp('/contracts');

    await user.click(await screen.findByRole('button', { name: 'Execute NS-1004' }));
    const dialog = screen.getByRole('dialog', { name: 'Mark NS-1004 Executed?' });
    expect(dialog).toHaveTextContent('The contract becomes Active from today.');
    await user.click(within(dialog).getByRole('button', { name: 'Mark Executed' }));

    expect(await screen.findByText('NS-1004 marked Executed')).toBeInTheDocument();
    expect(await within(screen.getByRole('row', { name: /NS-1004/ })).findByText('Active')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Execute NS-1004' })).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/contracts$/);
    expect(fetch.mock.calls.filter(([url]) => new URL(String(url)).pathname === '/api/contracts/b/execute'))
      .toHaveLength(1);
  });

  it('does not open the row when the Execute dialog is cancelled', async () => {
    const user = userEvent.setup();
    signedInAs('PROCUREMENT', {
      'GET /api/contracts': () => jsonResponse([summary({ id: 'b', contract_number: 'NS-1004', status: 'APPROVED', with: [] })]),
    });
    renderApp('/contracts');

    await user.click(await screen.findByRole('button', { name: 'Execute NS-1004' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/contracts$/);
  });

  it('shows no Execute button to roles that cannot execute', async () => {
    signedInAs('LEGAL', {
      'GET /api/contracts': () => jsonResponse([summary({ id: 'b', contract_number: 'NS-1004', status: 'APPROVED', with: [] })]),
    });
    renderApp('/contracts');

    await screen.findByRole('row', { name: /NS-1004/ });
    expect(screen.queryByRole('button', { name: /Execute/ })).not.toBeInTheDocument();
  });

  it('does not tag a step assigned to another person with the same role', async () => {
    signedInAs('LEGAL', {
      'GET /api/contracts': () => jsonResponse([summary({ with: [{ step: 'LEGAL', role: 'LEGAL', user: 'Someone Else' }] })]),
    });
    renderApp('/contracts');

    expect(within(await screen.findByRole('row', { name: /NS-1003/ })).queryByText('Needs you')).not.toBeInTheDocument();
  });

  it('opens the contract when a row is clicked or Enter is pressed', async () => {
    const user = userEvent.setup();
    signedInAs('AUDITOR', { 'GET /api/contracts': () => jsonResponse([summary()]) });
    renderApp('/contracts');

    const row = await screen.findByRole('row', { name: /NS-1003/ });
    row.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('location')).toHaveTextContent('/contracts/c-1003');
  });

  it('invites a Requester with no contracts to create one', async () => {
    signedInAs('REQUESTER', { 'GET /api/contracts': () => jsonResponse([]) });
    renderApp('/contracts');

    expect(await screen.findByText('No contracts yet. Create your first contract request.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '+ New contract' })).toHaveLength(2);
  });
});
