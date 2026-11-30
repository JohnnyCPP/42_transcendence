'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth';
import type {
  FriendRequest,
  FriendshipStatus,
  PeopleTab,
  PublicUser,
} from './people.types';
import {
  acceptFriendRequest,
  findIncomingRequestId,
  getFriendshipStatus,
  listFriends,
  listIncomingRequests,
  listOutgoingRequests,
  rejectFriendRequest,
  removeFriend,
  searchUsers,
  sendFriendRequest,
} from './peopleApi';

/**
 * Estado de `/people`: búsqueda, amigos, solicitudes y acciones.
 */
export function usePeopleDirectory(initialTab: PeopleTab = 'search') {
  const { user } = useAuth();
  const sessionUserId = user?.id ?? '';

  const [tab, setTab] = useState<PeopleTab>(initialTab);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicUser[]>([]);
  const [friends, setFriends] = useState<PublicUser[]>([]);
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [statusByUserId, setStatusByUserId] = useState<
    Record<string, FriendshipStatus>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshStatuses = useCallback(
    async (users: PublicUser[]) => {
      const entries = await Promise.all(
        users.map(async (item) => {
          const status = await getFriendshipStatus(sessionUserId, item.id);
          return [item.id, status] as const;
        })
      );
      setStatusByUserId((prev) => ({
        ...prev,
        ...Object.fromEntries(entries),
      }));
    },
    [sessionUserId]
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
      await refreshStatuses(users);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar los amigos'
      );
    } finally {
      setIsLoading(false);
    }
  }, [refreshStatuses]);

  const loadPending = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [inReqs, outReqs] = await Promise.all([
        listIncomingRequests(sessionUserId),
        listOutgoingRequests(sessionUserId),
      ]);
      setIncoming(inReqs);
      setOutgoing(outReqs);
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
      await sendFriendRequest(sessionUserId, userId);
    });

  const handleRemove = (userId: string) =>
    runUserAction(userId, () => removeFriend(userId));

  const handleAccept = (userId: string) =>
    runUserAction(userId, async () => {
      const requestId = findIncomingRequestId(userId);
      if (!requestId) throw new Error('No hay solicitud entrante.');
      await acceptFriendRequest(requestId);
    });

  const handleReject = (userId: string) =>
    runUserAction(userId, async () => {
      const requestId = findIncomingRequestId(userId);
      if (!requestId) throw new Error('No hay solicitud entrante.');
      await rejectFriendRequest(requestId);
    });

  const handleAcceptRequest = (requestId: string, userId: string) =>
    runUserAction(userId, () => acceptFriendRequest(requestId));

  const handleRejectRequest = (requestId: string, userId: string) =>
    runUserAction(userId, () => rejectFriendRequest(requestId));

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
    pendingCount: incoming.length,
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
