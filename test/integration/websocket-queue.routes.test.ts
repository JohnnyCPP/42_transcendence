import { expect, it, onTestFinished, vi } from 'vitest';
import { buildApp } from '../../src/app.js';
import { MAX_PENDING_MESSAGES } from '../../src/ws/registerWebSocket.js';

async function setup() {
  const app = await buildApp();
  await app.ready();
  const user = await app.testContext.usersService.createUser({ username: 'queue-user' });
  const { token } = await app.testContext.sessionsService.createSession({ userId: user.id });
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  const lookup = vi.spyOn(app.testContext.boardsService, 'getByBoardIdAndUserId')
    .mockImplementation(async () => { await blocked; throw new Error('test'); });
  const subscribe = vi.spyOn(app.testContext.presence, 'subscribe');
  const ws = await app.injectWS('/ws', { headers: { cookie: `${process.env.SESSION_COOKIE_NAME ?? 'sid'}=${token}` } });
  ws.on('error', () => {});
  const closed = new Promise<number>((resolve) => ws.once('close', (code) => resolve(code)));
  ws.send(JSON.stringify({ type: 'subscribe:board', boardId: 'test' }));
  await vi.waitFor(() => expect(lookup).toHaveBeenCalled());
  onTestFinished(async () => { release(); ws.terminate(); await app.close(); });
  return { app, ws, closed, release, subscribe };
}

it('does not subscribe a socket after it closes with a message waiting', async () => {
  const { app, ws, closed, release, subscribe } = await setup();
  ws.send(JSON.stringify({ type: 'subscribe:friends' }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  ws.terminate();
  await closed;
  release();
  await vi.waitFor(() => expect(app.testContext.boardRooms.sockets.size).toBe(0));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(subscribe).not.toHaveBeenCalled();
});

it('closes a connection when its pending message limit is exceeded', async () => {
  const { ws, closed, release, subscribe } = await setup();
  for (let i = 0; i < MAX_PENDING_MESSAGES; i++) ws.send(JSON.stringify({ type: 'subscribe:friends' }));
  expect(await closed).toBe(1008);
  release();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(subscribe).not.toHaveBeenCalled();
});
