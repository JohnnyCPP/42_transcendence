import { expect, it, onTestFinished } from 'vitest';
import { buildApp } from '../../src/app.js';

it('searches public users and manages friendships only for their participants', async () => {
  const app = await buildApp();
  onTestFinished(() => app.close());

  async function register(username: string) {
    const response = await app.inject({
      method: 'POST', url: '/api/v1/register',
      payload: { username, password: 'LocalFriendsTest123!', email: `${username}@example.com` }
    });
    expect(response.statusCode, response.body).toBe(200);
    const cookie = response.headers['set-cookie']!.toString().split(';')[0];
    const id: string = response.json().user.id;
    return { id, cookie };
  }

  const alice = await register('friend-alice');
  const bob = await register('friend-bob');
  const carol = await register('friend-carol');
  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, actor?: { cookie: string }, payload?: object) =>
    app.inject({ method, url: `/api/v1${path}`, headers: actor ? { cookie: actor.cookie } : undefined, payload });
  const send = (actor: { cookie: string }, userId: string) =>
    call('POST', '/friends/requests', actor, { userId });
  const incoming = async (actor: { cookie: string }) => (await call('GET', '/friends/requests', actor)).json().requests;
  const outgoing = async (actor: { cookie: string }) => {
    const response = await call('GET', '/friends/requests/outgoing', actor);
    expect(response.statusCode, response.body).toBe(200);
    return response.json().requests;
  };
  const friends = async (actor: { cookie: string }) => (await call('GET', '/friends', actor)).json().friends;

  expect((await call('PATCH', '/users/me', bob, { displayName: 'Bobby 100%' })).statusCode).toBe(200);
  const searchByName = await call('GET', '/users/search?q=bOBBy', alice);
  expect(searchByName.statusCode, searchByName.body).toBe(200);
  const bobSummary = { id: bob.id, username: 'friend-bob', displayName: 'Bobby 100%', avatarUrl: null };
  expect(searchByName.json().users).toEqual([bobSummary]);
  expect((await call('GET', '/users/search?q=%25', alice)).json().users).toEqual([bobSummary]);
  const page = (await call('GET', '/users/search?q=FRIEND&limit=1&offset=1', alice)).json();
  expect(page.users.map((user: { id: string }) => user.id)).toEqual([carol.id]);
  expect(page.pagination).toMatchObject({ limit: 1, offset: 1, total: 2, hasMore: false });
  expect((await call('GET', '/users/search?q=%20', alice)).statusCode).toBe(400);

  expect((await send(alice, alice.id)).statusCode).toBe(400);
  expect((await send(alice, 'missing-user')).statusCode).toBe(404);
  const crossed = await Promise.all([send(alice, bob.id), send(bob, alice.id)]);
  expect(crossed.map((response) => response.statusCode).sort()).toEqual([201, 409]);
  expect(crossed.find((response) => response.statusCode === 409)?.json().error).toBe('FRIEND_REQUEST_PENDING');
  const pending = crossed.find((response) => response.statusCode === 201)!.json().request;
  expect(pending.userAId < pending.userBId).toBe(true);
  expect(pending.status).toBe('pending');
  const sender = pending.requestedById === alice.id ? alice : bob;
  const recipient = sender === alice ? bob : alice;
  const requestPath = `/friends/requests/${pending.id}`;

  expect(await incoming(sender)).toEqual([]);
  expect(await outgoing(sender)).toEqual([{
    id: pending.id, createdAt: pending.createdAt,
    recipient: recipient === bob ? bobSummary : { id: alice.id, username: 'friend-alice', displayName: null, avatarUrl: null }
  }]);
  expect(await outgoing(recipient)).toEqual([]);
  expect(await outgoing(carol)).toEqual([]);
  expect(await incoming(recipient)).toEqual([{
    id: pending.id, createdAt: pending.createdAt,
    requestedBy: sender === bob ? bobSummary : { id: alice.id, username: 'friend-alice', displayName: null, avatarUrl: null }
  }]);
  expect((await call('POST', `${requestPath}/accept`, sender)).statusCode).toBe(404);
  expect((await call('POST', `${requestPath}/decline`, carol)).statusCode).toBe(404);
  expect((await call('DELETE', `/friends/${sender.id}`, recipient)).statusCode).toBe(404);
  expect(await friends(recipient)).toEqual([]);

  expect((await call('POST', `${requestPath}/decline`, recipient)).statusCode).toBe(200);
  expect(await incoming(recipient)).toEqual([]);
  expect(await outgoing(sender)).toEqual([]);
  expect((await call('POST', `${requestPath}/accept`, recipient)).statusCode).toBe(404);
  const next = await send(alice, bob.id);
  expect(next.statusCode, next.body).toBe(201);
  expect(await outgoing(alice)).toMatchObject([{ id: next.json().request.id, recipient: bobSummary }]);
  const acceptPath = `/friends/requests/${next.json().request.id}/accept`;
  expect((await call('POST', acceptPath, bob)).statusCode).toBe(200);
  expect(await outgoing(alice)).toEqual([]);
  expect(await friends(alice)).toEqual([{ ...bobSummary, onlineStatus: 'offline' }]);
  const presence = await call('GET', `/users/${bob.id}/presence`, alice);
  expect(presence.statusCode).toBe(200);
  expect(presence.json()).toEqual({ status: 'offline', lastSeenAt: null });
  expect((await call('GET', `/users/${bob.id}/presence`, carol)).statusCode).toBe(404);
  expect((await call('GET', `/users/${bob.id}/presence`)).statusCode).toBe(401);
  expect(await friends(bob)).toMatchObject([{ id: alice.id }]);
  const duplicateFriend = await send(bob, alice.id);
  expect(duplicateFriend.statusCode).toBe(409);
  expect(duplicateFriend.json().error).toBe('ALREADY_FRIENDS');
  expect((await call('DELETE', `/friends/${alice.id}`, carol)).statusCode).toBe(404);
  expect((await call('DELETE', `/friends/${alice.id}`, bob)).statusCode).toBe(200);
  expect(await friends(alice)).toEqual([]);
  expect(await friends(bob)).toEqual([]);

  for (const [method, path, payload] of [
    ['GET', '/users/search?q=bob'],
    ['POST', '/friends/requests', { userId: bob.id }],
    ['GET', '/friends/requests'],
    ['GET', '/friends/requests/outgoing'],
    ['POST', acceptPath],
    ['POST', `${requestPath}/decline`],
    ['GET', '/friends'],
    ['DELETE', `/friends/${bob.id}`]
  ] as const) {
    expect((await call(method, path, undefined, payload)).statusCode, `${method} ${path}`).toBe(401);
  }
});
