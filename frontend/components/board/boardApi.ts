import { apiFetch } from '@/lib/apiClient';
import type { BoardColumn, TaskPriority } from '@/types/board';
import type { ApiCard, ApiList, ApiComment, ApiLabel } from './boardApi.types';
import { buildBoardColumns } from './mapBoardApi';
import type { Board } from '../boards/board.types';

/** Tope del query `limit` del backend (`paginationQuerySchema` max 100). */
const PAGE_LIMIT = 100;

/**
 * Metadata de un board.
 *
 * `GET /boards/:boardId` → sobre `{ board }` (tipo compartido con BoardsProvider).
 */
export async function getBoard(boardId: string): Promise<Board> {
  const data = await apiFetch<{ board: Board }>(`/boards/${boardId}`);
  return data.board;
}
/**
 * Carga lists + cards de un board y las convierte a columnas del Kanban.
 *
 * El API no devuelve el tablero entero de una vez:
 * 1) `GET /boards/:boardId/lists` → `{ lists }`
 * 2) por cada list, `GET /lists/:listId/cards` → `{ cards }` (en paralelo)
 * 3) por cada card, `GET /cards/:cardId/labels` → ids en `TaskItem.labelIds`
 * 4) `buildBoardColumns` arma `BoardColumn[]`
 *
 * `apiFetch<{ lists: ApiList[] }>` tipa el “sobre” JSON del backend
 * (igual que `{ boards }` en `BoardsProvider`), para poder usar `.lists` / `.cards`.
 *
 * Nota: si una list supera `PAGE_LIMIT` cards, hace falta paginar con `offset`.
 */
export async function getBoardColumns(
  boardId: string
): Promise<BoardColumn[]> {
  // 1) Listas del board (sobre: `{ lists: [...] }`).
  const listData = await apiFetch<{ lists: ApiList[] }>(
    `/boards/${boardId}/lists?limit=${PAGE_LIMIT}&offset=0`
  );

  // 2) Cards de cada lista a la vez. `map` crea una promesa por list;
  //    `Promise.all` espera a que terminen todas (más rápido que un for+await).
  const cardPages = await Promise.all(
    listData.lists.map((list) =>
      apiFetch<{ cards: ApiCard[] }>(
        `/lists/${list.id}/cards?limit=${PAGE_LIMIT}&offset=0`
      )
    )
  );

  // 3) Aplana `[{ cards: [...] }, ...]` → un solo `ApiCard[]`.
  const cards = cardPages.flatMap((page) => page.cards);

  // 4) Labels por card (endpoint aparte; en paralelo).
  const labelPages = await Promise.all(
    cards.map(async (card) => {
      const labels = await listCardLabels(card.id);
      return [card.id, labels.map((label) => label.id)] as const;
    })
  );
  const labelIdsByCard = Object.fromEntries(labelPages);

  // 5) API → modelo de UI del Kanban.
  return buildBoardColumns(listData.lists, cards, labelIdsByCard);
}

/**
 * Crea una lista en el board.
 *
 * `POST /boards/:boardId/lists` con `{ name }` → sobre `{ list }`.
 * Devuelve el `ApiList` del servidor (incluye `id` y `position` reales).
 */
