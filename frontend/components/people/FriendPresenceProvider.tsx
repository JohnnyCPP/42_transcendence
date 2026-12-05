'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { useAuth } from '@/components/auth';
import { useUserSocketEvents, useUserSocketSend } from '@/lib/UserSocketProvider';

/**
 * Presencia de amigos en tiempo real ("En línea" / "Desconectado").
 *
 * - En cada conexión del socket del usuario manda `subscribe:friends`; el
 *   backend contesta con `friends:presence:state` (foto de todos los amigos) y
 *   después avisa de cada cambio con `friend:presence`.
 * - La foto reemplaza el mapa entero: así no quedan datos de ex-amigos.
 * - `resync()` vuelve a pedir la foto (por ejemplo, tras aceptar o quitar un
 *   amigo, o al recargar la lista de amigos).
 * - Uno mismo siempre está en línea: si estás viendo la página, tu socket
 *   está abierto.
 */
type FriendPresenceContextValue = {
  /**
   * Estado a pintar para `userId`. `restOnline` es el que vino por REST:
   * si es `undefined` (el API no deja ver su presencia) se devuelve
   * `undefined` y no se pinta nada.
   */
  resolveOnline: (userId: string, restOnline: boolean | undefined) => boolean | undefined;
  resync: () => void;
};

const FriendPresenceContext = createContext<FriendPresenceContextValue | null>(null);

type PresenceStateMessage = { users?: Array<{ id: string; status: string }> };
type PresenceChangeMessage = { userId?: string; status?: string };

export function FriendPresenceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const sessionUserId = user?.id ?? null;
  const send = useUserSocketSend();
  const [onlineById, setOnlineById] = useState<Record<string, boolean>>({});

  useUserSocketEvents((message) => {
    if (message.type === 'ready') {
      send({ type: 'subscribe:friends' });
      return;
    }
    if (message.type === 'friends:presence:state') {
      const users = (message as PresenceStateMessage).users ?? [];

      setOnlineById(Object.fromEntries(users.map(({ id, status }) => [id, status === 'online'])));
      return;
    }
    if (message.type === 'friend:presence') {
      const { userId, status } = message as PresenceChangeMessage;

      if (typeof userId === 'string')
        setOnlineById((prev) => ({ ...prev, [userId]: status === 'online' }));
    }
  });

  const resolveOnline = useCallback(
    (userId: string, restOnline: boolean | undefined) => {
      if (restOnline === undefined) return undefined;
      if (userId === sessionUserId) return true;
      return onlineById[userId] ?? restOnline;
    },
    [onlineById, sessionUserId]
  );

  const resync = useCallback(() => send({ type: 'subscribe:friends' }), [send]);

  const value = useMemo(() => ({ resolveOnline, resync }), [resolveOnline, resync]);

  return <FriendPresenceContext.Provider value={value}>{children}</FriendPresenceContext.Provider>;
}

export function useFriendPresence(): FriendPresenceContextValue {
  const context = useContext(FriendPresenceContext);

  if (!context) throw new Error('useFriendPresence debe usarse dentro de FriendPresenceProvider');
  return context;
}
