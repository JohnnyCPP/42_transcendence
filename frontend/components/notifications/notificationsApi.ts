/**
 * Cliente tipado de notificaciones (WEB-NOTIF).
 *
 * Rutas: ver contrato en `notifications.types.ts`.
 * Soft-delete fuera de v1 FE.
 */

import { apiFetch } from '@/lib/apiClient';
import type { ApiNotification, AppNotification } from './notifications.types';
import { mapApiNotification } from './notifications.utils';

type ListResponse =
  | { notifications: ApiNotification[] }
  | ApiNotification[];

type UnreadCountResponse =
  | { count: number }
  | { unreadCount: number }
  | number;

function normalizeList(data: ListResponse): ApiNotification[] {
  return Array.isArray(data) ? data : data.notifications;
}

function normalizeUnreadCount(data: UnreadCountResponse): number {
  if (typeof data === 'number') return data;
  if ('count' in data && typeof data.count === 'number') return data.count;
  if ('unreadCount' in data && typeof data.unreadCount === 'number') {
    return data.unreadCount;
  }
  return 0;
}

/** `GET /notifications` — lista del usuario de sesión. */
export async function listNotifications(): Promise<AppNotification[]> {
  const data = await apiFetch<ListResponse>('/notifications');
  return normalizeList(data).map(mapApiNotification);
}

/** `GET /notifications/unread-count` */
export async function getUnreadNotificationCount(): Promise<number> {
  const data = await apiFetch<UnreadCountResponse>(
    '/notifications/unread-count'
  );
  return normalizeUnreadCount(data);
}

/** `POST /notifications/:id/read` */
export async function markNotificationRead(id: string): Promise<void> {
  await apiFetch(`/notifications/${id}/read`, { method: 'POST' });
}

/** `POST /notifications/read-all` */
export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch('/notifications/read-all', { method: 'POST' });
}
