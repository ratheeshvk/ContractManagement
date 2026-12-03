import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';
import { DataTable } from './DataTable';
import { Dialog } from './Dialog';
import { Pager } from './Pager';
import { TOAST_DURATION_MS, ToastProvider } from './Toast';
import { useToast } from './useToast';
import { WaitingDays } from './WaitingDays';

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Dialog
        open={open}
        title="Reject the Legal step"
        onClose={() => setOpen(false)}
        footer={
          <button type="button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        }
      >
        <input aria-label="Reason" />
      </Dialog>
    </>
  );
}

describe('Dialog', () => {
  it('traps Tab inside, closes on Esc and returns focus to the opener', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await user.click(opener);

    const dialog = screen.getByRole('dialog', { name: 'Reject the Legal step' });
    const reason = within(dialog).getByLabelText('Reason');
    expect(reason).toHaveFocus();

    await user.tab();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.tab();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('closes on Cancel and returns focus to the opener', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('ConfirmDialog', () => {
  it('disables both buttons and shows "Working…" while the action runs, so it sends once', async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    render(
      <ConfirmDialog open title="Mark Executed?" confirmLabel="Mark Executed" onConfirm={onConfirm} onCancel={() => {}} />,
    );

    await user.click(screen.getByRole('button', { name: 'Mark Executed' }));
    const working = screen.getByRole('button', { name: 'Working…' });
    expect(working).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await user.click(working);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    expect(screen.getByRole('button', { name: 'Mark Executed' })).toBeEnabled();
  });
});

describe('DataTable', () => {
  const columns = [{ key: 'name', header: 'Name', render: (r: { id: string; name: string }) => r.name }];

  it('shows 5 skeleton rows while loading', () => {
    render(<DataTable label="People" columns={columns} rows={null} rowKey={(r) => r.id} loading />);
    expect(screen.getAllByTestId('skeleton-row')).toHaveLength(5);
  });

  it('shows the empty message when there are no rows', () => {
    render(<DataTable label="People" columns={columns} rows={[]} rowKey={(r) => r.id} emptyMessage="Nobody here." />);
    expect(screen.getByText('Nobody here.')).toBeInTheDocument();
  });

  it('makes clickable rows keyboard focusable and opens them with Enter', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(
      <DataTable
        label="People"
        columns={columns}
        rows={[{ id: '1', name: 'Dana' }]}
        rowKey={(r) => r.id}
        onRowClick={onRowClick}
      />,
    );

    await user.tab();
    expect(screen.getByRole('row', { name: 'Dana' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledWith({ id: '1', name: 'Dana' });
  });
});

describe('Pager', () => {
  it('disables Prev at offset 0 and Next when fewer than limit rows came back', () => {
    render(<Pager offset={0} limit={50} count={12} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: '‹ Prev' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next ›' })).toBeDisabled();
  });

  it('moves by one page', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Pager offset={50} limit={50} count={50} onChange={onChange} />);
    expect(screen.getByText('51–100')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next ›' }));
    expect(onChange).toHaveBeenLastCalledWith(100);
    await user.click(screen.getByRole('button', { name: '‹ Prev' }));
    expect(onChange).toHaveBeenLastCalledWith(0);
  });
});

describe('WaitingDays', () => {
  it.each([
    [2, undefined],
    [3, 'waiting-amber'],
    [6, 'waiting-amber'],
    [7, 'waiting-red'],
  ])('%i days', (days, className) => {
    render(<WaitingDays days={days} />);
    const el = screen.getByText(`${days} d`);
    if (className) expect(el).toHaveClass(className);
    else expect(el.className).not.toMatch(/waiting-/);
  });

  it('renders a dash for null', () => {
    render(<WaitingDays days={null} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

describe('Toast', () => {
  function Trigger() {
    const toast = useToast();
    return (
      <button type="button" onClick={() => toast.success('Legal step approved')}>
        Approve
      </button>
    );
  }

  it('announces the message and removes it after 4 seconds', () => {
    vi.useFakeTimers();
    try {
      render(
        <ToastProvider>
          <Trigger />
        </ToastProvider>,
      );
      act(() => screen.getByRole('button', { name: 'Approve' }).click());
      expect(screen.getByRole('status')).toHaveTextContent('Legal step approved');

      act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
      expect(screen.getByRole('status')).not.toHaveTextContent('Legal step approved');
    } finally {
      vi.useRealTimers();
    }
  });
});
