'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BoardColumn, BoardFilters } from '@/types/board';
import { EmptyState, Icon, TextInputDialog } from '@/components/ui';
import KanbanColumn from '../kanbanColumn';
import TaskModal from '../taskModal/TaskModal';
import { useKanbanState } from './useKanbanState';
import { useKanbanHandlers } from './useKanbanHandlers';
import { useBoardSocket, type CardEditor } from '@/lib/useBoardSocket';
import { useBoardSync } from '../useBoardSync';
import type { BoardPresenceState } from '../boardPresence/BoardPresence';
import type {
  AssigneeOption,
  BoardLabelOption,
} from '../boardCollab.types';
import {
  createBoardLabel,
  deleteBoardLabel,
  updateBoardLabel,
} from '../boardApi';

// Props del tablero Kanban.
interface KanbanBoardProps {
  canWrite?: boolean;
  /** Id del board en el API; se reenvía a los handlers de create list. */
  boardId: string;
  initialColumns: BoardColumn[];
  searchQuery: string;
  filters: BoardFilters;
  /** Candidatos a asignar (members de la org). */
  assigneeOptions?: AssigneeOption[];
  /** Labels del board (CARD-4). */
  boardLabels?: BoardLabelOption[];
  /** Actualiza el catálogo de labels en la página tras create/update/delete. */
  onBoardLabelsChange?: (labels: BoardLabelOption[]) => void;
  /** Quién está viendo el tablero; la página lo pinta en la cabecera. */
  onPresenceChange?: (presence: BoardPresenceState) => void;
  /** Otro usuario ha borrado el tablero mientras estaba abierto. */
  onBoardDeleted?: () => void;
}

/**
 * Orquestador del tablero Kanban.
 *
 * Une el estado del tablero, los handlers de interacción y las vistas de cada
 * columna. También abre el modal de tarea cuando hay una tarjeta seleccionada.
 *
 * `boardId` llega desde `BoardPageClient` para persistir listas nuevas.
 * CARD-4: `assigneeOptions` / `boardLabels` alimentan el modal y las cards;
 * `onBoardLabelsChange` mantiene el catálogo tras create/update/delete de labels.
 */
