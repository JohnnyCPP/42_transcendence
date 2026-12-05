'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PublicUser } from './people.types';
import { listUserFriends } from './peopleApi';
import { useFriendsRealtime } from '@/components/auth/FriendsRealtimeProvider';

/**
 * Carga la lista de amigos de un perfil (`GET /users/:id/friends`).
 *
 * La presencia visible se actualiza mediante la conexión compartida.
 */
export function useProfileFriends(userId: string | undefined) {
  const { presence, revision } = useFriendsRealtime();
  const [friends, setFriends] = useState<PublicUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setFriends([]);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const next = await listUserFriends(userId);
      setFriends(next);
    } catch (err) {
      setFriends([]);
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los amigos'
      );
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh, revision]);

  return { friends: friends.map((friend) => presence[friend.id] ? { ...friend, online: presence[friend.id] === 'online' } : friend), isLoading, error, refresh };
}
