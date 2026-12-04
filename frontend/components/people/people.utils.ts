import type {
  ApiFriendUser,
  ApiIncomingRequest,
  ApiOutgoingRequest,
  ApiPublicProfile,
  ApiPublicUser,
  FriendRequest,
  FriendshipStatus,
  PublicProfile,
  PublicUser,
} from './people.types';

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

/**
 * Mapea un amigo del API al modelo UI.
 *
 * `onlineStatus: null` (sin permiso) → no se pinta presencia (`online` omitted).
 */
export function mapApiFriend(user: ApiFriendUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    ...(user.onlineStatus == null
      ? {}
      : { online: user.onlineStatus === 'online' }),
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
 * Mapea una solicitud saliente del API al modelo UI.
 *
 * El BE solo manda `recipient`; `fromUser` es un stub del usuario de sesión
 * (la UI de salientes solo pinta `toUser`).
 */
export function mapApiOutgoingRequest(
  request: ApiOutgoingRequest,
  sessionUserId: string
): FriendRequest {
  return {
    id: request.id,
    fromUserId: sessionUserId,
    toUserId: request.recipient.id,
    createdAt: request.createdAt,
    fromUser: {
      id: sessionUserId,
      username: '',
      displayName: null,
      avatarUrl: null,
    },
    toUser: mapApiUser(request.recipient),
  };
}

/**
 * Resuelve el estado de amistad en memoria.
 *
 * Prioridad: self → friends → incoming → outgoing → none.
 *
 * @param incomingFromIds - mapa `fromUserId → requestId`
 * @param outgoingIds - ids a los que enviamos solicitud (API + optimista)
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

/** Mapea el perfil público del API al modelo UI. */
export function mapApiPublicProfile(user: ApiPublicProfile): PublicProfile {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    createdAt: user.createdAt,
    role: user.role,
  };
}
