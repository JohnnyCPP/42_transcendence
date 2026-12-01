'use client';

import { useState, useEffect } from 'react';
import BoardHeader from '@/components/board/boardHeader';
import KanbanBoard from '@/components/board/kanbanBoard/KanbanBoard';
import BoardPresence, { type BoardPresenceState } from '@/components/board/boardPresence/BoardPresence';
import { getBoard, getBoardColumns } from '@/components/board/boardApi';
import { EmptyState } from '@/components/ui';
import { BoardColumn, BoardFilters, TaskPriority } from '@/types/board';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { RequireActiveOrg } from '@/components/org';
import { apiFetch } from '@/lib/apiClient';
import { useRoles, type BoardAccess } from '@/lib/useRoles';

const initialBoardFilters: BoardFilters = {
  priorities: [],
};

/**
 * Vista de un tablero Kanban por `boardId`.
 *
 * - Exige org/workspace activo (`RequireActiveOrg`).
 * - Carga en paralelo `getBoard` (título) + `getBoardColumns` (lists/cards).
 * - Loading/error con `EmptyState` (mismo patrón que dashboard y `/boards`).
 */
export default function BoardPageClient({ boardId }: { boardId: string }) {
  const [access, setAccess] = useState<BoardAccess | null>(null);
  const { canWriteBoard } = useRoles(access);
  const [searchQuery, setSearchQuery] = useState('');
  const [boardFilters, setBoardFilters] = useState<BoardFilters>(initialBoardFilters);

  const [boardColumns, setBoardColumns] = useState<BoardColumn[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [boardTitle, setBoardTitle] = useState<string | null>(null);
  // La conexión vive en KanbanBoard; aquí solo se guarda para la cabecera.
  const [presence, setPresence] = useState<BoardPresenceState | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadBoard() {
      setIsLoading(true);
      setError(null);
      setAccess(null);
      setPresence(null);

      try {
        const [board, columns, permissions] = await Promise.all([
          getBoard(boardId),
          getBoardColumns(boardId),
          apiFetch<{ access: BoardAccess }>(`/boards/${boardId}/access`),
        ]);
        if (!cancelled) {
          setBoardTitle(board.name);
          setBoardColumns(columns);
          setAccess(permissions.access);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Error al cargar el tablero'
          );
          setBoardTitle(null);
          setBoardColumns([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadBoard();

    return () => {
      cancelled = true;
    };
  }, [boardId]);

  const handleTogglePriority = (priority: TaskPriority) => {
    setBoardFilters((prev) => ({
      ...prev,
      priorities: prev.priorities.includes(priority)
        ? prev.priorities.filter((item) => item !== priority)
        : [...prev.priorities, priority],
    }));
  };

  const handleClearFilters = () => {
    setBoardFilters(initialBoardFilters);
  };

  return (
    <ProtectedRoute>
      <RequireActiveOrg>
        <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
          <div data-board-id={boardId} className="contents">
            <BoardHeader
              boardId={boardId}
              boardTitle={boardTitle}
              onBoardTitleChange={setBoardTitle}
              filters={boardFilters}
              onTogglePriority={handleTogglePriority}
              onClearFilters={handleClearFilters}
              presence={presence && <BoardPresence {...presence} />}
            />

            {isLoading ? (
              <EmptyState
                icon="progress_activity"
                pulse
                description="Cargando tablero…"
              />
            ) : error ? (
              <EmptyState
                icon="error"
                title="No se pudo cargar el tablero"
                description={error}
              />
            ) : (
              <KanbanBoard
                canWrite={canWriteBoard}
                boardId={boardId}
                initialColumns={boardColumns}
                searchQuery={searchQuery}
                filters={boardFilters}
                onPresenceChange={setPresence}
              />
            )}
          </div>
        </AppShell>
      </RequireActiveOrg>
    </ProtectedRoute>
  );
}
