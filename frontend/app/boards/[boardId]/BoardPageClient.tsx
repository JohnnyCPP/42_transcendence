'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import BoardHeader from '@/components/board/boardHeader';
import KanbanBoard from '@/components/board/kanbanBoard/KanbanBoard';
import BoardPresence, { type BoardPresenceState } from '@/components/board/boardPresence/BoardPresence';
import {
  getBoard,
  getBoardColumns,
  listBoardLabels,
} from '@/components/board/boardApi';
import type {
  AssigneeOption,
  BoardLabelOption,
} from '@/components/board/boardCollab.types';
import { EmptyState, buttonClassName } from '@/components/ui';
import { BoardColumn, BoardFilters, TaskPriority } from '@/types/board';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { RequireActiveOrg } from '@/components/org';
import type { OrganizationMemberRow } from '@/components/org/useOrganizationMembers';
import { apiFetch } from '@/lib/apiClient';
import { useRoles, type BoardAccess } from '@/lib/useRoles';

const initialBoardFilters: BoardFilters = {
  priorities: [],
};

/**
 * Vista de un tablero Kanban por `boardId`.
 *
 * - Exige org/workspace activo (`RequireActiveOrg`).
 * - Fase 1: `getBoard` + `getBoardColumns` + access (en paralelo).
 * - Fase 2: members de la org + labels del board (CARD-4; necesita
 *   `organizationId` del board).
 * - Pasa `assigneeOptions` / `boardLabels` a `KanbanBoard`.
 * - Loading/error con `EmptyState` (mismo patrón que dashboard y `/boards`).
 */
export default function BoardPageClient({ boardId }: { boardId: string }) {
  const [access, setAccess] = useState<BoardAccess | null>(null);
  const { canWriteBoard } = useRoles(access);
  const [searchQuery, setSearchQuery] = useState('');
  const [boardFilters, setBoardFilters] = useState<BoardFilters>(initialBoardFilters);
  const [assigneeOptions, setAssigneeOptions] = useState<AssigneeOption[]>([]);
  const [boardLabels, setBoardLabels] = useState<BoardLabelOption[]>([]);
  const [boardColumns, setBoardColumns] = useState<BoardColumn[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Otro usuario lo ha borrado mientras estaba abierto (llega por WebSocket).
  const [isDeleted, setIsDeleted] = useState(false);

  const [boardTitle, setBoardTitle] = useState<string | null>(null);
  // La conexión vive en KanbanBoard; aquí solo se guarda para la cabecera.
  const [presence, setPresence] = useState<BoardPresenceState | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadBoard() {
      setIsLoading(true);
      setError(null);
      setIsDeleted(false);
      setAccess(null);
      setPresence(null);
      setAssigneeOptions([]);
      setBoardLabels([]);

      try {
        // Fase 1: board (trae organizationId), columnas y permisos.
        const [board, columns, permissions] = await Promise.all([
          getBoard(boardId),
          getBoardColumns(boardId),
          apiFetch<{ access: BoardAccess }>(`/boards/${boardId}/access`),
        ]);

        // Fase 2: members de la org + labels del board (CARD-4).
        const [membersResult, labels] = await Promise.all([
          apiFetch<{ members: OrganizationMemberRow[] }>(
            `/organizations/${board.organizationId}/members`
          ),
          listBoardLabels(boardId),
        ]);

        if (!cancelled) {
          setBoardTitle(board.name);
          setBoardColumns(columns);
          setAccess(permissions.access);
          setAssigneeOptions(
            membersResult.members.map((member) => ({
              userId: member.userId,
              username: member.user?.username ?? member.userId,
              displayName: member.user?.displayName ?? null,
              avatarUrl: null,
            }))
          );
          setBoardLabels(
            labels.map((label) => ({
              id: label.id,
              name: label.name,
              color: label.color,
            }))
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Error al cargar el tablero'
          );
          setBoardTitle(null);
          setBoardColumns([]);
          setAssigneeOptions([]);
          setBoardLabels([]);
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
            ) : isDeleted ? (
              <EmptyState
                icon="delete"
                title="Este tablero se ha borrado"
                description="Otro participante lo ha borrado mientras lo tenías abierto."
              >
                <Link href="/boards" className={buttonClassName({ variant: 'primary', size: 'sm' })}>
                  Volver a tableros
                </Link>
              </EmptyState>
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
                assigneeOptions={assigneeOptions}
                boardLabels={boardLabels}
                onBoardLabelsChange={setBoardLabels}
                onPresenceChange={setPresence}
                onBoardDeleted={() => {
                  setIsDeleted(true);
                  setPresence(null);
                }}
              />
            )}
          </div>
        </AppShell>
      </RequireActiveOrg>
    </ProtectedRoute>
  );
}
