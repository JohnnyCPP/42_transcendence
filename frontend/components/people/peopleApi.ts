/**
 * Cliente tipado people / friends.
 *
 * Hoy usa mock en memoria. Cuando el BE exista, sustituir el cuerpo
 * por `apiFetch` a las rutas documentadas en `people.types.ts`.
 */

import type { FriendRequest, FriendshipStatus, PublicUser } from './people.types';
import {
  mockAcceptRequest,
  mockGetPublicUser,
  mockHasIncoming,
  mockHasOutgoing,
  mockIsFriend,
  mockListFriends,
  mockListIncoming,
  mockListOutgoing,
  mockRejectRequest,
  mockRemoveFriend,
  mockSearchUsers,
  mockSendRequest,
} from './peopleMock';

/** Delay artificial para simular red en la UI. */
function delay(ms = 180): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function searchUsers(query: string): Promise<PublicUser[]> {
  await delay();
  return mockSearchUsers(query);
}

export async function getPublicUser(userId: string): Promise<PublicUser> {
  await delay();
  const user = mockGetPublicUser(userId);
  if (!user) throw new Error('Usuario no encontrado.');
  return user;
}

export async function listFriends(): Promise<PublicUser[]> {
  await delay();
  return mockListFriends();
}

export async function listIncomingRequests(
  sessionUserId: string
): Promise<FriendRequest[]> {
  await delay();
  return mockListIncoming(sessionUserId);
}

export async function listOutgoingRequests(
  sessionUserId: string
): Promise<FriendRequest[]> {
  await delay();
  return mockListOutgoing(sessionUserId);
}

export async function getFriendshipStatus(
  sessionUserId: string,
  targetUserId: string
): Promise<FriendshipStatus> {
  await delay(80);
  if (sessionUserId && targetUserId === sessionUserId) return 'self';
  if (mockIsFriend(targetUserId)) return 'friends';
  if (mockHasOutgoing(targetUserId)) return 'outgoing';
  if (mockHasIncoming(targetUserId)) return 'incoming';
  return 'none';
}

export async function sendFriendRequest(
  sessionUserId: string,
  targetUserId: string
): Promise<FriendRequest> {
  await delay();
  const target = mockGetPublicUser(targetUserId);
  if (!target) throw new Error('Usuario no encontrado.');
  return mockSendRequest(sessionUserId, target);
}

export async function acceptFriendRequest(requestId: string): Promise<void> {
  await delay();
  mockAcceptRequest(requestId);
}

export async function rejectFriendRequest(requestId: string): Promise<void> {
  await delay();
  mockRejectRequest(requestId);
}

export async function removeFriend(userId: string): Promise<void> {
  await delay();
  mockRemoveFriend(userId);
}

export function findIncomingRequestId(userId: string): string | null {
  return mockHasIncoming(userId)?.id ?? null;
}
