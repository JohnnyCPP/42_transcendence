'use client';

import React from 'react';
import { BoardColumn, TaskItem } from '@/types/board';
import TaskModalHeader from './TaskModalHeader';
import TaskModalForm from './TaskModalForm';
import { useTaskModalState } from './useTaskModalState';
import { useTaskModalSubmit } from './useTaskModalSubmit';
import { useModalKeyboard } from './useModalKeyboard';

interface TaskModalProps {
  task: TaskItem;
  currentColumnId: string;
  columns: BoardColumn[];
  canWrite?: boolean;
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

  useModalKeyboard(onClose);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-outline-variant bg-white shadow-2xl animate-in zoom-in-95 duration-200">
        <TaskModalHeader onClose={onClose} />

        <TaskModalForm
          task={task}
          currentColumnId={currentColumnId}
          columns={columns}
          canWrite={canWrite}
          formData={formData}
          titleError={titleError}
          saveError={saveError}
          isSaving={isSaving}
          onTitleChange={handleTitleChange}
          onDescriptionChange={updateField.setDescription}
          onColumnChange={updateField.setColumnId}
          onPriorityChange={updateField.setPriority}
          onDueDateChange={updateField.setDueDate}
          onSubmit={handleSubmit}
          onClose={onClose}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}
