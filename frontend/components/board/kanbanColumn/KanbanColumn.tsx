'use client';

import React, { useState } from 'react';
import { BoardColumn, TaskItem, TaskPriority } from '@/types/board';
import { ConfirmDialog, TextInputDialog } from '@/components/ui';
import TaskCard from '@/components/board/taskCard';
import type { CardEditor } from '@/lib/useBoardSocket';
import type {
  AssigneeOption,
  BoardLabelOption,
} from '@/components/board/boardCollab.types';
import ColumnHeader from './ColumnHeader';
import AddTaskForm from './AddTaskForm';
import AddTaskButton from './AddTaskButton';
import { useColumnState } from './useColumnState';

interface KanbanColumnProps {
  canWrite?: boolean;
  column: BoardColumn;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  /** Desactiva chevrons de reorder mientras persiste otro move. */
  movesDisabled?: boolean;
  /** Quién más está editando cada tarjeta, por id (Story 9.4). */
  editorsByCard?: Record<string, CardEditor[]>;
  /** Lookup de assignees para pintar avatares en cada card. */
  assigneesById?: Map<string, AssigneeOption>;
  /** Lookup de labels del board para pintar chips en cada card. */
  labelsById?: Map<string, BoardLabelOption>;
  onAddTask: (columnId: string, title: string, priority: TaskPriority) => void;
  onTaskClick: (task: TaskItem, columnId: string) => void;
  onDuplicateTask: (taskId: string, columnId: string) => void;
  onDeleteTask: (taskId: string, columnId: string) => void;
  onRenameColumn: (columnId: string, title: string) => void | Promise<void>;
  onDeleteColumn: (columnId: string) => void;
  onMoveColumn?: (columnId: string, direction: -1 | 1) => void;
}

/**
 * Columna del tablero Kanban.
 *
 * Orquestador que combina header, tareas y formulario de agregar.
 * CARD-4: resuelve `task.assigneeIds` / `task.labelIds` con los lookups
 * `assigneesById` / `labelsById` antes de pintar cada `TaskCard`.
 */
export default function KanbanColumn({
  canWrite = true,
  column,
  canMoveLeft = false,
  canMoveRight = false,
  movesDisabled = false,
  editorsByCard,
  assigneesById,
  labelsById,
  onAddTask,
  onTaskClick,
  onDuplicateTask,
  onDeleteTask,
  onRenameColumn,
  onDeleteColumn,
  onMoveColumn,
}: KanbanColumnProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [isRenameDialogOpen, setIsRenameDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [columnTitle, setColumnTitle] = useState(column.title);
  const [columnTitleError, setColumnTitleError] = useState<string | null>(null);

  const {
    isAdding,
    newTitle,
    newPriority,
    setNewTitle,
    setNewPriority,
    startAdding,
    cancelAdding,
    resetForm,
  } = useColumnState();

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError('El título de la tarea es obligatorio.');
      return;
    }
    
    onAddTask(column.id, newTitle.trim(), newPriority);
    setFormError(null);
    resetForm();
  };

  const handleTitleChange = (value: string) => {
    setFormError(null);
    setNewTitle(value);
  };

  const handleCancel = () => {
    setFormError(null);
    cancelAdding();
  };

  const handleStartAdding = () => {
    setFormError(null);
    startAdding();
  };

  const handleOpenRenameDialog = () => {
    setColumnTitle(column.title);
    setColumnTitleError(null);
    setIsRenameDialogOpen(true);
  };

  const handleConfirmRename = async () => {
    if (!columnTitle.trim()) {
      setColumnTitleError('El nombre de la columna es obligatorio.');
      return;
    }

    try {
      await onRenameColumn(column.id, columnTitle);
      setIsRenameDialogOpen(false);
    } catch (error) {
      setColumnTitleError(
        error instanceof Error
          ? error.message
          : 'No se pudo renombrar la columna'
      );
    }
  };

  const handleConfirmDelete = () => {
    onDeleteColumn(column.id);
    setIsDeleteDialogOpen(false);
  };

  const isDoneColumn = column.id === 'col-done';

  return (
    <>
      <div className={`kanban-column ${isDoneColumn ? 'opacity-80' : ''}`}>
        <ColumnHeader
          canWrite={canWrite}
          title={column.title}
          taskCount={column.tasks.length}
          canMoveLeft={canMoveLeft}
          canMoveRight={canMoveRight}
          movesDisabled={movesDisabled}
          onMoveLeft={() => onMoveColumn?.(column.id, -1)}
          onMoveRight={() => onMoveColumn?.(column.id, 1)}
          onRename={handleOpenRenameDialog}
          onDelete={() => setIsDeleteDialogOpen(true)}
        />

        <div className="kanban-cards">
          {column.tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              editors={editorsByCard?.[task.id]}
              assignees={task.assigneeIds
                ?.map((id) => assigneesById?.get(id))
                .filter((user): user is AssigneeOption => Boolean(user))}
              labels={task.labelIds
                ?.map((id) => labelsById?.get(id))
                .filter((label): label is BoardLabelOption => Boolean(label))}
              onClick={() => onTaskClick(task, column.id)}
              onDuplicate={
                canWrite
                  ? () => onDuplicateTask(task.id, column.id)
                  : undefined
              }
              onDelete={
                canWrite ? () => onDeleteTask(task.id, column.id) : undefined
              }
            />
          ))}
        </div>

        {canWrite && <div className="p-2">
          {isAdding ? (
            <AddTaskForm
              title={newTitle}
              priority={newPriority}
              error={formError}
              onTitleChange={handleTitleChange}
              onPriorityChange={setNewPriority}
              onSubmit={handleFormSubmit}
              onCancel={handleCancel}
            />
          ) : (
            <AddTaskButton onClick={handleStartAdding} />
          )}
        </div>}
      </div>

      <TextInputDialog
        isOpen={isRenameDialogOpen}
        title="Editar nombre de la columna"
        description="Actualiza el nombre visible de esta columna del board."
        label="Nombre de la columna"
        value={columnTitle}
        error={columnTitleError}
        confirmLabel="Guardar cambios"
        onChange={(value) => {
          if (columnTitleError && value.trim()) {
            setColumnTitleError(null);
          }

          setColumnTitle(value);
        }}
        onConfirm={handleConfirmRename}
        onClose={() => setIsRenameDialogOpen(false)}
      />

      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        title="Eliminar columna"
        description="Se eliminará esta columna junto con todas sus tareas actuales."
        confirmLabel="Eliminar columna"
        tone="danger"
        onConfirm={handleConfirmDelete}
        onClose={() => setIsDeleteDialogOpen(false)}
      />
    </>
  );
}
