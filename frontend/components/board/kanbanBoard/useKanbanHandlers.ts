'use client';

import React, { useCallback } from 'react';
import { BoardColumn, TaskItem, TaskPriority } from '@/types/board';
import {
  replaceOrMoveTask,
  deleteTaskFromColumns,
  renameColumn,
  deleteColumn,
} from './kanbanBoard.utils';
import { createCard, createList, updateList, updateCard, moveCard, deleteCard, deleteList } from '../boardApi';
import { mapApiCardToTask } from '../mapBoardApi';


interface UseKanbanHandlersProps {
  /** Id del board (necesario para `POST /boards/:boardId/lists`). */
  boardId: string;
  columns: BoardColumn[];
  selectedColumnId: string;
  /** Acepta updater para no pisar cambios llegados por WebSocket con estado viejo. */
  onColumnsChange: React.Dispatch<React.SetStateAction<BoardColumn[]>>;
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
 */
export function useKanbanHandlers({
  boardId,
  columns,
  selectedColumnId,
  onColumnsChange,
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
      const newTask = mapApiCardToTask(card);

      onColumnsChange((current) => {
        if (current.some((column) => column.tasks.some((task) => task.id === newTask.id))) {
          return current;
        }
        return current.map((column) =>
          column.id === columnId
            ? { ...column, tasks: [...column.tasks, newTask] }
            : column
        );
      });
    },
    [onColumnsChange]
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
      const newTask = mapApiCardToTask(card);

      onColumnsChange((current) => {
        if (current.some((column) => column.tasks.some((task) => task.id === newTask.id))) {
          return current;
        }
        return current.map((column) =>
          column.id === columnId
            ? { ...column, tasks: [...column.tasks, newTask] }
            : column
        );
      });
    },
    [columns, onColumnsChange]
  );

  /**
   * Persiste la edición de una card y, si cambia de columna, la mueve.
   *
   * Si hay cambio de lista: primero `moveCard` y luego `updateCard`.
   * Así el `card:updated` del WS ya lleva el listId nuevo y no pisa el move
   * (sin tocar `applyBoardEvent`, que es de la épica WS).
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
      const newTask = mapApiCardToTask(card);

      // Updater: el WS puede haber aplicado card:moved mientras esperábamos el REST.
      onColumnsChange((current) =>
        replaceOrMoveTask(current, selectedColumnId, newColumnId, newTask)
      );
    },
    [selectedColumnId, onColumnsChange]
  );

  /**
   * Archiva la card en el API y la quita del Kanban.
   *
   * `DELETE /cards/:cardId` (`deleteCard`) → soft-delete en el backend;
   * luego `deleteTaskFromColumns` actualiza el estado local.
   */
  const handleDeleteTask = useCallback(
    async (taskId: string, columnId: string): Promise<void> => {
      await deleteCard(taskId);
      onColumnsChange((current) => deleteTaskFromColumns(current, columnId, taskId));
    },
    [onColumnsChange]
  );

  /**
   * Crea una lista en el API y la añade como columna vacía.
   *
   * Usa `list.id` / `list.name` del servidor (no ids locales).
   */
  const handleAddColumn = useCallback(
    async (title: string): Promise<void> => {
      const list = await createList(boardId, title.trim());
	  const newColumn = { id: list.id, title: list.name, tasks: [] };
      onColumnsChange((current) => {
        if (current.some((column) => column.id === newColumn.id)) {
          return current;
        }
        return [...current, newColumn];
      });
    },




    [onColumnsChange, boardId]
  );

  /**
   * Renombra la list en el API y actualiza el título de la columna.
   *
   * `PATCH /lists/:listId` → usa `list.name` del servidor en el estado.
   */
  const handleRenameColumn = useCallback(
    async (columnId: string, title: string): Promise<void> => {
      const list = await updateList(columnId, title.trim());
      onColumnsChange((current) => renameColumn(current, columnId, list.name));
    },
    [onColumnsChange]
  );

  /**
   * Archiva la list en el API y la quita del Kanban.
   *
   * `DELETE /lists/:listId` (`deleteList`) → soft-delete en el backend;
   * luego `deleteColumn` actualiza el estado local.
   */
  const handleDeleteColumn = useCallback(
    async (columnId: string): Promise<void> => {
      await deleteList(columnId);
      onColumnsChange((current) => deleteColumn(current, columnId));
    },
    [onColumnsChange]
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
