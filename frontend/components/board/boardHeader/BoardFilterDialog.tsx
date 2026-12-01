import { BoardFilters, TaskPriority } from '@/types/board';
import { Button, Dialog } from '@/components/ui';
import { priorityLabels, priorityOptions } from './boardConst';

type BoardFilterDialogProps = {
  isOpen: boolean;
  filters: BoardFilters;
  onTogglePriority: (priority: TaskPriority) => void;
  onClearFilters: () => void;
  onClose: () => void;
};

/**
 * Dialog de filtros del board por prioridad.
 */
export function BoardFilterDialog({
  isOpen,
  filters,
  onTogglePriority,
  onClearFilters,
  onClose,
}: BoardFilterDialogProps) {
  return (
    <Dialog
      isOpen={isOpen}
      title="Filtrar tareas del board"
      description="Elige prioridades para centrarte en las tareas que necesitas ver."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClearFilters}>
            Limpiar
          </Button>
          <Button variant="primary" onClick={onClose}>
            Cerrar
          </Button>
        </>
      }
    >
      <div>
        <p className="mb-2 text-sm font-semibold text-on-surface">Prioridades</p>
        <div className="flex flex-wrap gap-2">
          {priorityOptions.map((priority) => {
            const isActive = filters.priorities.includes(priority);

            return (
              <button
                key={priority}
                type="button"
                onClick={() => onTogglePriority(priority)}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary text-white'
                    : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                }`}
              >
                {priorityLabels[priority]}
              </button>
            );
          })}
        </div>
      </div>
    </Dialog>
  );
}
