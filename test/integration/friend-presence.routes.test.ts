import { expect, it, onTestFinished, vi } from 'vitest';
import type WebSocket from 'ws';
import { buildApp } from '../../src/app.js';

it('notifies only the recipient’s authenticated sockets after creating a friend request', async () => {
  const app = await buildApp();
  await app.ready();
  const sockets: WebSocket[] = [];
  onTestFinished(async () => { sockets.forEach((socket) => socket.terminate()); await app.close(); });
  const { usersService, sessionsService } = app.testContext;

  async function connect(username: string) {
    const user = await usersService.createUser({ username });
    const { token } = await sessionsService.createSession({ userId: user.id });
    const cookie = `${process.env.SESSION_COOKIE_NAME ?? 'sid'}=${token}`;
    const inbox: Array<{ type: string }> = [];
    const socket = await app.injectWS('/ws', { headers: { cookie } }, {
      onInit(client) { client.on('message', (data) => inbox.push(JSON.parse(data.toString()))); }
    });
    sockets.push(socket);
    await vi.waitFor(() => expect(inbox).toContainEqual(expect.objectContaining({ type: 'ready' })));
    return { user, cookie, socket, inbox };
  }

  const sender = await connect('request-sender');
  const recipient = await connect('request-recipient');
  const stranger = await connect('request-stranger');
  const secondInbox: Array<{ type: string }> = [];
  const secondSocket = await app.injectWS('/ws', { headers: { cookie: recipient.cookie } }, {
    onInit(client) { client.on('message', (data) => secondInbox.push(JSON.parse(data.toString()))); }
  });
  sockets.push(secondSocket);
  await vi.waitFor(() => expect(secondInbox).toContainEqual(expect.objectContaining({ type: 'ready' })));

  const send = () => app.inject({
    method: 'POST', url: '/api/v1/friends/requests',
    headers: { cookie: sender.cookie }, payload: { userId: recipient.user.id }
  });
  const response = await send();
  expect(response.statusCode, response.body).toBe(201);
  const event = { type: 'friends:request', requestId: response.json().request.id, senderId: sender.user.id };
  expect((await send()).statusCode).toBe(409);

  // An error reply on each connection marks the end of earlier queued notifications.
  for (const socket of sockets) socket.send('{"type":"unknown-test-message"}');
  for (const inbox of [sender.inbox, recipient.inbox, stranger.inbox, secondInbox]) {
    await vi.waitFor(() => expect(inbox).toContainEqual(expect.objectContaining({ type: 'error' })));
  }
  const notifications = (inbox: Array<{ type: string }>) => inbox.filter(({ type }) => type === 'friends:request');
  expect(notifications(recipient.inbox)).toEqual([event]);
  expect(notifications(secondInbox)).toEqual([event]);
  expect(notifications(sender.inbox)).toEqual([]);
  expect(notifications(stranger.inbox)).toEqual([]);

  const pending = await app.inject({
    method: 'GET', url: '/api/v1/friends/requests', headers: { cookie: recipient.cookie }
  });
  expect(pending.statusCode, pending.body).toBe(200);
  expect(pending.json().requests).toMatchObject([{ id: event.requestId, requestedBy: { id: sender.user.id } }]);
  const accepted = await app.inject({
    method: 'POST', url: `/api/v1/friends/requests/${event.requestId}/accept`, headers: { cookie: recipient.cookie }
  });
  expect(accepted.statusCode).toBe(200);
  await vi.waitFor(() => expect(sender.inbox).toContainEqual({ type: 'friends:changed' }));
  await vi.waitFor(() => expect(recipient.inbox).toContainEqual({ type: 'friends:changed' }));
  expect(stranger.inbox).not.toContainEqual({ type: 'friends:changed' });
});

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
