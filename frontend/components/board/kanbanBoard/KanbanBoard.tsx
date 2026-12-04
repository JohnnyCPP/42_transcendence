'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { BoardColumn, BoardFilters } from '@/types/board';
import { EmptyState, Icon, TextInputDialog } from '@/components/ui';
import KanbanColumn from '../kanbanColumn';
import TaskModal from '../taskModal/TaskModal';
import { useKanbanState } from './useKanbanState';
import { useKanbanHandlers } from './useKanbanHandlers';
import { useBoardSocket, type CardEditor } from '@/lib/useBoardSocket';
import { useBoardSync } from '../useBoardSync';
import type { BoardPresenceState } from '../boardPresence/BoardPresence';

// Props del tablero Kanban.
interface KanbanBoardProps {
  canWrite?: boolean;
  /** Id del board en el API; se reenvía a los handlers de create list. */
  boardId: string;
  initialColumns: BoardColumn[];
  searchQuery: string;
  filters: BoardFilters;
  /** Quién está viendo el tablero; la página lo pinta en la cabecera. */
  onPresenceChange?: (presence: BoardPresenceState) => void;
}

/**
 * Orquestador del tablero Kanban.
 *
 * Une el estado del tablero, los handlers de interacción y las vistas de cada
 * columna. También abre el modal de tarea cuando hay una tarjeta seleccionada.
 *
 * `boardId` llega desde `BoardPageClient` para persistir listas nuevas.
 */
export default function KanbanBoard({
  canWrite = true,
  boardId,
  initialColumns,
  searchQuery,
  filters,
  onPresenceChange,
}: KanbanBoardProps) {
  const [isAddColumnDialogOpen, setIsAddColumnDialogOpen] = useState(false);
  const [newColumnTitle, setNewColumnTitle] = useState('');
  const [newColumnError, setNewColumnError] = useState<string | null>(null);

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

  return (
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
            editorsByCard={editorsByCard}
            onAddTask={handleAddTask}
            onTaskClick={handleTaskClick}
            onDuplicateTask={handleDuplicateTask}
            onDeleteTask={handleDeleteTask}
            onRenameColumn={handleRenameColumn}
            onDeleteColumn={handleDeleteColumn}
            onMoveColumn={(columnId, direction) => {
              void handleMoveColumn(columnId, direction);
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

      {/* Modal de detalle y edición de tarea. */}
      {selectedTask && (
        <TaskModal
          task={selectedTask}
          currentColumnId={selectedColumnId}
          columns={columns}
          canWrite={canWrite}
          otherEditors={editorsByCard[selectedTask.id]}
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
