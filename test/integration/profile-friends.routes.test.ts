import { expect, it, onTestFinished, vi } from 'vitest';
import { buildApp } from '../../src/app.js';

it('lists accepted friends of an active profile without exposing other users’ presence', async () => {
  const app = await buildApp();
  onTestFinished(() => app.close());
  const { usersService, usersRepository, sessionsService, friendsService, presence } = app.testContext;
  const owner = await usersService.createUser({ username: 'profile-owner' });
  const viewer = await usersService.createUser({ username: 'profile-viewer' });
  const mutual = await usersService.createUser({ username: 'mutual-friend' });
  const privateFriend = await usersService.createUser({ username: 'private-friend' });
  const pending = await usersService.createUser({ username: 'pending-friend' });
  const disabled = await usersService.createUser({ username: 'disabled-friend' });
  const cookie = async (id: string) => `${process.env.SESSION_COOKIE_NAME ?? 'sid'}=${(await sessionsService.createSession({ userId: id })).token}`;
  const ownerCookie = await cookie(owner.id);
  const viewerCookie = await cookie(viewer.id);
  const strangerCookie = await cookie(pending.id);
  const addFriend = async (sender: string, recipient: string) => {
    const request = await friendsService.sendRequest(sender, recipient);
    await friendsService.resolveRequest(request.id, recipient, 'accept');
  };
  await addFriend(owner.id, viewer.id);
  await addFriend(owner.id, mutual.id);
  await addFriend(owner.id, privateFriend.id);
  await addFriend(owner.id, disabled.id);
  await addFriend(viewer.id, mutual.id);
  await friendsService.sendRequest(owner.id, pending.id);
  await usersRepository.updateManaged(disabled.id, { status: 'disabled' });
  vi.spyOn(presence, 'isOnline').mockImplementation((id) => id === mutual.id || id === privateFriend.id);

  const get = (id: string, actor?: string) => app.inject({
    method: 'GET', url: `/api/v1/users/${id}/friends`, ...(actor ? { headers: { cookie: actor } } : {})
  });
  expect((await get(owner.id)).statusCode).toBe(401);
  expect((await get('missing', viewerCookie)).statusCode).toBe(404);
  expect((await get(disabled.id, viewerCookie)).statusCode).toBe(404);
  const result = await get(owner.id, viewerCookie);
  expect(result.statusCode, result.body).toBe(200);
  expect(result.json().friends).toEqual(expect.arrayContaining([
    { id: mutual.id, username: mutual.username, displayName: null, avatarUrl: null, onlineStatus: 'online' },
    { id: privateFriend.id, username: privateFriend.username, displayName: null, avatarUrl: null, onlineStatus: null },
    { id: viewer.id, username: viewer.username, displayName: null, avatarUrl: null, onlineStatus: 'offline' }
  ]));
  expect(result.json().friends).toHaveLength(3);
  const strangerView = await get(owner.id, strangerCookie);
  expect(strangerView.statusCode).toBe(200);
  expect(strangerView.json().friends).toContainEqual(expect.objectContaining({ id: mutual.id, onlineStatus: null }));
  const own = await get(owner.id, ownerCookie);
  expect(own.json().friends).toContainEqual(expect.objectContaining({ id: privateFriend.id, onlineStatus: 'online' }));
  expect((await get(pending.id, viewerCookie)).json().friends).toEqual([]);
});
