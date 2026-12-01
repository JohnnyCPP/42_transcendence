import { BoardColumn, TaskPriority } from '@/types/board';
import TaskField from './TaskField';
import { taskPriorityBadgeClasses, taskPriorityOptions } from './taskModal.constants';

const priorityLabels: Record<TaskPriority, string> = {
  Low: 'Baja',
  Medium: 'Media',
  Urgent: 'Urgente',
  Enhancement: 'Mejora',
  Complete: 'Completada',
};

interface TaskPropertiesPanelProps {
  columns: BoardColumn[];
  columnId: string;
  priority: TaskPriority;
  dueDate: string;
  onColumnChange: (value: string) => void;
  onPriorityChange: (value: TaskPriority) => void;
  onDueDateChange: (value: string) => void;
}

export default function TaskPropertiesPanel({
  columns,
  columnId,
  priority,
  dueDate,
  onColumnChange,
  onPriorityChange,
  onDueDateChange,
}: TaskPropertiesPanelProps) {
  return (
    <div className="grid grid-cols-1 gap-4 rounded-lg border border-surface-container-highest bg-surface-container-low p-4 md:grid-cols-2">
      <TaskField label="Lista / estado">
        <select
          value={columnId}
          onChange={(event) => onColumnChange(event.target.value)}
          className="w-full rounded-md border border-outline-variant bg-white px-3 py-1.5 text-[13px] font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
        >
          {columns.map((column) => (
            <option key={column.id} value={column.id}>
              {column.title}
            </option>
          ))}
        </select>
      </TaskField>

      <TaskField label="Prioridad">
        <select
          value={priority}
          onChange={(event) =>
            onPriorityChange(event.target.value as TaskPriority)
          }
          className={`w-full rounded-md border px-3 py-1.5 text-[13px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary ${taskPriorityBadgeClasses[priority]}`}
        >
          {taskPriorityOptions.map((option) => (
            <option key={option} value={option}>
              {priorityLabels[option]}
            </option>
          ))}
        </select>
      </TaskField>

      <TaskField label="Fecha límite">
        <input
          type="text"
          value={dueDate}
          onChange={(event) => onDueDateChange(event.target.value)}
          placeholder="Ej. 15 Oct"
          className="w-full rounded-md border border-outline-variant bg-white px-3 py-1.5 text-[13px] font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </TaskField>
    </div>
  );
}
