/**
 * Tipos del dominio task modal (UI).
 *
 * Los comentarios de card en API viven en `boardApi.types` (`ApiComment`);
 * aquí solo el shape presentacional del modal.
 */

export type { User } from '@/types/board';

/** Comentario listo para pintar (sin lógica de API). */
export type TaskCommentItem = {
  id: string;
  content: string;
  createdAt: string;
};

/** Props públicas de `TaskComments` (estado vía `useTaskComments`). */
export type TaskCommentsProps = {
  cardId: string;
  canWrite?: boolean;
};

/** Props de una fila de comentario (presentacional). */
export type CommentRowProps = {
  comment: TaskCommentItem;
  isEditing: boolean;
  editingContent: string;
  canWrite: boolean;
  isBusy: boolean;
  onEditingContentChange: (value: string) => void;
  onStartEdit: (commentId: string, content: string) => void;
  onCancelEdit: () => void;
  onSaveEdit: (commentId: string) => void;
  onDelete: (commentId: string) => void;
};
