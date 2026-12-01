'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth';
import { ApiError } from '@/lib/apiClient';
import type {
  FriendRequest,
  FriendshipStatus,
  PeopleTab,
  PublicUser,
} from './people.types';
import {
  acceptFriendRequest,
  findIncomingRequestId,
  listFriends,
  listIncomingRequests,
  rejectFriendRequest,
  removeFriend,
  searchUsers,
  sendFriendRequest,
} from './peopleApi';
import { resolveFriendshipStatus } from './people.utils';

/**
 * Estado de `/people`: búsqueda, amigos, solicitudes y acciones.
 *
 * Las solicitudes salientes se cachean en cliente (el BE aún no las lista).
 */
export function usePeopleDirectory(initialTab: PeopleTab = 'search') {
  const { user } = useAuth();
  const sessionUserId = user?.id ?? '';

  const [tab, setTab] = useState<PeopleTab>(initialTab);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicUser[]>([]);
  const [friends, setFriends] = useState<PublicUser[]>([]);
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [statusByUserId, setStatusByUserId] = useState<
    Record<string, FriendshipStatus>
  >({});
  const [outgoingUsers, setOutgoingUsers] = useState<Record<string, PublicUser>>(
    {}
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Ids a los que enviamos solicitud; ref para no perderlos al refrescar search. */
  const outgoingIdsRef = useRef(new Set<string>());

  const rememberOutgoing = useCallback((target: PublicUser) => {
    outgoingIdsRef.current.add(target.id);
    setOutgoingUsers((prev) => ({ ...prev, [target.id]: target }));
    setStatusByUserId((prev) => ({ ...prev, [target.id]: 'outgoing' }));
  }, []);

  const forgetOutgoing = useCallback((userId: string) => {
    outgoingIdsRef.current.delete(userId);
    setOutgoingUsers((prev) => {
      if (!(userId in prev)) return prev;
      const next = { ...prev };
      delete next[userId];
      return next;
    });
  }, []);

  const refreshStatuses = useCallback(
    async (users: PublicUser[]) => {
      if (!sessionUserId) return;

      const [friendsList, incomingList] = await Promise.all([
        listFriends(),
        listIncomingRequests(sessionUserId),
      ]);

      const friendIds = new Set(friendsList.map((friend) => friend.id));
      const incomingFromIds = new Map(
        incomingList.map((request) => [request.fromUserId, request.id] as const)
      );

      // Si ya son amigos, limpiamos la caché saliente.
      for (const friendId of friendIds) {
        if (outgoingIdsRef.current.has(friendId)) {
          forgetOutgoing(friendId);
        }
      }

      const entries = users.map((item) => {
        const status = resolveFriendshipStatus(
          sessionUserId,
          item.id,
          friendIds,
          incomingFromIds,
          outgoingIdsRef.current
        );
        return [item.id, status] as const;
      });

      setStatusByUserId((prev) => ({
        ...prev,
        ...Object.fromEntries(entries),
      }));
    },
    [sessionUserId, forgetOutgoing]
  );

  const loadSearch = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const users = await searchUsers(query);
      setResults(users);
      await refreshStatuses(users);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo buscar usuarios'
      );
    } finally {
      setIsLoading(false);
    }
  }, [query, refreshStatuses]);

  const loadFriends = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const users = await listFriends();
      setFriends(users);
      for (const friend of users) {
        forgetOutgoing(friend.id);
      }
      setStatusByUserId((prev) => ({
        ...prev,
        ...Object.fromEntries(users.map((item) => [item.id, 'friends' as const])),
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar los amigos'
      );
    } finally {
      setIsLoading(false);
    }
  }, [forgetOutgoing]);

  const loadPending = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const inReqs = await listIncomingRequests(sessionUserId);
      setIncoming(inReqs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las solicitudes'
      );
    } finally {
      setIsLoading(false);
    }
  }, [sessionUserId]);

  useEffect(() => {
    if (tab === 'search') void loadSearch();
    if (tab === 'friends') void loadFriends();
    if (tab === 'pending') void loadPending();
  }, [tab, loadSearch, loadFriends, loadPending]);

  const runUserAction = useCallback(
    async (userId: string, action: () => Promise<void>) => {
      setIsBusy(true);
      setBusyUserId(userId);
      setError(null);
      try {
        await action();
        if (tab === 'search') await loadSearch();
        if (tab === 'friends') await loadFriends();
        if (tab === 'pending') await loadPending();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Acción no disponible');
      } finally {
        setIsBusy(false);
        setBusyUserId(null);
      }
    },
    [tab, loadSearch, loadFriends, loadPending]
  );

  const handleAdd = (userId: string) =>
    runUserAction(userId, async () => {
      const target =
        results.find((item) => item.id === userId) ??
        outgoingUsers[userId] ??
        ({
          id: userId,
          username: '',
          displayName: null,
          avatarUrl: null,
        } satisfies PublicUser);

      try {
        await sendFriendRequest(sessionUserId, userId);
      } catch (err) {
        // Ya había solicitud pendiente: tratamos como saliente, no como error.
        if (
          !(err instanceof ApiError && err.error === 'FRIEND_REQUEST_PENDING')
        ) {
          throw err;
        }
      }
      rememberOutgoing(target);
    });

  const handleRemove = (userId: string) =>
    runUserAction(userId, async () => {
      await removeFriend(userId);
      forgetOutgoing(userId);
    });

  const handleAccept = (userId: string) =>
    runUserAction(userId, async () => {
      const requestId = await findIncomingRequestId(sessionUserId, userId);
      if (!requestId) throw new Error('No hay solicitud entrante.');
      await acceptFriendRequest(requestId);
      forgetOutgoing(userId);
    });

  const handleReject = (userId: string) =>
    runUserAction(userId, async () => {
      const requestId = await findIncomingRequestId(sessionUserId, userId);
      if (!requestId) throw new Error('No hay solicitud entrante.');
      await rejectFriendRequest(requestId);
    });

  const handleAcceptRequest = (requestId: string, userId: string) =>
    runUserAction(userId, async () => {
      await acceptFriendRequest(requestId);
      forgetOutgoing(userId);
    });

  const handleRejectRequest = (requestId: string, userId: string) =>
    runUserAction(userId, () => rejectFriendRequest(requestId));

  const outgoing: FriendRequest[] = Object.values(outgoingUsers).map(
    (toUser) => ({
      id: `local-outgoing-${toUser.id}`,
      fromUserId: sessionUserId,
      toUserId: toUser.id,
      createdAt: '',
      fromUser: {
        id: sessionUserId,
        username: user?.username ?? '',
        displayName: user?.name ?? null,
        avatarUrl: user?.avatar ?? null,
      },
      toUser,
    })
  );

  return {
    tab,
    setTab,
    query,
    setQuery,
    results,
    friends,
    incoming,
    outgoing,
    statusByUserId,
    isLoading,
    isBusy,
    busyUserId,
    error,
    pendingCount: incoming.length + outgoing.length,
    handleSearchSubmit: (event: React.FormEvent) => {
      event.preventDefault();
      void loadSearch();
    },
    handleAdd,
    handleRemove,
    handleAccept,
    handleReject,
    handleAcceptRequest,
    handleRejectRequest,
  };
}
