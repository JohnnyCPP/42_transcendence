import { TaskItem } from '@/types/board';

interface BuildUpdatedTaskParams {
  task: TaskItem;
  title: string;
  description: string;
  priority: TaskItem['priority'];
  dueDate: string;
  /** Si se omite, se conservan los `assigneeIds` de `task`. */
  assigneeIds?: string[];
  /** Si se omite, se conservan los `labelIds` de `task`. */
  labelIds?: string[];
}

/**
 * Arma el `TaskItem` a persistir desde el draft del modal.
 *
 * Trimea título/descripcion/fecha e incluye assignees/labels (CARD-4).
 */
export function buildUpdatedTask({
  task,
  title,
  description,
  priority,
  dueDate,
  assigneeIds,
  labelIds,
}: BuildUpdatedTaskParams): TaskItem {
  return {
    ...task,
    title: title.trim(),
    description: description.trim() || undefined,
    priority,
    dueDate: dueDate.trim() || undefined,
    assigneeIds: assigneeIds ?? task.assigneeIds,
    labelIds: labelIds ?? task.labelIds,
  };
}
