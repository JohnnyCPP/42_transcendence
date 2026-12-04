'use client';

import { useCallback, useState } from 'react';
import { TaskItem, TaskPriority } from '@/types/board';
import { buildUpdatedTask } from './taskModal.utils';
import { isConflictError } from '@/lib/apiClient';

interface TaskFormData {
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: string;
  columnId: string;
  assigneeIds: string[];
  labelIds: string[];
}

interface UseTaskModalSubmitReturn {
  titleError: string | null;
  clearTitleError: () => void;
  saveError: string | null;
  isSaving: boolean;
  handleSubmit: (event: React.FormEvent) => void;
}

/**
 * Validación y envío del formulario del modal de tarea.
 *
 * Construye el `TaskItem` con `buildUpdatedTask` (incluye `assigneeIds` /
 * `labelIds`) y llama a `onSave`; ante 409 muestra el aviso de conflicto.
 */
export function useTaskModalSubmit(
  task: TaskItem,
  formData: TaskFormData,
  onSave: (updatedTask: TaskItem, newColumnId: string) => Promise<void>,
  onClose: () => void
): UseTaskModalSubmitReturn {
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const clearTitleError = useCallback(() => {
    setTitleError(null);
  }, []);

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();

      if (isSaving) return;

      if (!formData.title.trim()) {
        setTitleError('El título de la tarea es obligatorio.');
        return;
      }

      setTitleError(null);

      const updatedTask = buildUpdatedTask({
        task,
        title: formData.title,
        description: formData.description,
        priority: formData.priority,
        dueDate: formData.dueDate,
        assigneeIds: formData.assigneeIds,
        labelIds: formData.labelIds,
      });

      setSaveError(null);
      setIsSaving(true);
      try {
        await onSave(updatedTask, formData.columnId);
        onClose();
      } catch (error) {
        // Story 9.3: otra persona guardó antes. Lo escrito sigue en el formulario.
        setSaveError(
          isConflictError(error)
            ? 'Otra persona ha cambiado esta tarea mientras la editabas. El tablero ya muestra su versión: copia tus cambios, cierra y vuelve a abrir la tarea.'
            : 'No se pudieron guardar los cambios. Inténtalo de nuevo.'
        );
      } finally {
        setIsSaving(false);
      }
    },
    [task, formData, onSave, onClose, isSaving]
  );

  return { titleError, clearTitleError, saveError, isSaving, handleSubmit };
}
