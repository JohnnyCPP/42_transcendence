'use client';

import React from 'react';
import { BoardColumn, TaskItem, TaskPriority } from '@/types/board';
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
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onColumnChange: (value: string) => void;
  onPriorityChange: (value: TaskPriority) => void;
  onDueDateChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
  onClose: () => void;
  onDelete: (taskId: string, columnId: string) => void;
}

/**
 * Contenido del formulario del modal de tarea.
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
  onTitleChange,
  onDescriptionChange,
  onColumnChange,
  onPriorityChange,
  onDueDateChange,
  onSubmit,
  onClose,
  onDelete,
}: TaskModalFormProps) {
  return (
    <form onSubmit={onSubmit} className="flex-1 space-y-6 overflow-y-auto p-6">
      <TaskTitleField
        value={formData.title}
        error={titleError}
        onChange={onTitleChange}
      />

      <TaskPropertiesPanel
        columns={columns}
        columnId={formData.columnId}
        priority={formData.priority}
        dueDate={formData.dueDate}
        onColumnChange={onColumnChange}
        onPriorityChange={onPriorityChange}
        onDueDateChange={onDueDateChange}
      />

      <TaskDescriptionField
        value={formData.description}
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
        taskId={task.id}
        currentColumnId={currentColumnId}
        onClose={onClose}
        onDelete={onDelete}
      />
    </form>
  );
}
