import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { jsonResponse, renderApp, signedInAs, USERS } from '../test/utils';
import type { AuditEntry, ContractDetail, Role } from '../type';

const auditEntry = (overrides: Partial<AuditEntry> = {}): AuditEntry => ({
  id: 1,
  contract_id: 'c-1005',
  contract_number: 'NS-1005',
  actor: { id: 'u3', name: 'Dana Lee' },
  action: 'EXECUTE',
  from_status: 'APPROVED',
  to_status: 'ACTIVE',
  result: 'ALLOWED',
  detail: {},
  created_at: '2026-11-29T09:02:00Z',
  ...overrides,
});

const denied = auditEntry({
  id: 2,
  contract_id: 'c-1002',
  contract_number: 'NS-1002',
  actor: { id: 'u1', name: 'Arun Kumar' },
  action: 'APPROVE',
  from_status: 'PROCUREMENT_REVIEW',
  to_status: 'PROCUREMENT_REVIEW',
  result: 'DENIED',
  detail: { code: 'ROLE_NOT_ALLOWED', message: 'Only reviewers can approve' },
});

const auditCalls = (fetch: ReturnType<typeof signedInAs>) =>
  fetch.mock.calls.map(([url]) => new URL(String(url))).filter((u) => u.pathname === '/api/audit');

describe('Audit log', () => {
  it('lists entries newest first, 50 per page, with Denied rows tinted', async () => {
    const fetch = signedInAs('AUDITOR', { 'GET /api/audit': () => jsonResponse([auditEntry(), denied]) });
    renderApp('/audit');

    const table = await screen.findByRole('table', { name: 'Audit log' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Dana Lee');
    expect(rows[0]).toHaveTextContent('Approved → Active');
    expect(rows[0]).toHaveTextContent('Allowed');
    expect(rows[1]).toHaveClass('audit-denied');
    expect(rows[1]).toHaveTextContent('Denied');
    expect(rows[1]).toHaveTextContent('Proc. review → —');
    expect(within(rows[1]).getByText('ROLE_NOT_ALLOWED', { selector: 'summary' })).toBeInTheDocument();

    const call = auditCalls(fetch)[0];
    expect(call.searchParams.get('limit')).toBe('50');
    expect(call.searchParams.get('offset')).toBe('0');
    expect(screen.getByRole('button', { name: 'Next ›' })).toBeDisabled();
  });

  it('sends the filters, resets the offset and keeps them in the URL', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('AUDITOR', {
      'GET /api/audit': () => jsonResponse([auditEntry()]),
      'GET /api/contracts': () => jsonResponse([{ id: 'c-1002', contract_number: 'NS-1002' }]),
    });
    renderApp('/audit?offset=50');
    await screen.findByRole('table', { name: 'Audit log' });

    await user.type(screen.getByLabelText('From'), '2026-11-01');
    await user.type(screen.getByLabelText('To'), '2026-11-30');
    await user.selectOptions(screen.getByLabelText('Result'), 'DENIED');
    await user.type(screen.getByLabelText('Contract'), 'ns-1002');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() => {
      const last = auditCalls(fetch).at(-1)!;
      expect(Object.fromEntries(last.searchParams)).toEqual({
        from: '2026-11-01',
        to: '2026-11-30',
        result: 'DENIED',
        contract_id: 'c-1002',
        limit: '50',
        offset: '0',
      });
    });
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/audit?from=2026-11-01&to=2026-11-30&result=DENIED&contract=ns-1002',
    );
  });

  it('refuses a From date after To without sending anything', async () => {
    const user = userEvent.setup();
    const fetch = signedInAs('AUDITOR', { 'GET /api/audit': () => jsonResponse([]) });
    renderApp('/audit');
    await screen.findByText('No audit entries match these filters.');
    const before = auditCalls(fetch).length;

    await user.type(screen.getByLabelText('From'), '2026-12-01');
    await user.type(screen.getByLabelText('To'), '2026-11-01');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(screen.getByRole('alert')).toHaveTextContent('From must be on or before To');
    expect(auditCalls(fetch)).toHaveLength(before);
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/audit$/);
  });

  it('links contract numbers to their Audit trail tab', async () => {
    signedInAs('AUDITOR', { 'GET /api/audit': () => jsonResponse([auditEntry()]) });
    renderApp('/audit');

    expect(await screen.findByRole('link', { name: 'NS-1005' })).toHaveAttribute('href', '/contracts/c-1005?tab=audit');
  });

  it.each(['REQUESTER', 'PROCUREMENT'] as Role[])('redirects %s to their home page', async (role) => {
    signedInAs(role);
    renderApp('/audit');
    await waitFor(() => expect(screen.getByTestId('location').textContent).not.toBe('/audit'));
  });
});

describe('Audit trail tab', () => {
  const detail = (owner = { id: 'u2', name: 'Neha Patel' }): ContractDetail => ({
    id: 'c-1002',
    contract_number: 'NS-1002',
    contract_kind: 'MASTER',
    status: 'PROCUREMENT_REVIEW',
    round: 1,
    title: 'Cloud hosting MSA',
    contract_type: 'Services',
    supplier: { id: 's1', name: 'Acme Cloud' },
    owner,
    parent: null,
    value_usd: '250000.00',
    value_ceiling_usd: '500000.00',
    start_date: '2026-12-01',
    end_date: '2027-11-30',
    notice_days: 30,
    auto_renew: false,
    executed_at: null,
    created_at: '2026-11-20T09:00:00Z',
    updated_at: '2026-11-22T09:30:00Z',
  });

  function routes(contract: ContractDetail) {
    return {
      'GET /api/contracts/c-1002': () => jsonResponse(contract),
      'GET /api/contracts/c-1002/documents': () => jsonResponse([]),
      'GET /api/contracts/c-1002/audit': () =>
        jsonResponse([
          auditEntry({ id: 3, action: 'APPROVE', contract_id: 'c-1002', detail: { step: 'LEGAL', comment: 'Looks good' } }),
          denied,
        ]),
    };
  }

  it.each([
    ['the owner', 'REQUESTER' as Role, { id: USERS.REQUESTER.id, name: USERS.REQUESTER.name }],
    ['an Auditor', 'AUDITOR' as Role, undefined],
  ])('shows %s the timeline with expandable details', async (_who, role, owner) => {
    const user = userEvent.setup();
    signedInAs(role, routes(detail(owner)));
    renderApp('/contracts/c-1002?tab=audit');

    const table = await screen.findByRole('table', { name: 'Audit trail' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveClass('audit-denied');
    expect(rows[1]).toHaveTextContent('Denied');

    await user.click(within(rows[0]).getByText('step LEGAL'));
    expect(within(rows[0]).getByText('Looks good')).toBeVisible();
  });

  it.each(['PROCUREMENT', 'LEGAL', 'FINANCE'] as Role[])('is hidden from %s and never requested', async (role) => {
    const fetch = signedInAs(role, routes(detail()));
    renderApp('/contracts/c-1002?tab=audit');

    expect(await screen.findByRole('tab', { name: 'Tracker' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: 'Audit trail' })).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => new URL(String(url)).pathname.endsWith('/audit'))).toBe(false);
  });
});
