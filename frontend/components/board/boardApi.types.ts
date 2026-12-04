import type { TaskPriority } from '@/types/board';

/**
 * List / Card / Label tal como los serializa el API (JSON).
 *
 * Endpoints (sesión `/api/v1`):
 * - `GET/POST /boards/:boardId/lists`
 * - `PATCH /lists/:listId`
 * - `DELETE /lists/:listId` (archive)
 * - `POST /boards/:boardId/lists/reorder`
 * - `GET/POST /lists/:listId/cards` (create acepta `priority`)
 * - `GET/PATCH /cards/:cardId` (patch acepta `priority`, `assigneeIds`)
 * - `POST /cards/:cardId/move`
 * - `DELETE /cards/:cardId`
 * - `GET/POST /boards/:boardId/labels`
 * - `PATCH/DELETE /labels/:labelId`
 * - `GET /cards/:cardId/labels`
 * - `PUT/DELETE /cards/:cardId/labels/:labelId`
 *
 * Relacionados fuera de este módulo: `GET /boards/:boardId/access`,
 * comentarios `/cards/:cardId/comments`.
 *
 * Las fechas llegan como string ISO; no como `Date`.
 */

/** Lista del board (`ApiList`) con posición y versión para reorder/WS. */
export type ApiList = {
  id: string;
  boardId: string;
  name: string;
  position: number;
  /** Sube con cada cambio de la lista (Story 9.3). */
  version: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};

/**
 * Tarjeta del API.
 *
 * `assigneeIds` viene embebido en la card; los labels de la card van por
 * `GET /cards/:cardId/labels` (no en este shape).
 */
export type ApiCard = {
  id: string;
  listId: string;
  title: string;
  priority: TaskPriority;
  description: string | null;
  position: number;
  dueDate: string | null;
  /** Sube con cada cambio de la tarjeta (Story 9.3). */
  version: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  /** Usuarios asignados a la card (CARD-4). */
  assigneeIds: string[];
};

/**
 * Label de un board (`#rrggbb`).
 *
 * Scope: board. Se asocia a cards con PUT/DELETE en
 * `/cards/:cardId/labels/:labelId`.
 */
export type ApiLabel = {
  id: string;
  boardId: string;
  name: string;
  /** Color hex `#rrggbb`. */
  color: string;
};

/** Comentario de una card (soft-delete con `deletedAt`). */
export type ApiComment = {
  id: string;
  cardId: string;
  authorId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};
