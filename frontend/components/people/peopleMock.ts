/**
 * Datos en memoria para desarrollar el FE de friends sin BE.
 * Sustituir por `peopleApi` real cuando existan los endpoints.
 */

import type { FriendRequest, PublicUser } from './people.types';

const now = () => new Date().toISOString();

export const MOCK_PUBLIC_USERS: PublicUser[] = [
  {
    id: 'mock-user-ana',
    username: 'ana',
    displayName: 'Ana García',
    email: 'ana@example.com',
    online: true,
  },
  {
    id: 'mock-user-bruno',
    username: 'bruno',
    displayName: 'Bruno Díaz',
    email: 'bruno@example.com',
    online: false,
  },
  {
    id: 'mock-user-carla',
    username: 'carla',
    displayName: 'Carla Ruiz',
    email: null,
    online: true,
  },
  {
    id: 'mock-user-diego',
    username: 'diego',
    displayName: null,
    email: 'diego@example.com',
    online: false,
  },
  {
    id: 'mock-user-elena',
    username: 'elena',
    displayName: 'Elena Soto',
    email: 'elena@example.com',
    online: true,
  },
];

/** Amigos del usuario de sesión (ids). Mutado en runtime por las acciones. */
let friendIds = new Set<string>(['mock-user-ana', 'mock-user-carla']);

/** Solicitudes pendientes (mutables). */
let pendingRequests: FriendRequest[] = [
  {
    id: 'req-incoming-bruno',
    fromUserId: 'mock-user-bruno',
    toUserId: 'session',
    createdAt: now(),
    fromUser: MOCK_PUBLIC_USERS[1],
    toUser: {
      id: 'session',
      username: 'me',
      displayName: 'Yo',
    },
  },
  {
    id: 'req-outgoing-elena',
    fromUserId: 'session',
    toUserId: 'mock-user-elena',
    createdAt: now(),
    fromUser: {
      id: 'session',
      username: 'me',
      displayName: 'Yo',
    },
    toUser: MOCK_PUBLIC_USERS[4],
  },
];

function findUser(userId: string): PublicUser | undefined {
  return MOCK_PUBLIC_USERS.find((user) => user.id === userId);
}

export function mockSearchUsers(query: string): PublicUser[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...MOCK_PUBLIC_USERS];
  return MOCK_PUBLIC_USERS.filter((user) => {
    const name = (user.displayName ?? '').toLowerCase();
    return user.username.toLowerCase().includes(q) || name.includes(q);
  });
}

export function mockGetPublicUser(userId: string): PublicUser | null {
  return findUser(userId) ?? null;
}

export function mockListFriends(): PublicUser[] {
  return MOCK_PUBLIC_USERS.filter((user) => friendIds.has(user.id));
}

export function mockListIncoming(sessionUserId: string): FriendRequest[] {
  return pendingRequests.filter((req) => req.toUserId === sessionUserId || req.toUserId === 'session');
}

export function mockListOutgoing(sessionUserId: string): FriendRequest[] {
  return pendingRequests.filter(
    (req) => req.fromUserId === sessionUserId || req.fromUserId === 'session'
  );
}

export function mockIsFriend(userId: string): boolean {
  return friendIds.has(userId);
}

export function mockHasOutgoing(userId: string): boolean {
  return pendingRequests.some(
    (req) =>
      (req.fromUserId === 'session' || req.fromUserId === 'me') &&
      req.toUserId === userId
  );
}

export function mockHasIncoming(userId: string): FriendRequest | undefined {
  return pendingRequests.find(
    (req) =>
      req.fromUserId === userId &&
      (req.toUserId === 'session' || req.toUserId === 'me')
  );
}

export function mockSendRequest(
  sessionUserId: string,
  target: PublicUser
): FriendRequest {
  if (friendIds.has(target.id)) {
    throw new Error('Ya sois amigos.');
  }
  if (mockHasOutgoing(target.id) || mockHasIncoming(target.id)) {
    throw new Error('Ya hay una solicitud pendiente con este usuario.');
  }

  const request: FriendRequest = {
    id: `req-${Date.now()}`,
    fromUserId: sessionUserId || 'session',
    toUserId: target.id,
    createdAt: now(),
    fromUser: {
      id: sessionUserId || 'session',
      username: 'me',
      displayName: 'Yo',
    },
    toUser: target,
  };
  pendingRequests = [...pendingRequests, request];
  return request;
}

export function mockAcceptRequest(requestId: string): void {
  const request = pendingRequests.find((item) => item.id === requestId);
  if (!request) throw new Error('Solicitud no encontrada.');
  const otherId =
    request.fromUserId === 'session' || request.fromUserId === 'me'
      ? request.toUserId
      : request.fromUserId;
  friendIds.add(otherId);
  pendingRequests = pendingRequests.filter((item) => item.id !== requestId);
}

export function mockRejectRequest(requestId: string): void {
  const exists = pendingRequests.some((item) => item.id === requestId);
  if (!exists) throw new Error('Solicitud no encontrada.');
  pendingRequests = pendingRequests.filter((item) => item.id !== requestId);
}

export function mockRemoveFriend(userId: string): void {
  if (!friendIds.has(userId)) throw new Error('No está en tu lista de amigos.');
  friendIds.delete(userId);
}
