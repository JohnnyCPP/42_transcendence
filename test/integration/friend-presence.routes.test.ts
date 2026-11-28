import { expect, it, onTestFinished } from 'vitest';
import type WebSocket from 'ws';
import { buildApp } from '../../src/app.js';

it('sends friend presence snapshots and updates, and protects the fallback endpoint', async () => {
  const app = await buildApp();
  await app.ready();
  const sockets: WebSocket[] = [];
  onTestFinished(async () => { sockets.forEach((socket) => socket.terminate()); await app.close(); });
  const { usersService, sessionsService, friendsService } = app.testContext;
  const alice = await usersService.createUser({ username: 'presence-alice' });
  const bob = await usersService.createUser({ username: 'presence-bob' });
  const stranger = await usersService.createUser({ username: 'presence-stranger' });
  const cookie = async (id: string) => `${process.env.SESSION_COOKIE_NAME ?? 'sid'}=${(await sessionsService.createSession({ userId: id })).token}`;
  const aliceCookie = await cookie(alice.id), bobCookie = await cookie(bob.id), strangerCookie = await cookie(stranger.id);
  const request = await friendsService.sendRequest(alice.id, bob.id);
  await friendsService.resolveRequest(request.id, bob.id, 'accept');
  const inbox: Array<{ type: string; userId?: string; status?: string; users?: Array<{ id: string; status: string }> }> = [];
  const aliceSocket = await app.injectWS('/ws', { headers: { cookie: aliceCookie } }, {
    onInit(socket) { socket.on('message', (data) => inbox.push(JSON.parse(data.toString()))); }
  });
  sockets.push(aliceSocket);
  aliceSocket.send(JSON.stringify({ type: 'subscribe:friends' }));
  await viWait(() => expect(inbox.some((m) => m.type === 'friends:presence:state' && m.users?.some((u) => u.id === bob.id && u.status === 'offline'))).toBe(true));
  const bobSocket = await app.injectWS('/ws', { headers: { cookie: bobCookie } });
  sockets.push(bobSocket);
  await viWait(() => expect(inbox.some((m) => m.type === 'friend:presence' && m.userId === bob.id && m.status === 'online')).toBe(true));
  const get = (actor: string) => app.inject({ method: 'GET', url: `/api/v1/users/${bob.id}/presence`, headers: { cookie: actor } });
  const result = await get(aliceCookie);
  expect(result.statusCode).toBe(200);
  expect(result.json()).toMatchObject({ status: 'online', lastSeenAt: expect.any(String) });
  expect((await get(strangerCookie)).statusCode).toBe(404);
  await friendsService.removeFriend(alice.id, bob.id);
  expect((await get(aliceCookie)).statusCode).toBe(404);
});

// Keep event delivery asynchronous, as it is over a real WebSocket.
async function viWait(assertion: () => void): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try { assertion(); return; } catch (error) {
      if (attempt === 99) throw error;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
}
