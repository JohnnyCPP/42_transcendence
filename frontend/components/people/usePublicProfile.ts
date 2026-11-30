'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth';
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
 */
export function usePublicProfile(userId: string) {
  const { user } = useAuth();
  const sessionUserId = user?.id ?? '';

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
        setStatus(await getFriendshipStatus(sessionUserId, userId));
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
        await sendFriendRequest(sessionUserId, userId);
      }),
    handleRemove: () => run(() => removeFriend(userId)),
    handleAccept: () =>
      run(async () => {
        const requestId = findIncomingRequestId(userId);
        if (!requestId) throw new Error('No hay solicitud entrante.');
        await acceptFriendRequest(requestId);
      }),
    handleReject: () =>
      run(async () => {
        const requestId = findIncomingRequestId(userId);
        if (!requestId) throw new Error('No hay solicitud entrante.');
        await rejectFriendRequest(requestId);
      }),
  };
}
