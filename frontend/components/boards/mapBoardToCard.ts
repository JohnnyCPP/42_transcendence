import type { BoardCardProps } from '@/components/dashboard/dashboard.types';
import type { Board } from './board.types';

/** Texto relativo a partir de `updatedAt` del board. */
function formatUpdatedText(updatedAt: string): string {
  const updated = new Date(updatedAt);
  if (Number.isNaN(updated.getTime())) {
    return 'Actualizado recientemente';
  }

  const diffMs = Date.now() - updated.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);

  if (diffMinutes < 1) return 'Actualizado ahora';
  if (diffMinutes < 60) return `Actualizado hace ${diffMinutes} min`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Actualizado hace ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Actualizado hace 1 día';
  return `Actualizado hace ${diffDays} días`;
}

/**
 * Adaptador API → UI.
 *
 * Convierte un `Board` del backend en las props que espera `BoardCard`.
 */
export function mapBoardToCard(board: Board): BoardCardProps & { id: string } {
  return {
    id: board.id,
    title: board.name,
    updatedText: formatUpdatedText(board.updatedAt),
    label: board.description?.trim() ? 'Activo' : 'Tablero',
    href: `/boards/${board.id}`,
    labelClassName: 'bg-primary text-white',
  };
}
