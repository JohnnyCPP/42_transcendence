'use client';

import React from 'react';
import { BoardColumn, TaskItem } from '@/types/board';
import TaskModalHeader from './TaskModalHeader';
import TaskModalForm from './TaskModalForm';
import { useTaskModalState } from './useTaskModalState';
import { useTaskModalSubmit } from './useTaskModalSubmit';
import { useModalKeyboard } from './useModalKeyboard';
import type { CardEditor } from '@/lib/useBoardSocket';
import { editingLabel } from '../taskCard/CardEditors';
import type { AssigneeOption, BoardLabelOption } from '../boardCollab.types';

interface TaskModalProps {
  task: TaskItem;
  currentColumnId: string;
  columns: BoardColumn[];
  canWrite?: boolean;
  /** Otras personas con esta misma tarea abierta (Story 9.4). */
  otherEditors?: CardEditor[];
  /** Miembros candidatos a asignar (cablear desde org members). */
  assigneeOptions?: AssigneeOption[];
  /** Labels del board (cablear desde GET /boards/:id/labels). */
  boardLabels?: BoardLabelOption[];
  /** Crear label en el board (`POST`); si falta, no se muestra el create. */
  onCreateLabel?: (input: {
    name: string;
    color: string;
  }) => Promise<BoardLabelOption>;
  /** Editar label del board (`PATCH`). */
  onUpdateLabel?: (
    labelId: string,
    input: { name?: string; color?: string }
  ) => Promise<BoardLabelOption>;
  /** Borrar label del board (`DELETE`). */
  onDeleteLabel?: (labelId: string) => Promise<void>;
  onClose: () => void;
  onSave: (updatedTask: TaskItem, newColumnId: string) => Promise<void>;
  onDelete: (taskId: string, columnId: string) => void;
}

/**
 * Modal para editar y ver detalles de una tarea.
 */
export default function TaskModal({
  task,
  currentColumnId,
  columns,
  canWrite = true,
  otherEditors,
  assigneeOptions,
  boardLabels,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
  onClose,
  onSave,
  onDelete,
}: TaskModalProps) {
  const { formData, updateField } = useTaskModalState(task, currentColumnId);

  const { titleError, clearTitleError, saveError, isSaving, handleSubmit } =
    useTaskModalSubmit(task, formData, onSave, onClose);

  const handleTitleChange = (value: string) => {
    if (titleError && value.trim()) {
      clearTitleError();
    }
    updateField.setTitle(value);
  };

  const handleSubmitGuard = (event: React.FormEvent) => {
    if (!canWrite) {
      event.preventDefault();
      return;
    }
    handleSubmit(event);
  };

  useModalKeyboard(onClose);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-outline-variant bg-white shadow-2xl animate-in zoom-in-95 duration-200">
        <TaskModalHeader onClose={onClose} />

        {canWrite && otherEditors && otherEditors.length > 0 && (
          <p role="status" className="mx-6 mt-3 rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">
            {editingLabel(otherEditors)} esta tarea ahora mismo. Si alguien guarda antes que tú, tendrás que volver a abrirla para guardar tus cambios.
          </p>
        )}

        <TaskModalForm
          task={task}
          currentColumnId={currentColumnId}
          columns={columns}
          canWrite={canWrite}
          formData={formData}
          titleError={titleError}
          saveError={saveError}
          isSaving={isSaving}
          assigneeOptions={assigneeOptions}
          boardLabels={boardLabels}
          onTitleChange={handleTitleChange}
          onDescriptionChange={updateField.setDescription}
          onColumnChange={updateField.setColumnId}
          onPriorityChange={updateField.setPriority}
          onDueDateChange={updateField.setDueDate}
          onAssigneeIdsChange={updateField.setAssigneeIds}
          onLabelIdsChange={updateField.setLabelIds}
          onCreateLabel={canWrite ? onCreateLabel : undefined}
          onUpdateLabel={canWrite ? onUpdateLabel : undefined}
          onDeleteLabel={canWrite ? onDeleteLabel : undefined}
          onSubmit={handleSubmitGuard}
          onClose={onClose}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}
