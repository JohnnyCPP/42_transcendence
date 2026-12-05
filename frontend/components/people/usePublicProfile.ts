'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth';
import { useFriendsRealtime } from '@/components/auth/FriendsRealtimeProvider';
import { ApiError } from '@/lib/apiClient';
import type { FriendshipStatus, PublicProfile } from './people.types';
import {
  acceptFriendRequest,
  findIncomingRequestId,
  getFriendshipStatus,
  getPublicUser,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest,
} from './peopleApi';

/**
 * Carga perfil público + estado de amistad y acciones de `/people/:userId`.
 *
 * El perfil siempre viene de `GET /users/:id/profile`.
 * El status usa friends + incoming + outgoing del API; `outgoingRef` solo
 * cubre el instante optimista tras enviar hasta el próximo `load`.
 */
export function usePublicProfile(userId: string) {
  const { user } = useAuth();
  const sessionUserId = user?.id ?? '';
  const { presence, revision } = useFriendsRealtime();
  /** Optimista: true tras `handleAdd` hasta que el API confirme friends/outgoing. */
  const outgoingRef = useRef(false);

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [status, setStatus] = useState<FriendshipStatus>('none');
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Carga perfil y resuelve friendship status. */
  const load = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    setError(null);
    try {
      const next = await getPublicUser(userId);
      setProfile(next);

      if (sessionUserId && userId === sessionUserId) {
        outgoingRef.current = false;
        setStatus('self');
      } else {
        let nextStatus = await getFriendshipStatus(sessionUserId, userId);
        if (nextStatus === 'friends') {
          outgoingRef.current = false;
        } else if (nextStatus === 'none' && outgoingRef.current) {
          nextStatus = 'outgoing';
        } else if (nextStatus === 'outgoing') {
          outgoingRef.current = true;
        }
        setStatus(nextStatus);
      }
    } catch (err) {
      setProfile(null);
      setError(
        err instanceof Error ? err.message : 'No se pudo cargar el perfil'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId, sessionUserId]);

  useEffect(() => {
    outgoingRef.current = false;
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load, revision]);

  /** Ejecuta una mutación y recarga el perfil. */
  const run = useCallback(
    async (action: () => Promise<void>) => {
      setIsBusy(true);
      setError(null);
      try {
        await action();
        await load();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Acción no disponible');
      } finally {
        setIsBusy(false);
      }
    },
    [load]
  );

  return {
    profile: profile && status === 'friends' && presence[userId] ? { ...profile, online: presence[userId] === 'online' } : profile,
    status,
    isLoading,
    isBusy,
    error,
    isSelf: status === 'self',
    /** Envía solicitud; `FRIEND_REQUEST_PENDING` se trata como saliente OK. */
    handleAdd: () =>
      run(async () => {
        try {
          await sendFriendRequest(sessionUserId, userId);
        } catch (err) {
          if (
            !(err instanceof ApiError && err.error === 'FRIEND_REQUEST_PENDING')
          ) {
            throw err;
          }
        }
        outgoingRef.current = true;
        setStatus('outgoing');
      }),
    /** Elimina amistad. */
    handleRemove: () =>
      run(async () => {
        await removeFriend(userId);
        outgoingRef.current = false;
      }),
    /** Acepta solicitud entrante de este usuario. */
    handleAccept: () =>
      run(async () => {
        const requestId = await findIncomingRequestId(sessionUserId, userId);
        if (!requestId) throw new Error('No hay solicitud entrante.');
        await acceptFriendRequest(requestId);
        outgoingRef.current = false;
      }),
    /** Rechaza solicitud entrante de este usuario. */
    handleReject: () =>
      run(async () => {
        const requestId = await findIncomingRequestId(sessionUserId, userId);
        if (!requestId) throw new Error('No hay solicitud entrante.');
        await rejectFriendRequest(requestId);
      }),
  };
}
