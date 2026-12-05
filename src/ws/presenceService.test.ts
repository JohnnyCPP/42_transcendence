import { afterEach, expect, it, vi } from 'vitest';
import { PresenceService } from './presenceService.js';
import { InMemoryFriendsRepository } from '../modules/friends/friends.repository.js';
import { InMemoryUsersRepository } from '../modules/users/users.repository.js';
import type { AuthenticatedSocket } from './types.js';

afterEach(() => vi.useRealTimers());

it('tracks multiple sockets, grants a reconnect grace period, and notifies only friends', async () => {
  vi.useFakeTimers();
  const friends = new InMemoryFriendsRepository();
  const users = new InMemoryUsersRepository();
  const alice = await users.create({ username: 'alice' });
  const bob = await users.create({ username: 'bob' });
  const stranger = await users.create({ username: 'stranger' });
  const pair = [alice.id, bob.id].sort();
  await friends.createRequest({ id: 'request', userAId: pair[0], userBId: pair[1], requestedById: alice.id });
  await friends.resolveRequest('request', bob.id, 'accept');
  const service = new PresenceService(friends, users, (error) => { throw error; }, 10_000);
  const socket = (user: typeof alice) => ({ user, sessionId: user.id, OPEN: 1, readyState: 1, send: vi.fn() }) as unknown as AuthenticatedSocket;
  const a = socket(alice), b = socket(bob), s = socket(stranger), a2 = socket(alice);
  service.connect(b); service.subscribe(b); service.connect(s); service.subscribe(s);
  await vi.waitFor(() => expect(service.isOnline(bob.id)).toBe(true));
  service.connect(a);
  await vi.waitFor(() => expect(b.send).toHaveBeenCalledWith(expect.stringContaining('"status":"online"')));
  expect(s.send).not.toHaveBeenCalled();
  expect(await users.getLastSeenAt(alice.id)).not.toBeNull();
  vi.mocked(b.send).mockClear();
  service.connect(a2);
  service.disconnect(a);
  await vi.advanceTimersByTimeAsync(11_000);
  expect(service.isOnline(alice.id)).toBe(true);
  expect(b.send).not.toHaveBeenCalled();
  service.disconnect(a2);
  await vi.advanceTimersByTimeAsync(9_000);
  service.connect(a);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(service.isOnline(alice.id)).toBe(true);
  expect(b.send).not.toHaveBeenCalled();
  service.disconnect(a);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(service.isOnline(alice.id)).toBe(false);
  expect(b.send).toHaveBeenCalledWith(expect.stringContaining('"status":"offline"'));
  await friends.removeFriend({ userAId: pair[0], userBId: pair[1] });
  vi.mocked(b.send).mockClear();
  service.connect(a);
  await vi.advanceTimersByTimeAsync(1);
  expect(b.send).not.toHaveBeenCalled();
  service.shutdown();
});

it('sends a profile change (name or photo) only to the friends that are connected', async () => {
  const friends = new InMemoryFriendsRepository();
  const users = new InMemoryUsersRepository();
  const alice = await users.create({ username: 'alice' });
  const bob = await users.create({ username: 'bob' });
  const stranger = await users.create({ username: 'stranger' });
  const pair = [alice.id, bob.id].sort();
  await friends.createRequest({ id: 'request', userAId: pair[0], userBId: pair[1], requestedById: alice.id });
  await friends.resolveRequest('request', bob.id, 'accept');
  const service = new PresenceService(friends, users, (error) => { throw error; }, 10_000);
  const socket = (user: typeof alice) => ({ user, sessionId: user.id, OPEN: 1, readyState: 1, send: vi.fn() }) as unknown as AuthenticatedSocket;
  const b = socket(bob), s = socket(stranger);
  service.connect(b); service.subscribe(b); service.connect(s); service.subscribe(s);
  await vi.waitFor(() => expect(service.isOnline(bob.id)).toBe(true));
  vi.mocked(b.send).mockClear();
  vi.mocked(s.send).mockClear();

  service.profileChanged({ id: alice.id, username: 'alice', displayName: 'Alice', avatarUrl: '/api/v1/avatars/new.png' });

  await vi.waitFor(() => expect(b.send).toHaveBeenCalledTimes(1));
  const message = JSON.parse(vi.mocked(b.send).mock.calls[0][0] as string);
  expect(message).toEqual({ type: 'friend:profile', user: { id: alice.id, username: 'alice', displayName: 'Alice', avatarUrl: '/api/v1/avatars/new.png' } });
  expect(s.send).not.toHaveBeenCalled();
  service.shutdown();
});
