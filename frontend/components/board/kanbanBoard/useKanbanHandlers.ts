'use client';

import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { BoardColumn, TaskItem, TaskPriority } from '@/types/board';
import type { BoardEvent } from '@/lib/useBoardSocket';
import {
  createCard,
  createList,
  updateList,
  updateCard,
  moveCard,
  deleteCard,
  deleteList,
  reorderLists,
  addCardLabel,
  removeCardLabel,
} from '../boardApi';
import type { ApiLabel, ApiList } from '../boardApi.types';
import { isConflictError } from '@/lib/apiClient';

/** Reordena columnas en memoria según `listIds` (sin eventos WS). */
function reorderColumnsByIds(
  columns: BoardColumn[],
  listIds: string[]
): BoardColumn[] {
  const byId = new Map(columns.map((column) => [column.id, column]));
  const ordered: BoardColumn[] = [];
  listIds.forEach((id, index) => {
    const column = byId.get(id);
    if (column) ordered.push({ ...column, position: index });
  });
  for (const column of columns) {
    if (!listIds.includes(column.id)) ordered.push(column);
  }
  return ordered;
}

/**
 * Aplica el orden y las `version` que devolvió `reorderLists`.
 * Sin esto, un rename posterior puede mandar una version vieja → 409.
 */
function applyServerListOrder(
  columns: BoardColumn[],
  lists: ApiList[]
): BoardColumn[] {
  const byId = new Map(columns.map((column) => [column.id, column]));
  const ordered: BoardColumn[] = [];

  lists.forEach((list, index) => {
    const column = byId.get(list.id);
    if (!column) return;
    ordered.push({
      ...column,
      title: list.name,
      position: list.position ?? index,
      version: list.version,
    });
  });

  for (const column of columns) {
    if (!lists.some((list) => list.id === column.id)) ordered.push(column);
  }
  return ordered;
}

interface UseKanbanHandlersProps {
  /** Id del board (necesario para `POST /boards/:boardId/lists`). */
  boardId: string;
  columns: BoardColumn[];
  selectedColumnId: string;
  /** Aplica un cambio confirmado por el API, igual que un evento WebSocket. */
  applyEvent: (event: BoardEvent) => void;
  /** Actualiza columnas en local (p. ej. reorder sin tocar el contrato WS). */
  setColumns: Dispatch<SetStateAction<BoardColumn[]>>;
  /** Recarga el tablero: tras un 409 lo que se ve está desactualizado. */
  resync: () => void;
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
  handleMoveColumn: (columnId: string, direction: -1 | 1) => Promise<void>;
}

/**
 * Handlers de interacción del Kanban.
 *
 * Persistidos contra el API:
 * - `handleAddColumn` → `createList`
 * - `handleAddTask` → `createCard` + `mapApiCardToTask`
 * - `handleDuplicateTask` → `createCard` (copia título/desc/dueDate; no hay endpoint duplicate)
 * - `handleRenameColumn` → `updateList`
 * - `handleSaveTask` → `updateCard` (+ `moveCard` si cambia de lista; assignees + labels REST)
 * - `handleDeleteTask` → `deleteCard` (archive en el BE)
 * - `handleDeleteColumn` → `deleteList` (archive en el BE)
 * - `handleMoveColumn` → `reorderLists` (todas las listIds del board)
 *
 * Tiempo real (Story 9.2): cada respuesta REST se convierte en el mismo
 * evento que reciben los demás por WebSocket y se aplica con `applyEvent`
 * (KanbanBoard), siempre sobre el estado actual. Si se usaran las `columns` de
 * antes del `await`, un cambio de otro usuario que llegara mientras tanto se
 * perdería.
 *
 * Concurrencia (Story 9.3): las ediciones mandan la `version` que se vio de la
 * tarjeta o la lista. Si otra persona la cambió antes, el API responde 409:
 * se recarga el tablero y el error sigue hacia arriba para que la UI avise.
 */
