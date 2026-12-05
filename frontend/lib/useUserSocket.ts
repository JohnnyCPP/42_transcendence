'use client';

import { useEffect, useRef } from 'react';
import { reconnectDelay } from '@/lib/useBoardSocket';

/**
 * Conexión WebSocket del usuario, abierta en todas las páginas mientras hay
 * sesión (no solo dentro de un tablero).
 *
 * - Por ella llegan los mensajes dirigidos al usuario, como
 *   `notification:new` (por ejemplo, "te han añadido a un workspace").
 * - `onReady` se llama en cada conexión, también al reconectar: lo que pasó
 *   mientras estábamos desconectados hay que recargarlo por REST.
 * - Reconecta con el mismo backoff que `useBoardSocket` (1s, 2s, 4s... 30s).
 * - No reconecta si el servidor cierra con 4401 (sesión no válida).
 * - No registra `X-Socket-Id`: ese id es solo de la conexión del tablero.
 */
export type UserSocketMessage = {
  type: string;
  [key: string]: unknown;
};

interface UserSocketHandlers {
  onMessage: (message: UserSocketMessage) => void;
  onReady: () => void;
}

export function useUserSocket(enabled: boolean, handlers: UserSocketHandlers) {
  // Siempre los últimos handlers, sin tener que reabrir el socket en cada render.
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    if (!enabled) return;

    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let stopped = false;

    function connect() {
      const ws = new WebSocket(`wss://${window.location.host}/ws`);

      socket = ws;
      ws.onmessage = (event) => {
        let message: UserSocketMessage;

        try {
          message = JSON.parse(event.data) as UserSocketMessage;
        } catch {
          console.warn('[ws] invalid message', event.data);
          return;
        }
        if (message.type === 'ready') {
          attempt = 0;
          handlersRef.current.onReady();
          return;
        }
        handlersRef.current.onMessage(message);
      };
      ws.onclose = (event) => {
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
      socket?.close(1000, 'Leaving');
    };
  }, [enabled]);
}
