import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { jsonResponse, renderApp, signedInAs } from '../test/utils';

const dashboard = {
  unread_notifications: 0,
  counts_by_status: { DRAFT: 0, PROCUREMENT_REVIEW: 0, LEGAL_FINANCE_REVIEW: 0, APPROVED: 0, ACTIVE: 0, REJECTED: 0 },
  my_pending: [],
  recent_contracts: [],
  ending_soon: [],
};

describe('AppShell mobile navigation', () => {
  it('opens the sidebar drawer from the menu button and closes it on Escape', async () => {
    signedInAs('REQUESTER', { 'GET /api/dashboard': () => jsonResponse(dashboard) });
    renderApp('/');

    const toggle = await screen.findByRole('button', { name: 'Menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'app-sidebar');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('app-sidebar')).toHaveClass('is-open');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('closes the drawer after choosing a page', async () => {
    signedInAs('REQUESTER', {
      'GET /api/dashboard': () => jsonResponse(dashboard),
      'GET /api/contracts': () => jsonResponse([]),
    });
    renderApp('/');

    await userEvent.click(await screen.findByRole('button', { name: 'Menu' }));
    await userEvent.click(screen.getByRole('link', { name: 'Contracts' }));

    expect(screen.getByTestId('location')).toHaveTextContent('/contracts');
    expect(document.getElementById('app-sidebar')).not.toHaveClass('is-open');
  });
});
