import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { errorResponse, jsonResponse, mockFetch, renderApp, signedInAs, USERS } from './test/utils';
import type { ContractDetail } from './type';

const location = () => screen.getByTestId('location').textContent;

const draft: ContractDetail = {
  id: 'abc-123',
  contract_number: 'NS-1001',
  contract_kind: 'STANDALONE',
  status: 'DRAFT',
  round: 0,
  title: 'Cloud hosting MSA',
  contract_type: 'Services',
  supplier: { id: 's1', name: 'Acme Cloud' },
  owner: { id: USERS.REQUESTER.id, name: USERS.REQUESTER.name },
  parent: null,
  value_usd: '250000.00',
  value_ceiling_usd: null,
  start_date: '2026-12-01',
  end_date: '2027-11-30',
  notice_days: 30,
  auto_renew: false,
  executed_at: null,
  created_at: '2026-11-20T09:00:00Z',
  updated_at: '2026-11-20T09:00:00Z',
};

describe('routing inside the shell', () => {
  it.each([
    ['/contracts', /^Contracts$/],
    ['/contracts/abc-123', /NS-1001/],
    ['/contracts/new', /New Contract Request/],
    ['/contracts/abc-123/edit', /Edit Draft NS-1001/],
  ])('%s renders its page inside the shell', async (path, heading) => {
    signedInAs('REQUESTER', {
      'GET /api/contracts': () => jsonResponse([]),
      'GET /api/contracts/abc-123': () => jsonResponse(draft),
      'GET /api/contracts/abc-123/documents': () => jsonResponse([]),
      'GET /api/suppliers': () => jsonResponse([draft.supplier]),
    });
    renderApp(path);

    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(location()).toBe(path);
  });

  it('/approvals renders for a reviewer', async () => {
    signedInAs('LEGAL');
    renderApp('/approvals');

    expect(await screen.findByRole('heading', { name: 'My approvals' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('/audit renders for the auditor', async () => {
    signedInAs('AUDITOR');
    renderApp('/audit');

    expect(await screen.findByRole('heading', { name: 'Audit log' })).toBeInTheDocument();
  });

  it.each(['REQUESTER', 'PROCUREMENT', 'LEGAL', 'FINANCE', 'AUDITOR'] as const)(
    '/ shows the dashboard for %s', async (role) => {
    signedInAs(role);
    renderApp('/');

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(location()).toBe('/');
  });

  it('/login renders without the shell', async () => {
    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Sign in as…' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('an unknown URL shows Page not found with a link to Contracts', async () => {
    signedInAs('FINANCE');
    renderApp('/no/such/page');

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Contracts' })).toHaveAttribute('href', '/contracts');
  });
});

describe('route guards', () => {
  it('a signed-out visitor is sent to /login with ?next=', async () => {
    renderApp('/contracts/abc-123');

    expect(await screen.findByRole('heading', { name: 'Sign in as…' })).toBeInTheDocument();
    expect(location()).toBe('/login?next=%2Fcontracts%2Fabc-123');
  });

  it.each([
    ['REQUESTER', '/approvals', '/contracts'],
    ['REQUESTER', '/audit', '/contracts'],
    ['PROCUREMENT', '/audit', '/approvals'],
    ['AUDITOR', '/approvals', '/audit'],
    ['LEGAL', '/contracts/new', '/approvals'],
  ] as const)('a %s opening %s is redirected to %s', async (role, path, home) => {
    signedInAs(role);
    renderApp(path);

    await waitFor(() => expect(location()).toBe(home));
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it('a 401 (expired token) sends the user to /login?next= with the expiry message', async () => {
    sessionStorage.setItem('clm-token', 'expired');
    mockFetch({
      'GET /api/me': () => errorResponse(401, 'TOKEN_EXPIRED', 'Your session has expired; sign in again'),
    });
    renderApp('/contracts/abc-123');

    expect(await screen.findByRole('alert')).toHaveTextContent('Your session expired, please sign in again.');
    expect(location()).toBe('/login?next=%2Fcontracts%2Fabc-123');
    expect(sessionStorage.getItem('clm-token')).toBeNull();
  });
});

describe('role-aware navigation', () => {
  it.each([
    ['REQUESTER', 'Arun Kumar · Requester', ['Dashboard', 'Contracts']],
    ['PROCUREMENT', 'Dana Lee · Procurement', ['Dashboard', 'Contracts', 'My approvals']],
    ['LEGAL', 'Ravi Kumar · Legal', ['Dashboard', 'Contracts', 'My approvals']],
    ['FINANCE', 'Maria Chen · Finance', ['Dashboard', 'Contracts', 'My approvals']],
    ['AUDITOR', 'Sam Wilson · Auditor', ['Dashboard', 'Contracts', 'Audit log']],
  ] as const)('%s sees their name, role and only their nav items', async (role, chip, items) => {
    signedInAs(role);
    renderApp('/contracts');

    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(items);
    expect(screen.getByTestId('user-chip')).toHaveTextContent(chip);
  });
});
