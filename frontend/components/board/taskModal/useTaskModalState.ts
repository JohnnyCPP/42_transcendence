'use client';

import { useCallback, useEffect, useState } from 'react';
import { TaskItem, TaskPriority } from '@/types/board';

interface TaskFormState {
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: string;
  columnId: string;
}

interface UseTaskModalStateReturn {
  formData: TaskFormState;
  updateField: {
    setTitle: (value: string) => void;
    setDescription: (value: string) => void;
    setPriority: (value: TaskPriority) => void;
    setDueDate: (value: string) => void;
    setColumnId: (value: string) => void;
  };
}

function createTaskFormState(task: TaskItem, currentColumnId: string): TaskFormState {
  return {
    title: task.title || '',
    description: task.description || '',
    priority: task.priority || 'Medium',
    dueDate: task.dueDate || '',
    columnId: currentColumnId,
  };
}

/**
 * Estado del formulario del modal de tarea (campos persistidos en el API).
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

  return {
    formData,
    updateField: {
      setTitle,
      setDescription,
      setPriority,
      setDueDate,
      setColumnId,
    },
  };
}
