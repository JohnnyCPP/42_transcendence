/**
 * Tipos del dominio notificaciones (UI + shapes del API).
 *
 * Contrato BE (Johnny / WEB-NOTIF):
 * - `GET /notifications` → lista del usuario de sesión
 * - `GET /notifications/unread-count` → número sin leer
 * - `POST /notifications/:id/read` → marca una como leída
 * - `POST /notifications/read-all` → marca todas como leídas
 * - `DELETE /notifications/:id` → soft-delete (fuera de v1 FE)
 *
 * El shape exacto del ítem aún puede ajustarse; los mappers toleran
 * campos opcionales (`title`/`message`/`body`, `resource`/`link`).
 */

/** Tipo de evento (extensible; el BE puede añadir valores). */
export type NotificationType = string;

/** Recurso relacionado para deep-link (ruta, no modal). */
export type NotificationResource = {
  kind: string;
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

/** Shape crudo tolerante del API (se afinará con el BE). */
export type ApiNotification = {
  id: string;
  type?: string;
  title?: string | null;
  message?: string | null;
  body?: string | null;
  createdAt: string;
  readAt?: string | null;
  isRead?: boolean;
  resource?: {
    kind?: string;
    type?: string;
    id?: string;
    boardId?: string | null;
  } | null;
  link?: string | null;
  href?: string | null;
};
