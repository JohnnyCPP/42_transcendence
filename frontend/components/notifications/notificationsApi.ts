/**
 * Cliente tipado de notificaciones (WEB-NOTIF).
 *
 * Rutas: ver contrato en `notifications.types.ts`.
 */

import { apiFetch } from '@/lib/apiClient';
import type { ApiNotification, AppNotification } from './notifications.types';
import { mapApiNotification } from './notifications.utils';

type ListResponse = {
  items: ApiNotification[];
  nextCursor: string | null;
};

type UnreadCountResponse = {
  count: number;
};

export type ListNotificationsOptions = {
  cursor?: string | null;
  limit?: number;
};

export type ListNotificationsResult = {
  items: AppNotification[];
  nextCursor: string | null;
};

/** `GET /notifications` — página del usuario de sesión (cursor-based). */
export async function listNotifications(
  options: ListNotificationsOptions = {}
): Promise<ListNotificationsResult> {
  const params = new URLSearchParams();
  if (options.limit != null) params.set('limit', String(options.limit));
  if (options.cursor) params.set('cursor', options.cursor);
  const query = params.toString();
  const data = await apiFetch<ListResponse>(
    `/notifications${query ? `?${query}` : ''}`
  );
  return {
    items: (data.items ?? []).map(mapApiNotification),
    nextCursor: data.nextCursor ?? null,
  };
}

/** `GET /notifications/unread-count` */
export async function getUnreadNotificationCount(): Promise<number> {
  const data = await apiFetch<UnreadCountResponse>(
    '/notifications/unread-count'
  );
  return typeof data.count === 'number' ? data.count : 0;
}

/** `POST /notifications/:id/read` */
export async function markNotificationRead(id: string): Promise<void> {
  await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
}

/** `POST /notifications/read-all` */
export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch('/notifications/read-all', { method: 'POST' });
}

/** `DELETE /notifications/:id` — soft-delete. */
export async function deleteNotification(id: string): Promise<void> {
  await apiFetch(`/notifications/${id}`, { method: 'DELETE' });
}
