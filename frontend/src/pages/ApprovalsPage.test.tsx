import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp, jsonResponse, signedInAs } from '../test/utils';
import type { ContractDetail, ContractSummary, PendingApproval, Role } from '../type';

const pendingItem = (overrides: Partial<PendingApproval> = {}): PendingApproval => ({
  id: 'approval-1',
  contract_id: 'contract-1',
  contract_number: 'NS-2001',
  title: 'Cloud hosting agreement',
  supplier_name: 'Acme Cloud',
  round: 2,
  step: 'LEGAL',
  decision: 'PENDING',
  created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000 - 1000).toISOString(),
  ...overrides,
});

const approvedContract: ContractSummary = {
  id: 'contract-approved',
  contract_number: 'NS-2002',
  contract_kind: 'STANDALONE',
  title: 'Facilities agreement',
  supplier: 'Northstar Facilities',
  owner: { id: 'owner-1', name: 'Arun Kumar' },
  status: 'APPROVED',
  value_usd: '60000.00',
  with: [],
  waiting_days: null,
  updated_at: new Date().toISOString(),
};

const contractDetail: ContractDetail = {
  id: 'contract-1',
  contract_number: 'NS-2001',
  contract_kind: 'STANDALONE',
  status: 'LEGAL_FINANCE_REVIEW',
  round: 1,
  title: 'Cloud hosting agreement',
  contract_type: 'Services',
  supplier: { id: 'supplier-1', name: 'Acme Cloud' },
  owner: { id: 'owner-1', name: 'Arun Kumar' },
  parent: null,
  value_usd: '250000.00',
  value_ceiling_usd: null,
  start_date: '2026-12-01',
  end_date: '2027-11-30',
  notice_days: 30,
  auto_renew: false,
  executed_at: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('My approvals page', () => {
  it('shows pending items with waiting days and links to the contract', async () => {
    const fetch = signedInAs('LEGAL', {
      'GET /api/approvals/pending': () => jsonResponse([pendingItem()]),
    });

    renderApp('/approvals');

    const row = await screen.findByRole('row', { name: /NS-2001/ });
    expect(within(row).getByText('5 d')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'NS-2001' })).toHaveAttribute(
      'href',
      '/contracts/contract-1',
    );
    expect(fetch.mock.calls.some(([url]) => new URL(String(url)).pathname === '/api/approvals/pending'))
      .toBe(true);
  });

  it('shows the Procurement ready-to-execute section', async () => {
    signedInAs('PROCUREMENT', {
      'GET /api/approvals/pending': () => jsonResponse([]),
      'GET /api/contracts': (url) => {
        expect(new URL(url).searchParams.get('status')).toBe('APPROVED');
        return jsonResponse([approvedContract]);
      },
    });

    renderApp('/approvals');

    expect(await screen.findByRole('heading', { name: 'Ready to execute' })).toBeInTheDocument();
    expect(screen.getByText('NS-2002')).toBeInTheDocument();
  });

  it('executes a ready contract from the queue after confirming', async () => {
    let executed = false;
    signedInAs('PROCUREMENT', {
      'GET /api/approvals/pending': () => jsonResponse([]),
      'GET /api/contracts': () => jsonResponse(executed ? [] : [approvedContract]),
      'POST /api/contracts/contract-approved/execute': () => {
        executed = true;
        return jsonResponse({ ...approvedContract, status: 'ACTIVE' });
      },
    });
    renderApp('/approvals');

    fireEvent.click(await screen.findByRole('button', { name: 'Execute NS-2002' }));
    const dialog = screen.getByRole('dialog', { name: 'Mark NS-2002 Executed?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark Executed' }));

    expect(await screen.findByText('NS-2002 marked Executed')).toBeInTheDocument();
    expect(await screen.findByText('No approved contracts are ready to execute.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/approvals');
  });

  it('shows an empty state and refreshes the queue when the window regains focus', async () => {
    let refreshed = false;
    signedInAs('FINANCE', {
      'GET /api/approvals/pending': () =>
        jsonResponse(refreshed ? [] : [pendingItem({ step: 'FINANCE' })]),
    });

    renderApp('/approvals');

    expect(await screen.findByText('NS-2001')).toBeInTheDocument();
    expect(await screen.findByLabelText('1 pending approvals')).toBeInTheDocument();
    refreshed = true;
    fireEvent.focus(window);

    expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
    expect(await screen.findByLabelText('0 pending approvals')).toBeInTheDocument();
  });

  it('focuses the contract action bar when opening an approval row', async () => {
    signedInAs('LEGAL', {
      'GET /api/approvals/pending': () => jsonResponse([pendingItem()]),
      'GET /api/contracts/contract-1': () => jsonResponse(contractDetail),
      'GET /api/contracts/contract-1/tracker': () => jsonResponse({
        id: 'contract-1', contract_number: 'NS-2001', contract_kind: 'STANDALONE',
        title: 'Cloud hosting agreement', status: 'LEGAL_FINANCE_REVIEW', round: 1,
        with: [{ step: 'LEGAL', role: 'LEGAL', user: null }], waiting_days: 0,
        approvals: [], history: [], parent: null,
      }),
      'GET /api/contracts/contract-1/documents': () => jsonResponse([]),
    });
    renderApp('/approvals');

    fireEvent.click(await screen.findByRole('row', { name: /NS-2001/ }));

    await screen.findByRole('heading', { name: /NS-2001/ });
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Actions' }));
    });
  });

  it.each(['REQUESTER', 'AUDITOR'] as Role[])(
    'does not request pending approvals for %s',
    async (role) => {
      const fetch = signedInAs(role, {
        'GET /api/approvals/pending': () => jsonResponse([pendingItem()]),
      });

      renderApp('/approvals');
      await waitFor(() => {
        expect(screen.getByTestId('location').textContent).not.toBe('/approvals');
      });

      expect(
        fetch.mock.calls.some(([url]) => new URL(String(url)).pathname === '/api/approvals/pending'),
      ).toBe(false);
    },
  );
});
