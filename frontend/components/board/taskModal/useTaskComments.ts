'use client';

import { useCallback, useEffect, useState } from 'react';
import type { TaskCommentItem } from './taskModal.types';
import {
  createComment,
  deleteComment,
  listComments,
  updateComment,
} from '../boardApi';

/**
 * Estado y handlers de comentarios de una card.
 *
 * - `GET /cards/:cardId/comments` al montar / cambiar `taskId`
 * - `POST/PATCH/DELETE` vía `createComments` / `updateComments` / `deleteComments`
 * - Las mutaciones respetan `canWrite` (observers: solo lectura)
 *
 * Consumidor: `TaskComments` (pasar `task.id` como `taskId`).
 */
export function useTaskComments(taskId: string, canWrite: boolean) {
  const [comments, setComments] = useState<TaskCommentItem[]>([]);
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Carga la lista y la mapea a `TaskCommentItem`. */
  const loadComments = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await listComments(taskId);
      setComments(
        data.map((comment) => ({
          id: comment.id,
          content: comment.content,
          createdAt: comment.createdAt,
        }))
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los comentarios'
      );
    } finally {
      setIsLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  /** `POST /cards/:cardId/comments` → añade al final y limpia el draft. */
  const createComments = useCallback(
    async (content: string) => {
      if (!canWrite) return;
      setIsBusy(true);
      setError(null);
      try {
        const data = await createComment(taskId, content);
        const item: TaskCommentItem = {
          id: data.id,
          content: data.content,
          createdAt: data.createdAt,
        };
        setComments((prev) => [...prev, item]);
        setDraft('');
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo crear el comentario'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [taskId, canWrite]
  );

  /** `PATCH /cards/:cardId/comments/:commentId` → sustituye en la lista. */
  const updateComments = useCallback(
    async (id: string, content: string) => {
      if (!canWrite) return;
      setIsBusy(true);
      setError(null);
      try {
        const data = await updateComment(taskId, id, content);
        const item: TaskCommentItem = {
          id: data.id,
          content: data.content,
          createdAt: data.createdAt,
        };
        setComments((prev) =>
          prev.map((comment) => (comment.id === id ? item : comment))
        );
        setEditingId(null);
        setEditingContent('');
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo actualizar el comentario'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [taskId, canWrite]
  );

  /** `DELETE /cards/:cardId/comments/:commentId` → quita de la lista. */
  const deleteComments = useCallback(
    async (id: string) => {
      if (!canWrite) return;
      setIsBusy(true);
      setError(null);
      try {
        await deleteComment(taskId, id);
        setComments((prev) => prev.filter((comment) => comment.id !== id));
        if (editingId === id) {
          setEditingId(null);
          setEditingContent('');
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar el comentario'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [taskId, canWrite, editingId]
  );

  /** Entra en modo edición con el contenido actual del comentario. */
  const startEdit = useCallback((id: string, content: string) => {
    setEditingId(id);
    setEditingContent(content);
  }, []);

  /** Cancela la edición sin persistir. */
  const cancelEdit = useCallback(() => {
    setEditingId(null);
    setEditingContent('');
  }, []);

  return {
    comments,
    draft,
    editingId,
    editingContent,
    isLoading,
    isBusy,
    error,
    createComments,
    updateComments,
    deleteComments,
    setDraft,
    setEditingContent,
    startEdit,
    cancelEdit,
  };
}
