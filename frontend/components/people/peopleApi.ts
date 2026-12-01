/**
 * Cliente tipado people / friends (API real).
 *
 * Rutas: ver contrato en `people.types.ts`.
 * Pendiente de BE: solicitudes salientes y perfil público genérico.
 */

import { apiFetch } from '@/lib/apiClient';
import type {
  ApiFriendUser,
  ApiIncomingRequest,
  ApiPublicUser,
  FriendRequest,
  FriendshipStatus,
  PublicUser,
} from './people.types';
import {
  mapApiFriend,
  mapApiIncomingRequest,
  mapApiUser,
  resolveFriendshipStatus,
} from './people.utils';

/** `GET /users/search?q=` — `q` vacío no llama al API (BE exige min 1). */
export async function searchUsers(query: string): Promise<PublicUser[]> {
  const q = query.trim();
  if (!q) return [];

  const data = await apiFetch<{ users: ApiPublicUser[] }>(
    `/users/search?q=${encodeURIComponent(q)}`
  );
  return data.users.map(mapApiUser);
}

/**
 * Perfil ajeno sin endpoint público aún.
 * Solo resuelve si el usuario está en amigos o en una solicitud entrante.
 */
export async function getPublicUser(userId: string): Promise<PublicUser> {
  const friends = await listFriends();
  const friend = friends.find((item) => item.id === userId);
  if (friend) return friend;

  // sessionUserId no es necesario para leer fromUser; usamos '' en el stub toUser.
  const incoming = await listIncomingRequests('');
  const fromIncoming = incoming.find((req) => req.fromUserId === userId);
  if (fromIncoming) return fromIncoming.fromUser;

  throw new Error('Perfil público no disponible todavía.');
}

/** `GET /friends` */
export async function listFriends(): Promise<PublicUser[]> {
  const data = await apiFetch<{ friends: ApiFriendUser[] }>('/friends');
  return data.friends.map(mapApiFriend);
}

/** `GET /friends/requests` (solo entrantes). */
export async function listIncomingRequests(
  sessionUserId: string
): Promise<FriendRequest[]> {
  const data = await apiFetch<{ requests: ApiIncomingRequest[] }>(
    '/friends/requests'
  );
  return data.requests.map((request) =>
    mapApiIncomingRequest(request, sessionUserId)
  );
}

/**
 * Solicitudes salientes: sin endpoint BE.
 * Devuelve `[]` para no romper la UI de la pestaña Solicitudes.
 */
export async function listOutgoingRequests(
  _sessionUserId: string
): Promise<FriendRequest[]> {
  return [];
}

/**
 * Estado de amistad compuesto (friends + incoming).
 * Pasa `outgoingIds` para recordar solicitudes enviadas en cliente.
 */
export async function getFriendshipStatus(
  sessionUserId: string,
  targetUserId: string,
  outgoingIds: Set<string> = new Set()
): Promise<FriendshipStatus> {
  if (sessionUserId && targetUserId === sessionUserId) return 'self';

  const [friends, incomingRequests] = await Promise.all([
    listFriends(),
    listIncomingRequests(sessionUserId),
  ]);

  const friendIds = new Set(friends.map((friend) => friend.id));
  const incomingFromIds = new Map(
    incomingRequests.map((request) => [request.fromUserId, request.id] as const)
  );

  return resolveFriendshipStatus(
    sessionUserId,
    targetUserId,
    friendIds,
    incomingFromIds,
    outgoingIds
  );
}

/** `POST /friends/requests` body `{ userId }`. */
export async function sendFriendRequest(
  _sessionUserId: string,
  targetUserId: string
): Promise<void> {
  await apiFetch('/friends/requests', {
    method: 'POST',
    body: JSON.stringify({ userId: targetUserId }),
  });
}

/** `POST /friends/requests/:id/accept` */
export async function acceptFriendRequest(requestId: string): Promise<void> {
  await apiFetch(`/friends/requests/${requestId}/accept`, {
    method: 'POST',
  });
}

/** `POST /friends/requests/:id/decline` */
export async function rejectFriendRequest(requestId: string): Promise<void> {
  await apiFetch(`/friends/requests/${requestId}/decline`, {
    method: 'POST',
  });
}

/** `DELETE /friends/:userId` */
export async function removeFriend(userId: string): Promise<void> {
  await apiFetch(`/friends/${userId}`, {
    method: 'DELETE',
  });
}

/** Id de solicitud entrante cuyo `fromUserId` es `userId`, o `null`. */
export async function findIncomingRequestId(
  sessionUserId: string,
  userId: string
): Promise<string | null> {
  const incoming = await listIncomingRequests(sessionUserId);
  return incoming.find((request) => request.fromUserId === userId)?.id ?? null;
}
