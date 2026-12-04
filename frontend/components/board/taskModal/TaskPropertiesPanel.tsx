import { BoardColumn, TaskPriority } from '@/types/board';
import type { AssigneeOption, BoardLabelOption } from '../boardCollab.types';
import TaskField from './TaskField';
import TaskAssigneesField from './TaskAssigneesField';
import TaskLabelsField from './TaskLabelsField';
import { taskPriorityBadgeClasses, taskPriorityOptions } from './taskModal.constants';

const priorityLabels: Record<TaskPriority, string> = {
  Low: 'Baja',
  Medium: 'Media',
  Urgent: 'Urgente',
  Enhancement: 'Mejora',
  Complete: 'Completada',
};

interface TaskPropertiesPanelProps {
  canWrite?: boolean;
  columns: BoardColumn[];
  columnId: string;
  priority: TaskPriority;
  dueDate: string;
  /** Ids de asignados en el draft del modal (CARD-4). */
  assigneeIds?: string[];
  /** Candidatos a asignar (members de la org). */
  assigneeOptions?: AssigneeOption[];
  /** Ids de labels activas en el draft (CARD-4). */
  labelIds?: string[];
  /** Catálogo de labels del board. */
  boardLabels?: BoardLabelOption[];
  onColumnChange: (value: string) => void;
  onPriorityChange: (value: TaskPriority) => void;
  onDueDateChange: (value: string) => void;
  onAssigneeIdsChange?: (assigneeIds: string[]) => void;
  onLabelIdsChange?: (labelIds: string[]) => void;
  onCreateLabel?: (input: {
    name: string;
    color: string;
  }) => Promise<BoardLabelOption>;
  onUpdateLabel?: (
    labelId: string,
    input: { name?: string; color?: string }
  ) => Promise<BoardLabelOption>;
  onDeleteLabel?: (labelId: string) => Promise<void>;
}

/**
 * Panel de propiedades de la tarea en el modal.
 *
 * Fila 1: lista, prioridad y fecha. Fila 2 (CARD-4): asignados y etiquetas
 * en dos columnas, solo si hay datos/handlers disponibles.
 */
export default function TaskPropertiesPanel({
  canWrite = true,
  columns,
  columnId,
  priority,
  dueDate,
  assigneeIds = [],
  assigneeOptions = [],
  labelIds = [],
  boardLabels = [],
  onColumnChange,
  onPriorityChange,
  onDueDateChange,
  onAssigneeIdsChange,
  onLabelIdsChange,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: TaskPropertiesPanelProps) {
  const showAssignees =
    Boolean(onAssigneeIdsChange) &&
    (assigneeOptions.length > 0 || assigneeIds.length > 0);
  const showLabels =
    Boolean(onLabelIdsChange) &&
    (boardLabels.length > 0 ||
      Boolean(onCreateLabel) ||
      Boolean(onUpdateLabel) ||
      Boolean(onDeleteLabel));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-surface-container-highest bg-surface-container-low p-4 md:grid-cols-3">
        <TaskField label="Lista / estado">
          <select
            value={columnId}
            onChange={(event) => onColumnChange(event.target.value)}
            disabled={!canWrite}
            className="w-full rounded-md border border-outline-variant bg-white px-3 py-1.5 text-[13px] font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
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
            disabled={!canWrite}
            className={`w-full rounded-md border px-3 py-1.5 text-[13px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60 ${taskPriorityBadgeClasses[priority]}`}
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
            disabled={!canWrite}
            placeholder="Ej. 15 Oct"
            className="w-full rounded-md border border-outline-variant bg-white px-3 py-1.5 text-[13px] font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
          />
        </TaskField>
      </div>

      {(showAssignees || showLabels) && (
        <div className="grid grid-cols-1 gap-4 rounded-lg border border-surface-container-highest bg-surface-container-low p-4 md:grid-cols-2">
          {showAssignees && onAssigneeIdsChange && (
            <TaskAssigneesField
              canWrite={canWrite}
              selectedIds={assigneeIds}
              options={assigneeOptions}
              onChange={onAssigneeIdsChange}
            />
          )}

          {showLabels && onLabelIdsChange && (
            <TaskLabelsField
              canWrite={canWrite}
              selectedIds={labelIds}
              options={boardLabels}
              onChange={onLabelIdsChange}
              onCreateLabel={onCreateLabel}
              onUpdateLabel={onUpdateLabel}
              onDeleteLabel={onDeleteLabel}
            />
          )}
        </div>
      )}
    </div>
  );
}
