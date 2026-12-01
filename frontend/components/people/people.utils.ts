import type { ApiFriendUser, ApiIncomingRequest, ApiPublicUser, FriendRequest, PublicUser, FriendshipStatus } from './people.types';

/** Nombre visible o fallback a @username. */
export function getPublicDisplayName(user: PublicUser): string {
  const name = user.displayName?.trim();
  return name || user.username;
}

/** Inicial para avatar por defecto. */
export function getPublicInitial(user: PublicUser): string {
  return getPublicDisplayName(user).charAt(0).toUpperCase() || '?';
}

/** Mapea un user público del API al modelo UI (sin presencia). */
export function mapApiUser(user: ApiPublicUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
  };
}

/** Mapea un amigo del API al modelo UI, incluyendo `online`. */
export function mapApiFriend(user: ApiFriendUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    online: user.onlineStatus === 'online',
  };
}

/**
 * Mapea una solicitud entrante del API al modelo UI.
 *
 * El BE solo manda `requestedBy`; `toUser` es un stub del usuario de sesión
 * (la UI de entrantes solo pinta `fromUser`).
 */
export function mapApiIncomingRequest(
  request: ApiIncomingRequest,
  sessionUserId: string
): FriendRequest {
  return {
    id: request.id,
    fromUserId: request.requestedBy.id,
    toUserId: sessionUserId,
    createdAt: request.createdAt,
    fromUser: mapApiUser(request.requestedBy),
    toUser: {
      id: sessionUserId,
      username: '',
      displayName: null,
      avatarUrl: null,
    },
  };
}

/**
 * Resuelve el estado de amistad en memoria.
 *
 * `incomingFromIds`: mapa `fromUserId → requestId`.
 * `outgoingIds`: ids a los que enviamos solicitud (optimista / caché local
 * hasta que el BE liste salientes).
 */
export function resolveFriendshipStatus(
  sessionUserId: string,
  targetUserId: string,
  friendIds: Set<string>,
  incomingFromIds: Map<string, string>,
  outgoingIds: Set<string> = new Set()
): FriendshipStatus {
  if (sessionUserId && targetUserId === sessionUserId) return 'self';
  if (friendIds.has(targetUserId)) return 'friends';
  if (incomingFromIds.has(targetUserId)) return 'incoming';
  if (outgoingIds.has(targetUserId)) return 'outgoing';
  return 'none';
}