export function useKanbanHandlers({
  boardId,
  columns,
  selectedColumnId,
  applyEvent,
  setColumns,
  resync,
  onSelectedTaskChange,
  onSelectedColumnIdChange,
}: UseKanbanHandlersProps): UseKanbanHandlersReturn {
  /** Siempre la última foto de columnas (evita version stale tras reorder). */
  const columnsRef = useRef(columns);
  useEffect(() => {
    columnsRef.current = columns;
  }, [columns]);

  const reloadOnConflict = useCallback(
    (error: unknown): never => {
      if (isConflictError(error)) resync();
      throw error;
    },
    [resync]
  );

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
   * Assignees van en el PATCH; labels se sincronizan por REST (attach/detach)
   * y se reflejan en local con `setColumns` (sin eventos WS de labels).
   */
  const handleSaveTask = useCallback(
    async (
      updatedTask: TaskItem,
      newColumnId: string
    ): Promise<void> => {
      try {
        // `updatedTask.version` es la del momento en que se abrió el modal.
        let version = updatedTask.version;

        if (newColumnId !== selectedColumnId) {
          const movedCard = await moveCard(updatedTask.id, newColumnId, version);
          version = movedCard.version;
        }
        // Con la versión que dejó el move: si otro cambió la card entre medias, 409.
        const card = await updateCard(
          updatedTask.id,
          updatedTask.title,
          updatedTask.description,
          updatedTask.dueDate,
          updatedTask.priority,
          version,
          updatedTask.assigneeIds ?? []
        );

        const previous = columns
          .flatMap((column) => column.tasks)
          .find((task) => task.id === updatedTask.id);
        const before = new Set(previous?.labelIds ?? []);
        const after = updatedTask.labelIds ?? [];
        const afterSet = new Set(after);

        let labels: ApiLabel[] | undefined;
        for (const labelId of after.filter((id) => !before.has(id))) {
          labels = await addCardLabel(updatedTask.id, labelId);
        }
        for (const labelId of [...before].filter((id) => !afterSet.has(id))) {
          labels = await removeCardLabel(updatedTask.id, labelId);
        }

        if (newColumnId === selectedColumnId) {
          applyEvent({ type: 'card:updated', boardId, card });
        } else {
          applyEvent({
            type: 'card:moved',
            boardId,
            card,
            fromListId: selectedColumnId,
          });
        }

        // Labels no van por WS en este ticket: se pisan en el estado local.
        const nextLabelIds = labels?.map((label) => label.id) ?? updatedTask.labelIds;
        if (nextLabelIds) {
          setColumns((current) =>
            current.map((column) => ({
              ...column,
              tasks: column.tasks.map((task) =>
                task.id === updatedTask.id
                  ? { ...task, labelIds: nextLabelIds }
                  : task
              ),
            }))
          );
        }
      } catch (error) {
        reloadOnConflict(error);
      }
    },
    [boardId, columns, selectedColumnId, applyEvent, setColumns, reloadOnConflict]
  );

  /**
   * Archiva la card en el API y la quita del Kanban.
   *
   * `DELETE /cards/:cardId` (`deleteCard`) → soft-delete en el backend;
   * luego se quita del estado como un `card:deleted`.
   */
  const handleDeleteTask = useCallback(
    async (taskId: string, columnId: string): Promise<void> => {
      try {
        await deleteCard(taskId);
      } catch (error) {
        reloadOnConflict(error);
      }
      applyEvent({ type: 'card:deleted', boardId, cardId: taskId, listId: columnId });
    },
    [boardId, applyEvent, reloadOnConflict]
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
   * `PATCH /lists/:listId` → aplica `name`/`version` del servidor en local
   * (además de `applyEvent`) para que el título no quede pillado si el
   * evento se descarta por carrera de versiones tras un reorder.
   */
  const handleRenameColumn = useCallback(
    async (columnId: string, title: string): Promise<void> => {
      const nextTitle = title.trim();
      const version = columnsRef.current.find(
        (column) => column.id === columnId
      )?.version;
      try {
        const list = await updateList(columnId, nextTitle, version);
        setColumns((current) =>
          current.map((column) =>
            column.id === columnId
              ? { ...column, title: list.name, version: list.version }
              : column
          )
        );
        applyEvent({ type: 'list:updated', boardId, list });
      } catch (error) {
        reloadOnConflict(error);
      }
    },
    [boardId, applyEvent, setColumns, reloadOnConflict]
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

  /**
   * Mueve una columna una posición (izq/der) y persiste el orden completo.
   *
   * Solo REST + estado local (`setColumns`). No emite ni tipa eventos WS.
   * `POST /boards/:boardId/lists/reorder` exige **todas** las listIds activas.
   * Tras el POST se aplican las `version` del servidor para no romper renames.
   */
  const handleMoveColumn = useCallback(
    async (columnId: string, direction: -1 | 1): Promise<void> => {
      const index = columns.findIndex((column) => column.id === columnId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= columns.length) return;

      const listIds = columns.map((column) => column.id);
      const swap = listIds[index]!;
      listIds[index] = listIds[target]!;
      listIds[target] = swap;

      setColumns((current) => reorderColumnsByIds(current, listIds));
      try {
        const lists = await reorderLists(boardId, listIds);
        setColumns((current) => applyServerListOrder(current, lists));
      } catch (error) {
        resync();
        throw error;
      }
    },
    [boardId, columns, setColumns, resync]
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
    handleMoveColumn,
  };
}
