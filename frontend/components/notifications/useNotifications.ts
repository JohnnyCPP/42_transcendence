'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AppNotification } from './notifications.types';
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notificationsApi';

/**
 * Estado compartido de notificaciones (panel del header + página).
 *
 * Carga lista y unread-count; mutaciones optimistas de `readAt` / contador.
 */
export function useNotifications(options?: { autoLoad?: boolean }) {
  const autoLoad = options?.autoLoad ?? true;

  const [items, setItems] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [list, count] = await Promise.all([
        listNotifications(),
        getUnreadNotificationCount(),
      ]);
      setItems(list);
      setUnreadCount(count);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las notificaciones'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const count = await getUnreadNotificationCount();
      setUnreadCount(count);
    } catch {
      // El badge puede quedar stale; no spameamos error aquí.
    }
  }, []);

  useEffect(() => {
    if (autoLoad) void refresh();
  }, [autoLoad, refresh]);

  /** Marca una como leída (optimista) y opcionalmente deja navegar al padre. */
  const markRead = useCallback(async (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id && !item.readAt
          ? { ...item, readAt: new Date().toISOString() }
          : item
      )
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await markNotificationRead(id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo marcar como leída'
      );
      await refresh();
    }
  }, [refresh]);

  /** Marca todas como leídas. */
  const markAllRead = useCallback(async () => {
    setIsBusy(true);
    setError(null);
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) => (item.readAt ? item : { ...item, readAt: now }))
    );
    setUnreadCount(0);
    try {
      await markAllNotificationsRead();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron marcar todas como leídas'
      );
      await refresh();
    } finally {
      setIsBusy(false);
    }
  }, [refresh]);

  return {
    items,
    unreadCount,
    isLoading,
    isBusy,
    error,
    refresh,
    refreshUnreadCount,
    markRead,
    markAllRead,
  };
}
