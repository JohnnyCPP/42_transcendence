'use client';

import type { KeyboardEvent } from 'react';
import { Button, FormErrorBanner } from '@/components/ui';
import TaskField from './TaskField';
import type { CommentRowProps, TaskCommentsProps } from './taskModal.types';
import { useTaskComments } from './useTaskComments';

export type { TaskCommentItem, TaskCommentsProps } from './taskModal.types';

const textareaClassName =
  'w-full text-[14px] text-on-surface border border-outline-variant rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all resize-y';

function formatCommentDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

/**
 * Fila de un comentario: vista o edición inline.
 */
function CommentRow({
  comment,
  isEditing,
  editingContent,
  canWrite,
  isBusy,
  onEditingContentChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
}: CommentRowProps) {
  if (isEditing) {
    return (
      <li className="space-y-3 rounded-lg border border-outline-variant bg-surface-container-low p-3">
        <textarea
          rows={3}
          value={editingContent}
          onChange={(event) => onEditingContentChange(event.target.value)}
          disabled={isBusy}
          className={textareaClassName}
          aria-label="Editar comentario"
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={isBusy || !editingContent.trim()}
            onClick={() => onSaveEdit(comment.id)}
          >
            Guardar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={isBusy}
            onClick={onCancelEdit}
          >
            Cancelar
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="space-y-2 rounded-lg border border-outline-variant bg-surface-container-low p-3">
      <p className="whitespace-pre-wrap text-[14px] text-on-surface">
        {comment.content}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-on-surface-variant">
          {formatCommentDate(comment.createdAt)}
        </p>
        {canWrite && (
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isBusy}
              onClick={() => onStartEdit(comment.id, comment.content)}
            >
              Editar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={isBusy}
              onClick={() => onDelete(comment.id)}
            >
              Eliminar
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * Comentarios de una card: lista + alta/edición/borrado.
 *
 * Usa `useTaskComments` internamente. No anida un `<form>` (el modal
 * ya envuelve todo en uno); el alta va con botón `type="button"`.
 */
export default function TaskComments({
  cardId,
  canWrite = true,
}: TaskCommentsProps) {
  const form = useTaskComments(cardId, canWrite);

  const handleCreate = () => {
    void form.createComments(form.draft);
  };

  const handleCreateKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      handleCreate();
    }
  };

  const handleSaveEdit = (commentId: string) => {
    void form.updateComments(commentId, form.editingContent);
  };

  const handleDelete = (commentId: string) => {
    void form.deleteComments(commentId);
  };

  return (
    <div className="space-y-3">
      <TaskField label="Comentarios">
        <FormErrorBanner error={form.error} />

        {form.isLoading ? (
          <p className="text-[14px] text-on-surface-variant">
            Cargando comentarios…
          </p>
        ) : form.comments.length === 0 ? (
          <p className="text-[14px] text-on-surface-variant">
            Aún no hay comentarios.
          </p>
        ) : (
          <ul className="space-y-2">
            {form.comments.map((comment) => (
              <CommentRow
                key={comment.id}
                comment={comment}
                isEditing={form.editingId === comment.id}
                editingContent={form.editingContent}
                canWrite={canWrite}
                isBusy={form.isBusy}
                onEditingContentChange={form.setEditingContent}
                onStartEdit={form.startEdit}
                onCancelEdit={form.cancelEdit}
                onSaveEdit={handleSaveEdit}
                onDelete={handleDelete}
              />
            ))}
          </ul>
        )}
      </TaskField>

      {canWrite ? (
        <div className="space-y-2">
          <TaskField label="Nuevo comentario">
            <textarea
              rows={3}
              value={form.draft}
              onChange={(event) => form.setDraft(event.target.value)}
              onKeyDown={handleCreateKeyDown}
              disabled={form.isBusy}
              placeholder="Escribe un comentario… (Ctrl/⌘+Enter para publicar)"
              className={textareaClassName}
            />
          </TaskField>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={form.isBusy || !form.draft.trim()}
            onClick={handleCreate}
          >
            Publicar
          </Button>
        </div>
      ) : (
        <p className="text-[12px] text-on-surface-variant">
          Solo lectura: no puedes añadir ni editar comentarios en este tablero.
        </p>
      )}
    </div>
  );
}
