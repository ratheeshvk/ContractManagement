import { useCallback, useEffect, useRef, useState } from 'react';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api';
import type { Notification } from '../type';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not update notifications.';
}

export function useNotifications(userId: string | undefined, pathname: string) {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++generation.current;
    try {
      const result = await listNotifications();
      if (requestId === generation.current) {
        setItems(result);
        setError(null);
      }
      return true;
    } catch (err) {
      if (requestId === generation.current) setError(messageOf(err));
      return false;
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    void refresh();
    const interval = window.setInterval(() => void refresh(), 30000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      generation.current += 1;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [userId, pathname, refresh]);

  const markRead = useCallback(async (item: Notification) => {
    if (item.is_read) return true;
    generation.current += 1;
    setBusy(true);
    try {
      const updated = await markNotificationRead(item.id);
      generation.current += 1;
      setItems((current) => current?.map((row) => row.id === updated.id ? updated : row) ?? null);
      setError(null);
      return true;
    } catch (err) {
      setError(messageOf(err));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  const markAllRead = useCallback(async () => {
    generation.current += 1;
    setBusy(true);
    try {
      await markAllNotificationsRead();
      return await refresh();
    } catch (err) {
      setError(messageOf(err));
      return false;
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  return {
    items, error, busy, refresh, markRead, markAllRead,
    unreadCount: items === null ? null : items.filter((item) => !item.is_read).length,
  };
}

export type NotificationsState = ReturnType<typeof useNotifications>;
