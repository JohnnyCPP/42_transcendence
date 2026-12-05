/**
 * Cliente tipado people / friends (API real).
 *
 * Rutas: ver contrato en `people.types.ts`.
 * La presencia en directo se gestiona en FriendsRealtimeProvider.
 */

import { apiFetch } from '@/lib/apiClient';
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
import {
  mapApiFriend,
  mapApiIncomingRequest,
  mapApiOutgoingRequest,
  mapApiPublicProfile,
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

/** `GET /users/:id/profile` — perfil público de cualquier usuario activo. */
export async function getPublicUser(userId: string): Promise<PublicProfile> {
  const data = await apiFetch<{ user: ApiPublicProfile }>(
    `/users/${userId}/profile`
  );
  return mapApiPublicProfile(data.user);
}

/** `GET /friends` — amigos del usuario de sesión. */
export async function listFriends(): Promise<PublicUser[]> {
  const data = await apiFetch<{ friends: ApiFriendUser[] }>('/friends');
  return data.friends.map(mapApiFriend);
}

/**
 * `GET /users/:id/friends` — amigos del perfil visitado.
 *
 * Misma shape que `/friends`; `onlineStatus` puede ser `null` si el
 * visitante no es amigo de ese contacto (ni es él mismo).
 */
export async function listUserFriends(userId: string): Promise<PublicUser[]> {
  const data = await apiFetch<{ friends: ApiFriendUser[] }>(
    `/users/${userId}/friends`
  );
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

/** `GET /friends/requests/outgoing` */
export async function listOutgoingRequests(
  sessionUserId: string
): Promise<FriendRequest[]> {
  const data = await apiFetch<{ requests: ApiOutgoingRequest[] }>(
    '/friends/requests/outgoing'
  );
  return data.requests.map((request) =>
    mapApiOutgoingRequest(request, sessionUserId)
  );
}

/**
 * Estado de amistad compuesto (friends + incoming + outgoing).
 * Una sola ronda de fetches en paralelo.
 */
export async function getFriendshipStatus(
  sessionUserId: string,
  targetUserId: string
): Promise<FriendshipStatus> {
  if (sessionUserId && targetUserId === sessionUserId) return 'self';

  const [friends, incomingRequests, outgoingRequests] = await Promise.all([
    listFriends(),
    listIncomingRequests(sessionUserId),
    listOutgoingRequests(sessionUserId),
  ]);

  const friendIds = new Set(friends.map((friend) => friend.id));
  const incomingFromIds = new Map(
    incomingRequests.map((request) => [request.fromUserId, request.id] as const)
  );
  const outgoingIds = new Set(
    outgoingRequests.map((request) => request.toUserId)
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
  window.dispatchEvent(new Event('taskflow:friends-changed'));
}

/** `POST /friends/requests/:id/decline` */
export async function rejectFriendRequest(requestId: string): Promise<void> {
  await apiFetch(`/friends/requests/${requestId}/decline`, {
    method: 'POST',
  });
  window.dispatchEvent(new Event('taskflow:friends-changed'));
}

/** `DELETE /friends/:userId` */
export async function removeFriend(userId: string): Promise<void> {
  await apiFetch(`/friends/${userId}`, {
    method: 'DELETE',
  });
  window.dispatchEvent(new Event('taskflow:friends-changed'));
}

/** Id de solicitud entrante cuyo `fromUserId` es `userId`, o `null`. */
export async function findIncomingRequestId(
  sessionUserId: string,
  userId: string
): Promise<string | null> {
  const incoming = await listIncomingRequests(sessionUserId);
  return incoming.find((request) => request.fromUserId === userId)?.id ?? null;
}
