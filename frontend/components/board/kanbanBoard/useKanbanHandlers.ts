'use client';

import { useCallback } from 'react';
import { BoardColumn, TaskItem, TaskPriority } from '@/types/board';
import type { BoardEvent } from '@/lib/useBoardSocket';
import { createCard, createList, updateList, updateCard, moveCard, deleteCard, deleteList } from '../boardApi';


interface UseKanbanHandlersProps {
  /** Id del board (necesario para `POST /boards/:boardId/lists`). */
  boardId: string;
  columns: BoardColumn[];
  selectedColumnId: string;
  /** Aplica un cambio confirmado por el API, igual que un evento WebSocket. */
  applyEvent: (event: BoardEvent) => void;
  onSelectedTaskChange: (task: TaskItem | null) => void;
  onSelectedColumnIdChange: (columnId: string) => void;
}

interface UseKanbanHandlersReturn {
  handleAddTask: (columnId: string, title: string, priority: TaskPriority) => Promise<void>;
  handleTaskClick: (task: TaskItem, columnId: string) => void;
  handleDuplicateTask: (taskId: string, columnId: string) => Promise<void>;
  handleSaveTask: (updatedTask: TaskItem, newColumnId: string) => Promise<void>;
  handleDeleteTask: (taskId: string, columnId: string) => Promise<void>;
  handleAddColumn: (title: string) => Promise<void>;
  handleRenameColumn: (columnId: string, title: string) => Promise<void>;
  handleDeleteColumn: (columnId: string) => Promise<void>;
}

/**
 * Handlers de interacción del Kanban.
 *
 * Persistidos contra el API:
 * - `handleAddColumn` → `createList`
 * - `handleAddTask` → `createCard` + `mapApiCardToTask`
 * - `handleDuplicateTask` → `createCard` (copia título/desc/dueDate; no hay endpoint duplicate)
 * - `handleRenameColumn` → `updateList`
 * - `handleSaveTask` → `updateCard` (+ `moveCard` si cambia de lista)
 * - `handleDeleteTask` → `deleteCard` (archive en el BE)
 * - `handleDeleteColumn` → `deleteList` (archive en el BE)
 *
 * Tiempo real (Story 9.2): cada respuesta REST se convierte en el mismo
 * evento que reciben los demás por WebSocket y se aplica con `applyEvent`
 * (KanbanBoard), siempre sobre el estado actual. Si se usaran las `columns` de
 * antes del `await`, un cambio de otro usuario que llegara mientras tanto se
 * perdería.
 */
export function useKanbanHandlers({
  boardId,
  columns,
  selectedColumnId,
  applyEvent,
  onSelectedTaskChange,
  onSelectedColumnIdChange,
}: UseKanbanHandlersProps): UseKanbanHandlersReturn {
  /**
   * Crea una card en el API y la añade a la columna.
   *
   * `columnId` es el id de la list; la prioridad se guarda en el backend.
   */
  const handleAddTask = useCallback(
    async (
      columnId: string,
      title: string,
      priority: TaskPriority
    ): Promise<void> => {
      const card = await createCard(columnId, title.trim(), null, null, priority);

      applyEvent({ type: 'card:created', boardId, card });
    },
    [boardId, applyEvent]
  );

  /**
   * Abre el modal de edición de una tarea.
   */
  const handleTaskClick = useCallback(
    (task: TaskItem, columnId: string) => {
      onSelectedTaskChange(task);
      onSelectedColumnIdChange(columnId);
    },
    [onSelectedTaskChange, onSelectedColumnIdChange]
  );

  /**
   * Duplica creando otra card en el API (no hay endpoint de duplicate).
   *
   * Copia título (+ " (Copy)"), description y dueDate; el id lo da el servidor.
   */
  const handleDuplicateTask = useCallback(
    async (taskId: string, columnId: string): Promise<void> => {
      const source = columns
        .find((c) => c.id === columnId)
        ?.tasks.find((t) => t.id === taskId);
      if (!source) return;

      const card = await createCard(
        columnId,
        `${source.title} (Copy)`,
        source.description ?? null,
        source.dueDate ?? null,
        source.priority
      );

      applyEvent({ type: 'card:created', boardId, card });
    },
    [boardId, columns, applyEvent]
  );

  /**
   * Persiste la edición de una card y, si cambia de columna, la mueve.
   *
   * Si hay cambio de lista: primero `moveCard` y luego `updateCard`.
   * Así el `card:updated` del WS ya lleva el listId nuevo y no pisa el move.
   * Luego se aplica un único evento local con el estado final.
   */
  const handleSaveTask = useCallback(
    async (
      updatedTask: TaskItem,
      newColumnId: string
    ): Promise<void> => {
      let cardId = updatedTask.id;

      if (newColumnId !== selectedColumnId) {
        const movedCard = await moveCard(cardId, newColumnId);
        cardId = movedCard.id;
      }

      const card = await updateCard(
        cardId,
        updatedTask.title,
        updatedTask.description,
        updatedTask.dueDate,
        updatedTask.priority
      );

      if (newColumnId === selectedColumnId) {
        applyEvent({ type: 'card:updated', boardId, card });
        return;
      }

      applyEvent({ type: 'card:moved', boardId, card, fromListId: selectedColumnId });
    },
    [boardId, selectedColumnId, applyEvent]
  );

  /**
   * Archiva la card en el API y la quita del Kanban.
   *
   * `DELETE /cards/:cardId` (`deleteCard`) → soft-delete en el backend;
   * luego se quita del estado como un `card:deleted`.
   */
  const handleDeleteTask = useCallback(
    async (taskId: string, columnId: string): Promise<void> => {
      await deleteCard(taskId);
      applyEvent({ type: 'card:deleted', boardId, cardId: taskId, listId: columnId });
    },
    [boardId, applyEvent]
  );

  /**
   * Crea una lista en el API y la añade como columna vacía.
   *
   * Usa `list.id` / `list.name` del servidor (no ids locales).
   */
  const handleAddColumn = useCallback(
    async (title: string): Promise<void> => {
      const list = await createList(boardId, title.trim());
      applyEvent({ type: 'list:created', boardId, list });
    },
    [applyEvent, boardId]
  );

  /**
   * Renombra la list en el API y actualiza el título de la columna.
   *
   * `PATCH /lists/:listId` → usa `list.name` del servidor en el estado.
   */
  const handleRenameColumn = useCallback(
    async (columnId: string, title: string): Promise<void> => {
      const list = await updateList(columnId, title.trim());
      applyEvent({ type: 'list:updated', boardId, list });
    },
    [boardId, applyEvent]
  );

  /**
   * Archiva la list en el API y la quita del Kanban.
   *
   * `DELETE /lists/:listId` (`deleteList`) → soft-delete en el backend;
   * luego se quita del estado como un `list:deleted`.
   */
  const handleDeleteColumn = useCallback(
    async (columnId: string): Promise<void> => {
      await deleteList(columnId);
      applyEvent({ type: 'list:deleted', boardId, listId: columnId });
    },
    [boardId, applyEvent]
  );

  return {
    handleAddTask,
    handleTaskClick,
    handleDuplicateTask,
    handleSaveTask,
    handleDeleteTask,
    handleAddColumn,
    handleRenameColumn,
    handleDeleteColumn,
  };
}
