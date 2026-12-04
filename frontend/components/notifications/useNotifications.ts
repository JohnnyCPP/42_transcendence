'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AppNotification } from './notifications.types';
import {
  deleteNotification,
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notificationsApi';

const DEFAULT_PAGE_SIZE = 20;

/**
 * Estado compartido de notificaciones (panel del header + página).
 *
 * Carga lista paginada + unread-count; mutaciones optimistas de read / delete.
 */
export function useNotifications(options?: {
  autoLoad?: boolean;
  pageSize?: number;
}) {
  const autoLoad = options?.autoLoad ?? true;
  const pageSize = options?.pageSize ?? DEFAULT_PAGE_SIZE;

  const [items, setItems] = useState<AppNotification[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [page, count] = await Promise.all([
        listNotifications({ limit: pageSize }),
        getUnreadNotificationCount(),
      ]);
      setItems(page.items);
      setNextCursor(page.nextCursor);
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
  }, [pageSize]);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const count = await getUnreadNotificationCount();
      setUnreadCount(count);
    } catch {
      // El badge puede quedar stale; no spameamos error aquí.
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoadingMore || isLoading) return;

    setIsLoadingMore(true);
    setError(null);
    try {
      const page = await listNotifications({
        cursor: nextCursor,
        limit: pageSize,
      });
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const appended = page.items.filter((item) => !seen.has(item.id));
        return [...prev, ...appended];
      });
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar más notificaciones'
      );
    } finally {
      setIsLoadingMore(false);
    }
  }, [nextCursor, isLoadingMore, isLoading, pageSize]);

  useEffect(() => {
    if (autoLoad) void refresh();
  }, [autoLoad, refresh]);

  /** Marca una como leída (optimista) y opcionalmente deja navegar al padre. */
  const markRead = useCallback(
    async (id: string) => {
      let shouldDecrement = false;
      setItems((prev) => {
        const current = prev.find((item) => item.id === id);
        shouldDecrement = Boolean(current && !current.readAt);
        if (!shouldDecrement) return prev;
        return prev.map((item) =>
          item.id === id
            ? { ...item, readAt: new Date().toISOString() }
            : item
        );
      });
      if (shouldDecrement) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }

      try {
        await markNotificationRead(id);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'No se pudo marcar como leída'
        );
        await refresh();
      }
    },
    [refresh]
  );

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

  /** Soft-delete (optimista): sale de la lista y baja unread si estaba sin leer. */
  const remove = useCallback(
    async (id: string) => {
      let wasUnread = false;
      setItems((prev) => {
        const current = prev.find((item) => item.id === id);
        wasUnread = Boolean(current && !current.readAt);
        return prev.filter((item) => item.id !== id);
      });
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }

      try {
        await deleteNotification(id);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar la notificación'
        );
        await refresh();
      }
    },
    [refresh]
  );

  return {
    items,
    nextCursor,
    hasMore: Boolean(nextCursor),
    unreadCount,
    isLoading,
    isLoadingMore,
    isBusy,
    error,
    refresh,
    refreshUnreadCount,
    loadMore,
    markRead,
    markAllRead,
    remove,
  };
}
