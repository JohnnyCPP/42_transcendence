'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth';
import { ApiError } from '@/lib/apiClient';
import type { FriendshipStatus, PublicUser } from './people.types';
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
 * Carga perfil público + estado de amistad y acciones.
 *
 * `outgoing` se recuerda en cliente tras enviar (sin listado saliente en el BE).
 */
export function usePublicProfile(userId: string) {
  const { user } = useAuth();
  const sessionUserId = user?.id ?? '';
  const outgoingRef = useRef(false);

  const [profile, setProfile] = useState<PublicUser | null>(null);
  const [status, setStatus] = useState<FriendshipStatus>('none');
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    setError(null);
    try {
      if (sessionUserId && userId === sessionUserId && user) {
        outgoingRef.current = false;
        setProfile({
          id: user.id,
          username: user.username,
          displayName: user.name,
          email: user.email,
          avatarUrl: user.avatar ?? null,
          online: true,
        });
        setStatus('self');
      } else {
        const next = await getPublicUser(userId);
        setProfile(next);
        let nextStatus = await getFriendshipStatus(sessionUserId, userId);
        if (nextStatus === 'friends') {
          outgoingRef.current = false;
        } else if (nextStatus === 'none' && outgoingRef.current) {
          nextStatus = 'outgoing';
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
  }, [userId, sessionUserId, user]);

  useEffect(() => {
    outgoingRef.current = false;
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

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
    profile,
    status,
    isLoading,
    isBusy,
    error,
    isSelf: status === 'self',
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
    handleRemove: () =>
      run(async () => {
        await removeFriend(userId);
        outgoingRef.current = false;
      }),
    handleAccept: () =>
      run(async () => {
        const requestId = await findIncomingRequestId(sessionUserId, userId);
        if (!requestId) throw new Error('No hay solicitud entrante.');
        await acceptFriendRequest(requestId);
        outgoingRef.current = false;
      }),
    handleReject: () =>
      run(async () => {
        const requestId = await findIncomingRequestId(sessionUserId, userId);
        if (!requestId) throw new Error('No hay solicitud entrante.');
        await rejectFriendRequest(requestId);
      }),
  };
}
