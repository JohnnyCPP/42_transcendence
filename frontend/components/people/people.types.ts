/**
 * Tipos del dominio people / friends (UI + shapes del API).
 *
 * Contrato BE:
 * - `GET /users/search?q=` → `{ users: ApiPublicUser[], pagination }`
 * - `GET /friends` → `{ friends: ApiFriendUser[] }`
 * - `GET /friends/requests` → `{ requests: ApiIncomingRequest[] }` (solo entrantes)
 * - `GET /friends/requests/outgoing` → `{ requests: ApiOutgoingRequest[] }`
 * - `POST /friends/requests` body `{ userId }`
 * - `POST /friends/requests/:id/accept|decline`
 * - `DELETE /friends/:userId`
 * - `GET /users/:id/profile` → `{ user: ApiPublicProfile }`
 * - `GET /users/:id/friends` → `{ friends: ApiFriendUser[] }`
 *   (`onlineStatus` es `null` si el visitante no puede ver esa presencia)
 *
 * `GET /users/:id` (gestión) sigue siendo solo mod/admin.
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

/**
 * Solicitud de amistad en la UI (entrante o saliente).
 * En entrantes la UI pinta `fromUser`; en salientes, `toUser`.
 */
export type FriendRequest = {
  id: string;
  fromUserId: string;
  toUserId: string;
  createdAt: string;
  fromUser: PublicUser;
  toUser: PublicUser;
};

/** Pestaña activa de `/people`. */
export type PeopleTab = 'search' | 'friends' | 'pending';

/** Etiquetas de UI para cada pestaña. */
export const PEOPLE_TAB_LABELS: Record<PeopleTab, string> = {
  search: 'Buscar',
  friends: 'Amigos',
  pending: 'Solicitudes',
};

/** Etiquetas de UI para cada estado de amistad. */
export const FRIENDSHIP_STATUS_LABELS: Record<FriendshipStatus, string> = {
  none: 'Sin relación',
  friends: 'Amigos',
  outgoing: 'Solicitud enviada',
  incoming: 'Solicitud recibida',
  self: 'Tú',
};

/** Shape de `GET /users/search` y de `requestedBy` / `recipient` en solicitudes. */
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

/**
 * Shape de `GET /users/:id/profile`.
 * Extiende el user público con bio, fecha de alta y rol.
 */
export type ApiPublicProfile = ApiPublicUser & {
  bio: string | null;
  createdAt: string;
  role: 'user' | 'moderator' | 'admin';
};

/** Perfil público en el modelo UI (`ApiPublicProfile` mapeado). */
export type PublicProfile = PublicUser & {
  bio: string | null;
  createdAt: string;
  role: 'user' | 'moderator' | 'admin';
};

/** Shape de cada ítem en `GET /friends/requests/outgoing`. */
export type ApiOutgoingRequest = {
  id: string;
  /** ISO string tras JSON; el BE tipa `Date` en Zod. */
  createdAt: string;
  recipient: ApiPublicUser;
};
