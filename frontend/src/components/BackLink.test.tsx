import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BackLink } from './BackLink';

function Probe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderAt(entries: InitialEntry[]) {
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route path="/contracts/:id" element={<BackLink fallback="/contracts" />} />
        <Route path="*" element={null} />
      </Routes>
      <Probe />
    </MemoryRouter>,
  );
}

describe('BackLink', () => {
  it('links to the fallback page when the page was opened directly', () => {
    renderAt(['/contracts/c-1']);

    expect(screen.getByRole('link', { name: 'Back to Contracts' })).toHaveAttribute('href', '/contracts');
  });

  it('returns to the previous page, keeping its filters', async () => {
    const user = userEvent.setup();
    renderAt(['/contracts?status=DRAFT', '/contracts/c-1']);

    await user.click(screen.getByRole('link', { name: 'Back' }));

    expect(screen.getByTestId('location')).toHaveTextContent('/contracts?status=DRAFT');
  });

  it('names the page a link said it came from', () => {
    renderAt([{ pathname: '/contracts/c-1', state: { from: '/approvals' } }]);

    expect(screen.getByRole('link', { name: 'Back to My approvals' })).toHaveAttribute('href', '/approvals');
  });
});
