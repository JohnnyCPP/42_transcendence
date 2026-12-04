/**
 * Tipos del dominio notificaciones (UI + shapes del API).
 *
 * Contrato BE (WEB-NOTIF):
 * - `GET /notifications` → `{ items, nextCursor }`
 * - `GET /notifications/unread-count` → `{ count }`
 * - `POST /notifications/:id/read` → `{ ok: true }`
 * - `POST /notifications/read-all` → `{ count }`
 * - `DELETE /notifications/:id` → soft-delete
 * - WS `notification:new` con el mismo shape de ítem (ISO dates; FE aún no escucha)
 */

/** Tipos de evento que emite el BE hoy. */
export const NOTIFICATION_TYPES = {
  CARD_ASSIGNED: 'card_assigned',
  CARD_UNASSIGNED: 'card_unassigned',
  COMMENT_ADDED: 'comment_added',
  CARD_MOVED: 'card_moved',
  CARD_DUE_DATE_CHANGED: 'card_due_date_changed',
  CARD_DELETED: 'card_deleted',
  ORG_MEMBER_ADDED: 'org_member_added',
  ORG_MEMBER_REMOVED: 'org_member_removed',
  ORG_ROLE_CHANGED: 'org_role_changed',
  BOARD_MEMBER_ADDED: 'board_member_added',
  BOARD_MEMBER_REMOVED: 'board_member_removed',
  BOARD_INVITATION: 'board_invitation',
  ORG_INVITATION: 'org_invitation',
} as const;

export type NotificationType =
  | (typeof NOTIFICATION_TYPES)[keyof typeof NOTIFICATION_TYPES]
  | string;

export type NotificationEntityType =
  | 'card'
  | 'board'
  | 'organization'
  | 'user'
  | string;

/** Recurso relacionado para deep-link (ruta, no modal). */
export type NotificationResource = {
  kind: NotificationEntityType;
  id: string;
  boardId?: string | null;
};

/** Modelo UI de una notificación. */
export type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  createdAt: string;
  readAt: string | null;
  resource: NotificationResource | null;
  /** Ruta interna resuelta; `null` si no hay destino. */
  href: string | null;
};

/**
 * Ítem crudo del API / WS (`notification:new`).
 *
 * Las fechas llegan como ISO string en JSON (y en el mensaje WS).
 */
export type ApiNotification = {
  id: string;
  userId?: string;
  actorId?: string | null;
  type: string;
  entityType: string;
  entityId: string;
  payload?: Record<string, unknown> | null;
  readAt?: string | null;
  createdAt: string;
};
