import { expect, it } from 'vitest';
import { applyBoardEvent } from '../../frontend/components/board/applyBoardEvent.js';
import type { BoardColumn } from '../../frontend/types/board.js';

it('applies list positions from realtime updates while ignoring stale versions', () => {
  const columns: BoardColumn[] = [
    { id: 'a', title: 'A', tasks: [], position: 1000, version: 1 },
    { id: 'b', title: 'B', tasks: [], position: 2000, version: 1 },
  ];
  const list = (id: string, position: number, version: number) => ({
    id, boardId: 'board', name: id.toUpperCase(), position, version,
    archivedAt: null, createdAt: '', updatedAt: ''
  });
  const event = (id: string, position: number, version: number) => ({
    type: 'list:updated' as const, boardId: 'board', list: list(id, position, version)
  });
  const first = applyBoardEvent(columns, event('b', 1000, 2));
  const ordered = applyBoardEvent(first, event('a', 2000, 2));
  expect(ordered.map((column) => column.id)).toEqual(['b', 'a']);
  const stale = applyBoardEvent(ordered, event('a', 1000, 1));
  expect(stale.map((column) => column.id)).toEqual(['b', 'a']);
  expect(stale[1].position).toBe(2000);
});
