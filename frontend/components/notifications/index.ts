/**
 * Dominio notificaciones (WEB-NOTIF).
 *
 * Rutas: campana del header + `/notifications`.
 * Datos: `notificationsApi` → `{ items }` + mapper `type`/`payload`.
 */

export { NotificationsPage } from './NotificationsPage';
export { NotificationsPanel } from './NotificationsPanel';
export { NotificationListItem } from './NotificationListItem';
export { useNotifications } from './useNotifications';
export type {
  AppNotification,
  ApiNotification,
  NotificationResource,
} from './notifications.types';
