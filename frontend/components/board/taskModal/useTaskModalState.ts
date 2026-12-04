'use client';

import { useCallback, useEffect, useState } from 'react';
import { TaskItem, TaskPriority } from '@/types/board';

/** Draft editable del modal (incluye assignees/labels CARD-4). */
interface TaskFormState {
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: string;
  columnId: string;
  assigneeIds: string[];
  labelIds: string[];
}

interface UseTaskModalStateReturn {
  formData: TaskFormState;
  updateField: {
    setTitle: (value: string) => void;
    setDescription: (value: string) => void;
    setPriority: (value: TaskPriority) => void;
    setDueDate: (value: string) => void;
    setColumnId: (value: string) => void;
    setAssigneeIds: (value: string[]) => void;
    setLabelIds: (value: string[]) => void;
  };
}

function createTaskFormState(task: TaskItem, currentColumnId: string): TaskFormState {
  return {
    title: task.title || '',
    description: task.description || '',
    priority: task.priority || 'Medium',
    dueDate: task.dueDate || '',
    columnId: currentColumnId,
    assigneeIds: task.assigneeIds ?? [],
    labelIds: task.labelIds ?? [],
  };
}

/**
 * Estado del formulario del modal de tarea (campos persistidos en el API).
 *
 * Inicializa `assigneeIds` / `labelIds` desde la `TaskItem` y los expone
 * con setters para el panel de propiedades (CARD-4).
 */
export function useTaskModalState(
  task: TaskItem,
  currentColumnId: string
): UseTaskModalStateReturn {
  const [formData, setFormData] = useState<TaskFormState>(() =>
    createTaskFormState(task, currentColumnId)
  );

  useEffect(() => {
    setFormData(createTaskFormState(task, currentColumnId));
  }, [task, currentColumnId]);

  const setTitle = useCallback((value: string) => {
    setFormData((prev) => ({ ...prev, title: value }));
  }, []);

  const setDescription = useCallback((value: string) => {
    setFormData((prev) => ({ ...prev, description: value }));
  }, []);

  const setPriority = useCallback((value: TaskPriority) => {
    setFormData((prev) => ({ ...prev, priority: value }));
  }, []);

  const setDueDate = useCallback((value: string) => {
    setFormData((prev) => ({ ...prev, dueDate: value }));
  }, []);

  const setColumnId = useCallback((value: string) => {
    setFormData((prev) => ({ ...prev, columnId: value }));
  }, []);

  const setAssigneeIds = useCallback((value: string[]) => {
    setFormData((prev) => ({ ...prev, assigneeIds: value }));
  }, []);

  const setLabelIds = useCallback((value: string[]) => {
    setFormData((prev) => ({ ...prev, labelIds: value }));
  }, []);

  return {
    formData,
    updateField: {
      setTitle,
      setDescription,
      setPriority,
      setDueDate,
      setColumnId,
      setAssigneeIds,
      setLabelIds,
    },
  };
}
