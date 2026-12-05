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
  listOutgoingRequests,
  rejectFriendRequest,
  removeFriend,
  searchUsers,
  sendFriendRequest,
} from './peopleApi';
import { resolveFriendshipStatus } from './people.utils';
import { useFriendPresence } from './FriendPresenceProvider';

/**
 * Estado de `/people`: búsqueda, amigos, solicitudes y acciones.
 *
 * Las salientes vienen de `GET /friends/requests/outgoing`.
 * `outgoingIdsRef` cubre el hueco optimista entre enviar y el próximo refresh.
 */
export function usePeopleDirectory(initialTab: PeopleTab = 'search') {
  const { user } = useAuth();
  const sessionUserId = user?.id ?? '';
  const { resync: resyncPresence } = useFriendPresence();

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

  /** Ids destino de solicitudes salientes (API + optimista post-send). */
  const outgoingIdsRef = useRef(new Set<string>());

  /** Marca un destino como saliente en UI hasta el próximo sync con el API. */
  const rememberOutgoing = useCallback(
    (target: PublicUser) => {
      outgoingIdsRef.current.add(target.id);
      setStatusByUserId((prev) => ({ ...prev, [target.id]: 'outgoing' }));
      setOutgoing((prev) => {
        if (prev.some((request) => request.toUserId === target.id)) return prev;
        const optimistic: FriendRequest = {
          id: `local-outgoing-${target.id}`,
          fromUserId: sessionUserId,
          toUserId: target.id,
          createdAt: new Date().toISOString(),
          fromUser: {
            id: sessionUserId,
            username: user?.username ?? '',
            displayName: user?.name ?? null,
            avatarUrl: user?.avatar ?? null,
          },
          toUser: target,
        };
        return [optimistic, ...prev];
      });
    },
    [sessionUserId, user]
  );

  /** Quita un destino de la caché/lista saliente local. */
  const forgetOutgoing = useCallback((userId: string) => {
    outgoingIdsRef.current.delete(userId);
    setOutgoing((prev) => prev.filter((request) => request.toUserId !== userId));
  }, []);

  /**
   * Recalcula `statusByUserId` para `users` con friends + incoming + outgoing.
   * Sincroniza la lista saliente con el API y limpia ids que ya son amigos.
   */
  const refreshStatuses = useCallback(
    async (users: PublicUser[]) => {
      if (!sessionUserId) return;

      const [friendsList, incomingList, outReqs] = await Promise.all([
        listFriends(),
        listIncomingRequests(sessionUserId),
        listOutgoingRequests(sessionUserId),
      ]);

      const friendIds = new Set(friendsList.map((friend) => friend.id));
      const incomingFromIds = new Map(
        incomingList.map((request) => [request.fromUserId, request.id] as const)
      );

      const apiOutgoingIds = new Set(outReqs.map((request) => request.toUserId));
      for (const friendId of friendIds) {
        apiOutgoingIds.delete(friendId);
        outgoingIdsRef.current.delete(friendId);
      }
      // Conserva ids optimistas aún no reflejados por el API.
      for (const id of outgoingIdsRef.current) {
        if (!friendIds.has(id)) apiOutgoingIds.add(id);
      }
      outgoingIdsRef.current = apiOutgoingIds;

      setOutgoing((prev) => {
        const byToUser = new Map(
          outReqs.map((request) => [request.toUserId, request] as const)
        );
        for (const request of prev) {
          const toId = request.toUserId;
          if (
            !byToUser.has(toId) &&
            apiOutgoingIds.has(toId) &&
            !friendIds.has(toId)
          ) {
            byToUser.set(toId, request);
          }
        }
        return [...byToUser.values()];
      });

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
    [sessionUserId]
  );

  /** Busca usuarios y refresca sus estados de amistad. */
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

  /** Carga la lista de amigos y limpia salientes obsoletas. */
  const loadFriends = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const users = await listFriends();
      setFriends(users);
      // Foto nueva de presencia: puede haber amigos nuevos o que ya no lo son.
      resyncPresence();
      for (const friend of users) {
        forgetOutgoing(friend.id);
      }
      setStatusByUserId((prev) => ({
        ...prev,
        ...Object.fromEntries(
          users.map((item) => [item.id, 'friends' as const])
        ),
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar los amigos'
      );
    } finally {
      setIsLoading(false);
    }
  }, [forgetOutgoing, resyncPresence]);

  /** Carga solicitudes entrantes y salientes desde el API. */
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
      outgoingIdsRef.current = new Set(outReqs.map((request) => request.toUserId));
      setStatusByUserId((prev) => ({
        ...prev,
        ...Object.fromEntries(
          outReqs.map((request) => [request.toUserId, 'outgoing' as const])
        ),
        ...Object.fromEntries(
          inReqs.map((request) => [request.fromUserId, 'incoming' as const])
        ),
      }));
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

  /** Ejecuta una mutación y recarga la pestaña activa. */
  const runUserAction = useCallback(
    async (userId: string, action: () => Promise<void>) => {
      setIsBusy(true);
      setBusyUserId(userId);
      setError(null);
      try {
        await action();
        resyncPresence();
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
    [tab, loadSearch, loadFriends, loadPending, resyncPresence]
  );

  /** Envía solicitud de amistad (trata `FRIEND_REQUEST_PENDING` como OK). */
  const handleAdd = (userId: string) =>
    runUserAction(userId, async () => {
      const target =
        results.find((item) => item.id === userId) ??
        outgoing.find((request) => request.toUserId === userId)?.toUser ??
        ({
          id: userId,
          username: '',
          displayName: null,
          avatarUrl: null,
        } satisfies PublicUser);

      try {
        await sendFriendRequest(sessionUserId, userId);
      } catch (err) {
        if (
          !(err instanceof ApiError && err.error === 'FRIEND_REQUEST_PENDING')
        ) {
          throw err;
        }
      }
      rememberOutgoing(target);
    });

  /** Elimina amistad. */
  const handleRemove = (userId: string) =>
    runUserAction(userId, async () => {
      await removeFriend(userId);
      forgetOutgoing(userId);
    });

  /** Acepta solicitud entrante resolviendo el id por `userId`. */
  const handleAccept = (userId: string) =>
    runUserAction(userId, async () => {
      const requestId = await findIncomingRequestId(sessionUserId, userId);
      if (!requestId) throw new Error('No hay solicitud entrante.');
      await acceptFriendRequest(requestId);
      forgetOutgoing(userId);
    });

  /** Rechaza solicitud entrante resolviendo el id por `userId`. */
  const handleReject = (userId: string) =>
    runUserAction(userId, async () => {
      const requestId = await findIncomingRequestId(sessionUserId, userId);
      if (!requestId) throw new Error('No hay solicitud entrante.');
      await rejectFriendRequest(requestId);
    });

  /** Acepta solicitud entrante con `requestId` conocido (pestaña Solicitudes). */
  const handleAcceptRequest = (requestId: string, userId: string) =>
    runUserAction(userId, async () => {
      await acceptFriendRequest(requestId);
      forgetOutgoing(userId);
    });

  /** Rechaza solicitud entrante con `requestId` conocido (pestaña Solicitudes). */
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
