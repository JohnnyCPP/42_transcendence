'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PublicUser } from './people.types';
import { listUserFriends } from './peopleApi';
import { useFriendPresence } from './FriendPresenceProvider';

/**
 * Carga la lista de amigos de un perfil (`GET /users/:id/friends`).
 *
 * La presencia viene del REST (puede venir oculta) y se mantiene al día por
 * WebSocket con `FriendPresenceProvider`.
 */
export function useProfileFriends(userId: string | undefined) {
  const [friends, setFriends] = useState<PublicUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { resync: resyncPresence } = useFriendPresence();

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
      resyncPresence();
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
  }, [userId, resyncPresence]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { friends, isLoading, error, refresh };
}
