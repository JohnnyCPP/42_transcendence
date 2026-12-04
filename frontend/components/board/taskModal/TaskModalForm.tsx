'use client';

import React from 'react';
import { BoardColumn, TaskItem, TaskPriority } from '@/types/board';
import type { AssigneeOption, BoardLabelOption } from '../boardCollab.types';
import TaskTitleField from './TaskTitleField';
import TaskDescriptionField from './TaskDescriptionField';
import TaskPropertiesPanel from './TaskPropertiesPanel';
import TaskModalFooter from './TaskModalFooter';
import TaskComments from './TaskComments';

interface TaskFormData {
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: string;
  columnId: string;
  assigneeIds: string[];
  labelIds: string[];
}

interface TaskModalFormProps {
  task: TaskItem;
  currentColumnId: string;
  columns: BoardColumn[];
  canWrite?: boolean;
  formData: TaskFormData;
  titleError?: string | null;
  saveError?: string | null;
  isSaving: boolean;
  assigneeOptions?: AssigneeOption[];
  boardLabels?: BoardLabelOption[];
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onColumnChange: (value: string) => void;
  onPriorityChange: (value: TaskPriority) => void;
  onDueDateChange: (value: string) => void;
  onAssigneeIdsChange: (assigneeIds: string[]) => void;
  onLabelIdsChange: (labelIds: string[]) => void;
  onCreateLabel?: (input: {
    name: string;
    color: string;
  }) => Promise<BoardLabelOption>;
  onUpdateLabel?: (
    labelId: string,
    input: { name?: string; color?: string }
  ) => Promise<BoardLabelOption>;
  onDeleteLabel?: (labelId: string) => Promise<void>;
  onSubmit: (event: React.FormEvent) => void;
  onClose: () => void;
  onDelete: (taskId: string, columnId: string) => void;
}

/**
 * Contenido del formulario del modal de tarea.
 *
 * Incluye propiedades (lista, prioridad, fecha), assignees, labels,
 * descripción y comentarios. Los campos CARD-4 se delegan en
 * `TaskPropertiesPanel`.
 */
export default function TaskModalForm({
  task,
  currentColumnId,
  columns,
  canWrite = true,
  formData,
  titleError,
  saveError,
  isSaving,
  assigneeOptions,
  boardLabels,
  onTitleChange,
  onDescriptionChange,
  onColumnChange,
  onPriorityChange,
  onDueDateChange,
  onAssigneeIdsChange,
  onLabelIdsChange,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
  onSubmit,
  onClose,
  onDelete,
}: TaskModalFormProps) {
  return (
    <form onSubmit={onSubmit} className="flex-1 space-y-6 overflow-y-auto p-6">
      <TaskTitleField
        value={formData.title}
        error={titleError}
        canWrite={canWrite}
        onChange={onTitleChange}
      />

      <TaskPropertiesPanel
        canWrite={canWrite}
        columns={columns}
        columnId={formData.columnId}
        priority={formData.priority}
        dueDate={formData.dueDate}
        assigneeIds={formData.assigneeIds}
        assigneeOptions={assigneeOptions}
        labelIds={formData.labelIds}
        boardLabels={boardLabels}
        onColumnChange={onColumnChange}
        onPriorityChange={onPriorityChange}
        onDueDateChange={onDueDateChange}
        onAssigneeIdsChange={onAssigneeIdsChange}
        onLabelIdsChange={onLabelIdsChange}
        onCreateLabel={onCreateLabel}
        onUpdateLabel={onUpdateLabel}
        onDeleteLabel={onDeleteLabel}
      />

      <TaskDescriptionField
        value={formData.description}
        canWrite={canWrite}
        onChange={onDescriptionChange}
      />

      <TaskComments cardId={task.id} canWrite={canWrite} />

      {saveError && (
        <p role="alert" className="text-sm text-error">
          {saveError}
        </p>
      )}

      <TaskModalFooter
        isSaving={isSaving}
        canWrite={canWrite}
        taskId={task.id}
        currentColumnId={currentColumnId}
        onClose={onClose}
        onDelete={onDelete}
      />
    </form>
  );
}
