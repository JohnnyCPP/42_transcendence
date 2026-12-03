/**
 * Dominio notificaciones (WEB-NOTIF).
 *
 * Rutas: campana del header + `/notifications`.
 * Datos: `notificationsApi` → contrato Johnny (list / unread / read / read-all).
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
