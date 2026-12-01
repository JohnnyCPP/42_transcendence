import { TaskItem } from '@/types/board';

interface BuildUpdatedTaskParams {
  task: TaskItem;
  title: string;
  description: string;
  priority: TaskItem['priority'];
  dueDate: string;
}

export function buildUpdatedTask({
  task,
  title,
  description,
  priority,
  dueDate,
}: BuildUpdatedTaskParams): TaskItem {
  return {
    ...task,
    title: title.trim(),
    description: description.trim() || undefined,
    priority,
    dueDate: dueDate.trim() || undefined,
  };
}
