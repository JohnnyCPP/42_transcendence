import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { PrismaListsRepository } from '../../src/modules/lists/lists.prismaRepository.js';
import { PrismaUsersRepository } from '../../src/modules/users/users.prismaRepository.js';

if (!process.env.DATABASE_URL?.match(/^postgresql:\/\/local_cards:local_cards_only@127\.0\.0\.1:\d+\/local_cards$/))
  throw new Error('Run this test only through npm run test:cards:integration');
const { buildApp } = await import('../../src/app.js');

describe('list positions with archived lists in PostgreSQL', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let cookie: string;
  let boardId: string;
  let orgId: string;
  let userId: string;
  const prisma = new PrismaClient();
  const call = (method: 'GET' | 'POST' | 'DELETE', path: string, payload?: object) =>
    app.inject({ method, url: `/api/v1${path}`, headers: { cookie }, ...(payload ? { payload } : {}) });
  const create = (name: string) => call('POST', `/boards/${boardId}/lists`, { name });

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    const user = await app.inject({ method: 'POST', url: '/api/v1/register', payload: { username: 'lists-owner', email: 'lists-owner@example.com', password: 'Local test password 123' } });
    expect(user.statusCode, user.body).toBe(200);
    userId = user.json().user.id;
    cookie = user.headers['set-cookie']!.toString().split(';')[0];
    const org = await call('POST', '/organizations', { name: 'List test' });
    expect(org.statusCode, org.body).toBe(201);
    orgId = org.json().organization.id;
    const board = await call('POST', `/organizations/${org.json().organization.id}/boards`, { name: 'Board' });
    expect(board.statusCode, board.body).toBe(200);
    boardId = board.json().board.id;
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it('keeps lastSeenAt when an older write completes later', async () => {
    const users = new PrismaUsersRepository(prisma);
    const latest = new Date('2026-11-29T12:00:01Z');
    await users.setLastSeenAt(userId, latest);
    await users.setLastSeenAt(userId, new Date('2026-11-29T12:00:00Z'));
    expect(await users.getLastSeenAt(userId)).toEqual(latest);
  });

  it('rejects a rename after the checked list has been archived', async () => {
    const listId = (await create('Before archive')).json().list.id;
    const lists = new PrismaListsRepository(prisma);
    expect(await lists.findById(listId)).not.toBeNull();
    await lists.archive(listId, boardId);
    await expect(lists.update({ listId, actorUserId: userId, name: 'Late rename' }))
      .rejects.toMatchObject({ code: 'LIST_NOT_FOUND' });
  });

  it('takes list row locks in card-move order even for a reversed reorder', async () => {
    const board = (await call('POST', `/organizations/${orgId}/boards`, { name: 'Lock ordering' })).json().board;
    const ids: string[] = [];
    for (const name of ['A', 'B']) {
      const response = await call('POST', `/boards/${board.id}/lists`, { name });
      expect(response.statusCode, response.body).toBe(200);
      ids.push(response.json().list.id);
    }
    const [first, second] = ids.sort();
    let reorder: ReturnType<typeof call> | undefined;
    try {
      await prisma.$transaction(async (tx) => {
        const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
        await tx.$queryRaw`SELECT id FROM board_lists WHERE id = ${first} FOR UPDATE`;
        reorder = call('POST', `/boards/${board.id}/lists/reorder`, { listIds: [second, first] });
        await expect.poll(async () => {
          const [{ waiting }] = await tx.$queryRaw<{ waiting: boolean }[]>`
            SELECT EXISTS (
              SELECT FROM pg_stat_activity WHERE ${pid}::int = ANY(pg_blocking_pids(pg_stat_activity.pid))
            ) AS waiting`;
          return waiting;
        }).toBe(true);
        // Simulate the next lock a card move needs while reorder is waiting.
        await tx.$queryRaw`SELECT id FROM board_lists WHERE id = ${second} FOR UPDATE NOWAIT`;
      });
    } finally {
      await reorder;
    }
    expect((await reorder)?.json().lists.map((list: { id: string }) => list.id)).toEqual([second, first]);
  });

  it('creates after archiving the last list and reorders around archived positions', async () => {
    const first = await create('First');
    const second = await create('Second');
    expect(first.statusCode, first.body).toBe(200);
    expect(second.statusCode, second.body).toBe(200);
    expect((await call('DELETE', `/lists/${second.json().list.id}`)).statusCode).toBe(200);
    const replacement = await create('Replacement');
    expect(replacement.statusCode, replacement.body).toBe(200);
    const reorder = await call('POST', `/boards/${boardId}/lists/reorder`, { listIds: [replacement.json().list.id, first.json().list.id] });
    expect(reorder.statusCode, reorder.body).toBe(200);
    expect(reorder.json().lists.map((list: { id: string }) => list.id)).toEqual([replacement.json().list.id, first.json().list.id]);
    for (const list of reorder.json().lists) expect((await call('DELETE', `/lists/${list.id}`)).statusCode).toBe(200);
    const afterAllArchived = await create('After archive');
    expect(afterAllArchived.statusCode, afterAllArchived.body).toBe(200);
  });

  it('waits for the board position lock before archiving a list', async () => {
    const created = await create('Lock test');
    expect(created.statusCode, created.body).toBe(200);
    const listId = created.json().list.id;
    const prisma = new PrismaClient();
    let release!: () => void;
    let locked!: () => void;
    const lockAcquired = new Promise<void>((resolve) => { locked = resolve; });
    const unlock = new Promise<void>((resolve) => { release = resolve; });
    const holding = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(${`list-position:${boardId}`}))) acquired`;
      locked();
      await unlock;
    });
    await lockAcquired;
    const archive = call('DELETE', `/lists/${listId}`);
    try {
      const outcome = await Promise.race([archive.then(() => 'completed'), new Promise<string>((resolve) => setTimeout(() => resolve('waiting'), 500))]);
      expect(outcome).toBe('waiting');
    } finally {
      release();
      await holding;
      await archive;
      await prisma.$disconnect();
    }
    expect((await archive).statusCode).toBe(200);
  });

  it('allows only one concurrent archive of the same list', async () => {
    const created = await create('Concurrent archive');
    expect(created.statusCode, created.body).toBe(200);
    const listId = created.json().list.id;
    const results = await Promise.all([
      call('DELETE', `/lists/${listId}`),
      call('DELETE', `/lists/${listId}`),
    ]);
    expect(results.map((response) => response.statusCode).sort()).toEqual([200, 404]);
  });
});
