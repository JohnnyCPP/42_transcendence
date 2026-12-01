/**
 * Tipos del dominio people / friends (UI + shapes del API).
 *
 * Contrato BE:
 * - `GET /users/search?q=` → `{ users: ApiPublicUser[], pagination }`
 * - `GET /friends` → `{ friends: ApiFriendUser[] }`
 * - `GET /friends/requests` → `{ requests: ApiIncomingRequest[] }` (solo entrantes)
 * - `POST /friends/requests` body `{ userId }`
 * - `POST /friends/requests/:id/accept|decline`
 * - `DELETE /friends/:userId`
 *
 * Perfil público genérico (`GET /users/:id`) sigue siendo solo mod/admin.
 * Solicitudes salientes: sin endpoint aún.
 */

/** Relación de amistad respecto al usuario autenticado. */
export type FriendshipStatus =
  | 'none'
  | 'friends'
  | 'outgoing' // yo pedí amistad
  | 'incoming' // me pidieron amistad
  | 'self';

/** Usuario visible en directorio / perfil público (modelo UI). */
export type PublicUser = {
  id: string;
  username: string;
  displayName: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  /** Derivado de `onlineStatus` del BE o de presencia WS. */
  online?: boolean;
};

/** Solicitud de amistad en la UI (entrante o saliente). */
export type FriendRequest = {
  id: string;
  fromUserId: string;
  toUserId: string;
  createdAt: string;
  fromUser: PublicUser;
  toUser: PublicUser;
};

export type PeopleTab = 'search' | 'friends' | 'pending';

export const PEOPLE_TAB_LABELS: Record<PeopleTab, string> = {
  search: 'Buscar',
  friends: 'Amigos',
  pending: 'Solicitudes',
};

export const FRIENDSHIP_STATUS_LABELS: Record<FriendshipStatus, string> = {
  none: 'Sin relación',
  friends: 'Amigos',
  outgoing: 'Solicitud enviada',
  incoming: 'Solicitud recibida',
  self: 'Tú',
};

/** Shape de `GET /users/search` y de `requestedBy` en solicitudes. */
export type ApiPublicUser = {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
};

/** Shape de cada ítem en `GET /friends`. */
export type ApiFriendUser = ApiPublicUser & {
  onlineStatus: 'online' | 'offline' | null;
};

/** Shape de cada ítem en `GET /friends/requests` (solo entrantes). */
export type ApiIncomingRequest = {
  id: string;
  /** ISO string tras JSON; el BE tipa `Date` en Zod. */
  createdAt: string;
  requestedBy: ApiPublicUser;
};