export default function KanbanBoard({
  canWrite = true,
  boardId,
  initialColumns,
  searchQuery,
  filters,
  assigneeOptions = [],
  boardLabels = [],
  onBoardLabelsChange,
  onPresenceChange,
  onBoardDeleted,
}: KanbanBoardProps) {
  const [isAddColumnDialogOpen, setIsAddColumnDialogOpen] = useState(false);
  const [newColumnTitle, setNewColumnTitle] = useState('');
  const [newColumnError, setNewColumnError] = useState<string | null>(null);
  const [isReorderingLists, setIsReorderingLists] = useState(false);
  const [reorderError, setReorderError] = useState<string | null>(null);

  // Estado central: columnas, tarea seleccionada y filtrado por texto.
  const {
    columns,
    setColumns,
    selectedTask,
    setSelectedTask,
    selectedColumnId,
    setSelectedColumnId,
    filteredColumns,
  } = useKanbanState(initialColumns, searchQuery, filters);

  // Tiempo real: lista de quién está viendo el tablero y cambios de los demás.
  // Tras reconectar se recarga el tablero por REST: los eventos perdidos
  // mientras no había conexión no se reenvían.
  const { applyEvent, resync, cancelResync } = useBoardSync(boardId, setColumns);
  const { status: socketStatus, presentUsers, editors, setEditingCard } = useBoardSocket(boardId, {
    onEvent: applyEvent,
    onReconnect: resync,
    onBoardDeleted,
  });

  // Si la conexión se vuelve a cortar con una recarga en curso, se descarta:
  // al reconectar habrá otra.
  useEffect(() => {
    if (socketStatus !== 'open') cancelResync();
  }, [socketStatus, cancelResync]);

  useEffect(() => {
    onPresenceChange?.({ users: presentUsers, status: socketStatus });
  }, [onPresenceChange, presentUsers, socketStatus]);

  // Story 9.4: mientras el modal de una tarjeta está abierto, los demás lo ven.
  const editingCardId = canWrite ? selectedTask?.id ?? null : null;

  useEffect(() => {
    setEditingCard(editingCardId);
  }, [editingCardId, setEditingCard]);

  const editorsByCard = useMemo(() => {
    const byCard: Record<string, CardEditor[]> = {};

    for (const editor of editors) (byCard[editor.cardId] ??= []).push(editor);
    return byCard;
  }, [editors]);

  /** Lookup userId → AssigneeOption para resolver avatares en cada TaskCard. */
  const assigneesById = useMemo(() => {
    const byId = new Map<string, AssigneeOption>();
    for (const option of assigneeOptions) byId.set(option.userId, option);
    return byId;
  }, [assigneeOptions]);

  /** Lookup labelId → BoardLabelOption para resolver chips/barras en cada TaskCard. */
  const labelsById = useMemo(() => {
    const byId = new Map<string, BoardLabelOption>();
    for (const label of boardLabels) byId.set(label.id, label);
    return byId;
  }, [boardLabels]);

  /**
   * Crea una label en el board (`POST /boards/:boardId/labels`) y actualiza
   * el catálogo en la página vía `onBoardLabelsChange`.
   */
  const handleCreateLabel = useCallback(
    async (input: { name: string; color: string }) => {
      const created = await createBoardLabel(boardId, input.name, input.color);
      const option: BoardLabelOption = {
        id: created.id,
        name: created.name,
        color: created.color,
      };
      onBoardLabelsChange?.([...boardLabels, option]);
      return option;
    },
    [boardId, boardLabels, onBoardLabelsChange]
  );

  /**
   * Edita una label (`PATCH /labels/:labelId`) y refresca el catálogo local.
   */
  const handleUpdateLabel = useCallback(
    async (labelId: string, input: { name?: string; color?: string }) => {
      const updated = await updateBoardLabel(labelId, input);
      const option: BoardLabelOption = {
        id: updated.id,
        name: updated.name,
        color: updated.color,
      };
      onBoardLabelsChange?.(
        boardLabels.map((label) => (label.id === labelId ? option : label))
      );
      return option;
    },
    [boardLabels, onBoardLabelsChange]
  );

  /**
   * Borra una label del board (`DELETE /labels/:labelId`).
   * El servidor la quita de todas las cards; aquí se limpia el catálogo y
   * los `labelIds` de las columnas (sin eventos WS). El draft del modal se
   * limpia en `TaskLabelsField` vía `onChange` para no resetear el formulario.
   */
  const handleDeleteLabel = useCallback(
    async (labelId: string) => {
      await deleteBoardLabel(labelId);
      onBoardLabelsChange?.(boardLabels.filter((label) => label.id !== labelId));
      setColumns((current) =>
        current.map((column) => ({
          ...column,
          tasks: column.tasks.map((task) => ({
            ...task,
            labelIds: task.labelIds?.filter((id) => id !== labelId),
          })),
        }))
      );
    },
    [boardLabels, onBoardLabelsChange, setColumns]
  );

  // Acciones de interacción del tablero (create list/card ya van al API).
  const {
    handleAddTask,
    handleTaskClick,
    handleDuplicateTask,
    handleSaveTask,
    handleDeleteTask,
    handleAddColumn,
    handleRenameColumn,
    handleDeleteColumn,
    handleMoveColumn,
  } = useKanbanHandlers({
    boardId,
    columns,
    selectedColumnId,
    applyEvent,
    setColumns,
    resync,
    onSelectedTaskChange: setSelectedTask,
    onSelectedColumnIdChange: setSelectedColumnId,
  });

  const hasVisibleTasks = filteredColumns.some((column) => column.tasks.length > 0);
  const hasSearchQuery = searchQuery.trim().length > 0;

  const handleOpenAddColumnDialog = () => {
    setNewColumnTitle('');
    setNewColumnError(null);
    setIsAddColumnDialogOpen(true);
  };

  const handleCloseAddColumnDialog = () => {
    setIsAddColumnDialogOpen(false);
    setNewColumnError(null);
  };

  const handleConfirmAddColumn = async () => {
    if (!newColumnTitle.trim()) {
      setNewColumnError('El nombre de la lista es obligatorio.');
      return;
    }

    try {
      await handleAddColumn(newColumnTitle);
      handleCloseAddColumnDialog();
    } catch (err) {
      setNewColumnError(
        err instanceof Error ? err.message : 'No se pudo crear la lista'
      );
    }
  };

  const handleMoveColumnSafe = async (
    columnId: string,
    direction: -1 | 1
  ) => {
    if (isReorderingLists) return;
    setIsReorderingLists(true);
    setReorderError(null);
    try {
      await handleMoveColumn(columnId, direction);
    } catch (err) {
      setReorderError(
        err instanceof Error
          ? err.message
          : 'No se pudo reordenar las columnas'
      );
    } finally {
      setIsReorderingLists(false);
    }
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {reorderError && (
        <div
          role="alert"
          className="mx-6 mt-3 shrink-0 rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-sm text-error"
        >
          {reorderError}
          <button
            type="button"
            className="ml-2 font-semibold underline"
            onClick={() => setReorderError(null)}
          >
            Cerrar
          </button>
        </div>
      )}

      <div className="kanban-board flex-1">
      {!hasVisibleTasks && hasSearchQuery && (
        <EmptyState
          icon="search_off"
          title="No se encontraron tareas"
          description="Prueba con otra búsqueda o crea una nueva tarea desde el tablero."
          className="w-80 min-w-80 shrink-0 rounded-xl p-6 text-on-surface-variant"
          titleClassName="mt-3 text-base font-semibold text-on-surface"
        />
      )}

      {/* Una columna por cada estado visible después del filtrado. */}
      {filteredColumns.map((column) => {
        const orderIndex = columns.findIndex((item) => item.id === column.id);
        return (
          <KanbanColumn
            canWrite={canWrite}
            key={column.id}
            column={column}
            canMoveLeft={orderIndex > 0}
            canMoveRight={orderIndex >= 0 && orderIndex < columns.length - 1}
            movesDisabled={isReorderingLists}
            editorsByCard={editorsByCard}
            assigneesById={assigneesById}
            labelsById={labelsById}
            onAddTask={handleAddTask}
            onTaskClick={handleTaskClick}
            onDuplicateTask={handleDuplicateTask}
            onDeleteTask={handleDeleteTask}
            onRenameColumn={handleRenameColumn}
            onDeleteColumn={handleDeleteColumn}
            onMoveColumn={(columnId, direction) => {
              void handleMoveColumnSafe(columnId, direction);
            }}
          />
        );
      })}

      {/* Acción para crear una nueva lista/columna. */}
      {canWrite && <button
        onClick={handleOpenAddColumnDialog}
        className="w-70 min-w-70 flex items-center gap-2 p-3 text-on-surface bg-surface-container hover:bg-surface-container-high rounded-lg hover:text-on-surface transition-colors h-fit text-[14px] font-medium cursor-pointer shrink-0"
      >
        <Icon name="add" size="lg" />
        Añadir otra columna
      </button>}
      </div>

      {/* Modal de detalle y edición de tarea. */}
      {selectedTask && (
        <TaskModal
          task={selectedTask}
          currentColumnId={selectedColumnId}
          columns={columns}
          canWrite={canWrite}
          otherEditors={editorsByCard[selectedTask.id]}
          assigneeOptions={assigneeOptions}
          boardLabels={boardLabels}
          onCreateLabel={handleCreateLabel}
          onUpdateLabel={handleUpdateLabel}
          onDeleteLabel={handleDeleteLabel}
          onClose={() => setSelectedTask(null)}
          onSave={handleSaveTask}
          onDelete={handleDeleteTask}
        />
      )}

      <TextInputDialog
        isOpen={isAddColumnDialogOpen}
        title="Crear nueva lista"
        description="Añade una nueva columna al tablero actual."
        label="Nombre de la lista"
        value={newColumnTitle}
        error={newColumnError}
        placeholder="Ej. Review"
        confirmLabel="Crear lista"
        onChange={(value) => {
          if (newColumnError && value.trim()) {
            setNewColumnError(null);
          }

          setNewColumnTitle(value);
        }}
        onConfirm={handleConfirmAddColumn}
        onClose={handleCloseAddColumnDialog}
      />
    </div>
  );
}
