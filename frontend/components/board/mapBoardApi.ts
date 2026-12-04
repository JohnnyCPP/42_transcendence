import type { BoardColumn, TaskItem } from '@/types/board';
import type { ApiCard, ApiList } from './boardApi.types';

/**
 * Adaptador API → UI para una tarjeta (campos persistidos en el backend).
 *
 * `labelIds` es opcional: los labels no vienen en `ApiCard`. Si no se pasa,
 * no se toca `labelIds` en el resultado (así `applyBoardEvent` no borra los
 * labels al fusionar con el estado previo).
 */
export function mapApiCardToTask(
  apiCard: ApiCard,
  labelIds?: string[]
): TaskItem {
  return {
    id: apiCard.id,
    title: apiCard.title,
    description: apiCard.description ?? undefined,
    dueDate: apiCard.dueDate ?? undefined,
    priority: apiCard.priority,
    version: apiCard.version,
    assigneeIds: apiCard.assigneeIds,
    ...(labelIds !== undefined ? { labelIds } : {}),
  };
}

/**
 * Adaptador API → UI para una lista/columna.
 *
 * `ApiList` no trae cards embebidas: se reciben aparte, se filtran por
 * `listId`, se ordenan por `position` y se convierten a `TaskItem`.
 * `labelIdsByCard` aporta los labels por id de card (CARD-4).
 */
export function mapApiListToColumn(
  apiList: ApiList,
  cards: ApiCard[],
  labelIdsByCard: Record<string, string[]> = {}
): BoardColumn {
  const tasks = cards
    .filter((card) => card.listId === apiList.id)
    .sort((a, b) => a.position - b.position)
    .map((card) => mapApiCardToTask(card, labelIdsByCard[card.id]));

  return {
    id: apiList.id,
    title: apiList.name,
    tasks,
    position: apiList.position,
    version: apiList.version,
  };
}

/**
 * Monta el tablero completo a partir de lists + cards del API.
 *
 * Ordena las listas por `position` (no por nombre) y delega cada columna
 * en `mapApiListToColumn`. `labelIdsByCard` es opcional (vacío por defecto).
 */
export function buildBoardColumns(
  apiLists: ApiList[],
  cards: ApiCard[],
  labelIdsByCard: Record<string, string[]> = {}
): BoardColumn[] {
  return [...apiLists]
    .sort((a, b) => a.position - b.position)
    .map((list) => mapApiListToColumn(list, cards, labelIdsByCard));
}