export async function createList(
  boardId: string,
  name: string
): Promise<ApiList> {
  const data = await apiFetch<{ list: ApiList }>(`/boards/${boardId}/lists`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
  return data.list;
}

/**
 * Crea una tarjeta en una lista.
 *
 * `POST /lists/:listId/cards` → sobre `{ card }`.
 * `description` / `dueDate` opcionales; si faltan se envían como `null`
 * (el schema del backend acepta nullable).
 */
export async function createCard(
  listId: string,
  title: string,
  description?: string | null,
  dueDate?: string | null,
  priority?: TaskPriority
): Promise<ApiCard> {
  const data = await apiFetch<{ card: ApiCard }>(`/lists/${listId}/cards`, {
    method: 'POST',
    body: JSON.stringify({
      title,
      description: description ?? null,
      dueDate: dueDate ?? null,
      priority,
    }),
  });
  return data.card;
}

/**
 * Reordena todas las listas activas del board.
 *
 * `POST /boards/:boardId/lists/reorder` con `{ listIds }` (todas, sin duplicar)
 * → `{ lists }` en el nuevo orden.
 */
export async function reorderLists(
  boardId: string,
  listIds: string[]
): Promise<ApiList[]> {
  const data = await apiFetch<{ lists: ApiList[] }>(
    `/boards/${boardId}/lists/reorder`,
    {
      method: 'POST',
      body: JSON.stringify({ listIds }),
    }
  );
  return data.lists;
}

/**
 * Renombra una lista.
 *
 * `PATCH /lists/:listId` con `{ name }` → sobre `{ list }`.
 */
export async function updateList(
  listId: string,
  name: string,
  version?: number
): Promise<ApiList> {
  const data = await apiFetch<{ list: ApiList }>(`/lists/${listId}`, {
    method: 'PATCH',
    body: JSON.stringify({ name, version }),
  });
  return data.list;
}

/**
 * Actualiza campos de una tarjeta.
 *
 * `PATCH /cards/:cardId` → sobre `{ card }`.
 * El schema del backend es partial; enviamos nullables explícitos.
 * `assigneeIds` (CARD-4) reemplaza la lista de asignados si se pasa.
 */
export async function updateCard(
  cardId: string,
  title: string,
  description?: string | null,
  dueDate?: string | null,
  priority?: TaskPriority,
  version?: number,
  assigneeIds?: string[]
): Promise<ApiCard> {
  const data = await apiFetch<{ card: ApiCard }>(`/cards/${cardId}`, {
    method: 'PATCH',
    body: JSON.stringify({
      title,
      description: description ?? null,
      dueDate: dueDate ?? null,
      priority,
      version,
      assigneeIds,
    }),
  });
  return data.card;
}

/**
 * Mueve una tarjeta a otra lista.
 *
 * `POST /cards/:cardId/move` con `{ targetListId }` → sobre `{ card }`.
 */
export async function moveCard(
  cardId: string,
  targetListId: string,
  version?: number
): Promise<ApiCard> {
  const data = await apiFetch<{ card: ApiCard }>(`/cards/${cardId}/move`, {
    method: 'POST',
    body: JSON.stringify({ targetListId, version }),
  });
  return data.card;
}

/**
 * Archiva una tarjeta (soft delete en el backend).
 *
 * `DELETE /cards/:cardId` → `{ ok: true }`.
 */
export async function deleteCard(cardId: string): Promise<void> {
  await apiFetch<{ ok: true }>(`/cards/${cardId}`, {
    method: 'DELETE',
  });
}


/**
 * Archiva una lista/columna (soft delete en el backend).
 *
 * `DELETE /lists/:listId` → `{ list }`.
 */
export async function deleteList(listId: string): Promise<void> {
  await apiFetch<{ list: ApiList }>(`/lists/${listId}`, {
    method: 'DELETE',
  });
}

/**
 * Lista los comentarios de una card.
 *
 * `GET /cards/:cardId/comments` → `{ comments }`
 */
export async function listComments(cardId: string): Promise<ApiComment[]> {
  const data = await apiFetch<{ comments: ApiComment[] }>(
    `/cards/${cardId}/comments`
  );
  return data.comments;
}

/**
 * Crea un comentario en una card.
 *
 * `POST /cards/:cardId/comments` con `{ content }` → `{ comment }`
 * El `authorId` lo asigna el backend desde la sesión.
 */
export async function createComment(
  cardId: string,
  content: string
): Promise<ApiComment> {
  const data = await apiFetch<{ comment: ApiComment }>(
    `/cards/${cardId}/comments`,
    {
      method: 'POST',
      body: JSON.stringify({ content }),
    }
  );
  return data.comment;
}

/**
 * Actualiza el contenido de un comentario.
 *
 * `PATCH /cards/:cardId/comments/:commentId` con `{ content }` → `{ comment }`
 */
export async function updateComment(
  cardId: string,
  commentId: string,
  content: string
): Promise<ApiComment> {
  const data = await apiFetch<{ comment: ApiComment }>(
    `/cards/${cardId}/comments/${commentId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ content }),
    }
  );
  return data.comment;
}

/**
 * Elimina (soft-delete) un comentario.
 *
 * `DELETE /cards/:cardId/comments/:commentId` → `{ ok: true }`
 */
export async function deleteComment(
  cardId: string,
  commentId: string
): Promise<void> {
  await apiFetch<{ ok: true }>(`/cards/${cardId}/comments/${commentId}`, {
    method: 'DELETE',
  });
}

/**
 * Lista las labels definidas en un board.
 *
 * `GET /boards/:boardId/labels` → `{ labels }`.
 */
export async function listBoardLabels(boardId: string): Promise<ApiLabel[]> {
  const data = await apiFetch<{ labels: ApiLabel[] }>(
    `/boards/${boardId}/labels`
  );
  return data.labels;
}

/**
 * Crea una label en un board.
 *
 * `POST /boards/:boardId/labels` con `{ name, color }` → `{ label }`.
 * `color` es hex `#rrggbb`.
 */
export async function createBoardLabel(
  boardId: string,
  name: string,
  color: string
): Promise<ApiLabel> {
  const data = await apiFetch<{ label: ApiLabel }>(
    `/boards/${boardId}/labels`,
    {
      method: 'POST',
      body: JSON.stringify({ name, color }),
    }
  );
  return data.label;
}

/**
 * Actualiza nombre y/o color de una label del board.
 *
 * `PATCH /labels/:labelId` con `{ name?, color? }` → `{ label }`.
 * Hay que mandar al menos un campo.
 */
export async function updateBoardLabel(
  labelId: string,
  input: { name?: string; color?: string }
): Promise<ApiLabel> {
  const data = await apiFetch<{ label: ApiLabel }>(`/labels/${labelId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.label;
}

/**
 * Borra una label del board (y la quita de todas las cards en el servidor).
 *
 * `DELETE /labels/:labelId` → `{ ok: true }`.
 */
export async function deleteBoardLabel(labelId: string): Promise<void> {
  await apiFetch<{ ok: true }>(`/labels/${labelId}`, {
    method: 'DELETE',
  });
}

/**
 * Lista las labels asociadas a una card.
 *
 * `GET /cards/:cardId/labels` → `{ labels }`.
 */
export async function listCardLabels(cardId: string): Promise<ApiLabel[]> {
  const data = await apiFetch<{ labels: ApiLabel[] }>(
    `/cards/${cardId}/labels`
  );
  return data.labels;
}

/**
 * Asocia una label a una card.
 *
 * `PUT /cards/:cardId/labels/:labelId` → `{ labels }` (estado actual).
 */
export async function addCardLabel(
  cardId: string,
  labelId: string
): Promise<ApiLabel[]> {
  const data = await apiFetch<{ labels: ApiLabel[] }>(
    `/cards/${cardId}/labels/${labelId}`,
    { method: 'PUT' }
  );
  return data.labels;
}

/**
 * Quita una label de una card.
 *
 * `DELETE /cards/:cardId/labels/:labelId` → `{ labels }` (estado actual).
 */
export async function removeCardLabel(
  cardId: string,
  labelId: string
): Promise<ApiLabel[]> {
  const data = await apiFetch<{ labels: ApiLabel[] }>(
    `/cards/${cardId}/labels/${labelId}`,
    { method: 'DELETE' }
  );
  return data.labels;
}