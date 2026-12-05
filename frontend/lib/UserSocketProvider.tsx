'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { useAuth } from '@/components/auth';
import { reconnectDelay } from '@/lib/useBoardSocket';

/**
 * Conexión WebSocket del usuario, una por pestaña y abierta en todas las
 * páginas mientras hay sesión (no solo dentro de un tablero).
 *
 * - Mientras está abierta, el backend cuenta al usuario como "En línea" para
 *   sus amigos.
 * - Por ella llegan los mensajes dirigidos al usuario: `notification:new`
 *   (por ejemplo, "te han añadido a un workspace") y la presencia de amigos.
 * - Cada interesado se apunta con `useUserSocketEvents`. El mensaje `ready`
 *   llega en cada conexión, también al reconectar: lo que pasó mientras
 *   estábamos desconectados hay que recargarlo por REST.
 * - Reconecta con el mismo backoff que `useBoardSocket` (1s, 2s, 4s... 30s).
 * - No reconecta si el servidor cierra con 4401 (sesión no válida).
 * - No registra `X-Socket-Id`: ese id es solo de la conexión del tablero.
 */
export type UserSocketMessage = {
  type: string;
  [key: string]: unknown;
};

type Listener = (message: UserSocketMessage) => void;

type UserSocketContextValue = {
  addListener: (listener: Listener) => () => void;
  /** Envía si la conexión está abierta; si no, no hace nada (al reconectar llega `ready`). */
  send: (message: object) => void;
};

const UserSocketContext = createContext<UserSocketContextValue | null>(null);

export function UserSocketProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const listenersRef = useRef(new Set<Listener>());
  const socketRef = useRef<WebSocket | null>(null);
  const enabled = isAuthenticated && !isLoading;

  useEffect(() => {
    if (!enabled) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let stopped = false;

    function connect() {
      const ws = new WebSocket(`wss://${window.location.host}/ws`);

      socketRef.current = ws;
      ws.onmessage = (event) => {
        let message: UserSocketMessage;

        try {
          message = JSON.parse(event.data) as UserSocketMessage;
        } catch {
          console.warn('[ws] invalid message', event.data);
          return;
        }
        if (message.type === 'ready') attempt = 0;
        for (const listener of listenersRef.current) listener(message);
      };
      ws.onclose = (event) => {
        if (socketRef.current === ws) socketRef.current = null;
        // Cerrado por la limpieza del efecto (logout o desmontaje): no se reintenta.
        if (stopped) return;
        // Sin sesión válida reintentar no sirve: no va a volver sola.
        if (event.code === 4401) return;
        timer = setTimeout(connect, reconnectDelay(attempt));
        attempt += 1;
      };
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socketRef.current?.close(1000, 'Leaving');
      socketRef.current = null;
    };
  }, [enabled]);

  const addListener = useCallback((listener: Listener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const send = useCallback((message: object) => {
    const socket = socketRef.current;

    if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }, []);

  const value = useMemo(() => ({ addListener, send }), [addListener, send]);

  return <UserSocketContext.Provider value={value}>{children}</UserSocketContext.Provider>;
}

function useUserSocketContext(): UserSocketContextValue {
  const context = useContext(UserSocketContext);

  if (!context) throw new Error('useUserSocket debe usarse dentro de UserSocketProvider');
  return context;
}

/** Recibe cada mensaje del socket del usuario (incluido `ready`, en cada conexión). */
export function useUserSocketEvents(onMessage: Listener) {
  const { addListener } = useUserSocketContext();
  // Siempre el último handler, sin volver a apuntarse en cada render.
  const handlerRef = useRef(onMessage);

  useEffect(() => {
    handlerRef.current = onMessage;
  });

  useEffect(() => addListener((message) => handlerRef.current(message)), [addListener]);
}

/** Envía un mensaje por el socket del usuario. */
export function useUserSocketSend() {
  return useUserSocketContext().send;
}
