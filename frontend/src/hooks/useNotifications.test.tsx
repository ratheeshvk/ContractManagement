import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listNotifications, markNotificationRead } from '../api';
import type { Notification } from '../type';
import { useNotifications } from './useNotifications';

vi.mock('../api', () => ({
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));

const unread: Notification = {
  id: 'n1', type: 'STEP_ASSIGNED', contract_id: 'c1', contract_number: 'NS-1001',
  message: 'Assignment', is_read: false, created_at: '2026-12-01T10:00:00Z', read_at: null,
};

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('useNotifications', () => {
  it('refreshes on route changes and every 30 seconds', async () => {
    vi.useFakeTimers();
    vi.mocked(listNotifications).mockResolvedValue([unread]);
    const { rerender } = renderHook(({ path }) => useNotifications('u1', path), {
      initialProps: { path: '/' },
    });
    await act(async () => {});
    expect(listNotifications).toHaveBeenCalledTimes(1);
    await act(async () => { rerender({ path: '/contracts' }); });
    expect(listNotifications).toHaveBeenCalledTimes(2);
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(listNotifications).toHaveBeenCalledTimes(3);
  });

  it('does not restore unread state from a refresh started during mark-read', async () => {
    let resolveRefresh!: (items: Notification[]) => void;
    let resolveRead!: (item: Notification) => void;
    vi.mocked(listNotifications)
      .mockResolvedValueOnce([unread])
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRefresh = resolve; }));
    vi.mocked(markNotificationRead).mockImplementationOnce(
      () => new Promise((resolve) => { resolveRead = resolve; }),
    );
    const { result } = renderHook(() => useNotifications('u1', '/'));
    await waitFor(() => expect(result.current.unreadCount).toBe(1));
    let readPromise!: Promise<boolean>;
    let refreshPromise!: Promise<boolean>;
    act(() => {
      readPromise = result.current.markRead(unread);
      refreshPromise = result.current.refresh();
    });
    await act(async () => {
      resolveRead({ ...unread, is_read: true, read_at: '2026-12-02T10:00:00Z' });
      await readPromise;
      resolveRefresh([unread]);
      await refreshPromise;
    });
    expect(result.current.unreadCount).toBe(0);
  });
});
