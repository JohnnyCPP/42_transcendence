/**
 * Tipos del dominio people / friends (UI).
 *
 * Contrato previsto (BE pendiente):
 * - `GET /users/search?q=`
 * - `GET /users/:id` (perfil público, sin rol admin)
 * - `GET/POST/DELETE /friends…` + accept/reject de solicitudes
 */

/** Relación de amistad respecto al usuario autenticado. */
export type FriendshipStatus =
  | 'none'
  | 'friends'
  | 'outgoing' // yo pedí amistad
  | 'incoming' // me pidieron amistad
  | 'self';

/** Usuario visible en directorio / perfil público. */
export type PublicUser = {
  id: string;
  username: string;
  displayName: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  /** Online status (subject); mock hasta BE/WS global. */
  online?: boolean;
};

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
