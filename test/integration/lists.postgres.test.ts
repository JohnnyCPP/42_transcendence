import { afterAll, beforeAll, describe, expect, it } from 'vitest';

if (!process.env.DATABASE_URL?.match(/^postgresql:\/\/local_cards:local_cards_only@127\.0\.0\.1:\d+\/local_cards$/))
  throw new Error('Run this test only through npm run test:cards:integration');
const { buildApp } = await import('../../src/app.js');

describe('list positions with archived lists in PostgreSQL', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let cookie: string;
  let boardId: string;
  const call = (method: 'GET' | 'POST' | 'DELETE', path: string, payload?: object) =>
    app.inject({ method, url: `/api/v1${path}`, headers: { cookie }, ...(payload ? { payload } : {}) });
  const create = (name: string) => call('POST', `/boards/${boardId}/lists`, { name });

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    const user = await app.inject({ method: 'POST', url: '/api/v1/register', payload: { username: 'lists-owner', password: 'local test password 123' } });
    expect(user.statusCode, user.body).toBe(200);
    cookie = user.headers['set-cookie']!.toString().split(';')[0];
    const org = await call('POST', '/organizations', { name: 'List test' });
    expect(org.statusCode, org.body).toBe(201);
    const board = await call('POST', `/organizations/${org.json().organization.id}/boards`, { name: 'Board' });
    expect(board.statusCode, board.body).toBe(200);
    boardId = board.json().board.id;
  });
  afterAll(async () => { await app.close(); });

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
});
