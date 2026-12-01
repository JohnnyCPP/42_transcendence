import { BoardFilters, TaskPriority } from '@/types/board';
import { HeaderButtonsList } from './HeaderButtonsList';
import { HeaderTitle } from './HeaderTitle';

interface BoardHeaderProps {
  boardId: string;
  boardTitle: string | null;
  onBoardTitleChange?: (title: string) => void;
  filters: BoardFilters;
  onTogglePriority: (priority: TaskPriority) => void;
  onClearFilters: () => void;
}

/**
 * Cabecera del tablero: título + filtros / compartir / menú de acciones.
 */
export default function BoardHeader({
  boardId,
  boardTitle,
  onBoardTitleChange,
  filters,
  onTogglePriority,
  onClearFilters,
}: BoardHeaderProps) {
  return (
    <div className="flex shrink-0 flex-col items-start justify-between gap-4 border-b border-outline-variant bg-surface-container-lowest px-6 py-4 sm:flex-row sm:items-center">
      <HeaderTitle boardTitle={boardTitle} />

      <HeaderButtonsList
        boardId={boardId}
        boardTitle={boardTitle}
        onBoardTitleChange={onBoardTitleChange}
        filters={filters}
        onTogglePriority={onTogglePriority}
        onClearFilters={onClearFilters}
      />
    </div>
  );
}
