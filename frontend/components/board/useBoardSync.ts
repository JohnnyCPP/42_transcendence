'use client';

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import type { BoardColumn } from '@/types/board';
import type { BoardEvent } from '@/lib/useBoardSocket';
import { applyBoardEvent, mergeRefetchedColumns } from './applyBoardEvent';
import { getBoardColumns } from './boardApi';

/**
 * Mantiene las columnas del tablero al día con los cambios en tiempo real
 * (Story 9.2).
 *
 * - `applyEvent`: aplica un cambio sobre el estado actual. Lo usan los eventos
 *   WebSocket de otros usuarios y las respuestas REST de los propios.
 * - `resync`: recarga el tablero por REST tras reconectar. Lo que se aplique
 *   mientras la recarga está en curso se guarda y se vuelve a aplicar encima
 *   de lo recargado: si no, la foto del servidor (que puede ser anterior a
 *   ese cambio) lo borraría.
 * - `cancelResync`: descarta la recarga en curso (se vuelve a cortar la
 *   conexión o se sale del tablero).
 */
export function useBoardSync(boardId: string, setColumns: Dispatch<SetStateAction<BoardColumn[]>>) {
  // null = no hay recarga en curso; si no, lo aplicado desde que empezó.
  const appliedDuringResync = useRef<BoardEvent[] | null>(null);
  // Cada recarga tiene un número; solo vale el resultado de la última.
  const resyncGeneration = useRef(0);

  const applyEvent = useCallback(
    (event: BoardEvent) => {
      appliedDuringResync.current?.push(event);
      setColumns((current) => applyBoardEvent(current, event));
    },
    [setColumns]
  );

  const cancelResync = useCallback(() => {
    resyncGeneration.current += 1;
    appliedDuringResync.current = null;
  }, []);

  const resync = useCallback(() => {
    const generation = ++resyncGeneration.current;

    appliedDuringResync.current = [];
    getBoardColumns(boardId)
      .then((fresh) => {
        if (generation !== resyncGeneration.current) return;
        const replay = appliedDuringResync.current ?? [];

        appliedDuringResync.current = null;
        // Los eventos son idempotentes: repetir uno que ya está en la foto no cambia nada.
        setColumns((current) => replay.reduce(applyBoardEvent, mergeRefetchedColumns(current, fresh)));
      })
      .catch((error) => {
        if (generation === resyncGeneration.current) appliedDuringResync.current = null;
        console.warn('[ws] board refetch failed', error);
      });
  }, [boardId, setColumns]);

  // Al cambiar de tablero o salir de él, una recarga pendiente ya no sirve.
  useEffect(() => cancelResync, [boardId, cancelResync]);

  return { applyEvent, resync, cancelResync };
}
