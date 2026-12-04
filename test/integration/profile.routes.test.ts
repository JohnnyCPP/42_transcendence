import { expect, it, onTestFinished } from 'vitest';
import { buildApp } from '../../src/app.js';

it('lets a signed-in non-friend read only the public fields of an active profile', async () => {
  const app = await buildApp();
  onTestFinished(() => app.close());
  const { sessionsService, usersRepository, usersService } = app.testContext;
  const viewer = await usersService.createUser({ username: 'profile-viewer' });
  const target = await usersService.createUser({
    username: 'public-profile', displayName: 'Public Profile', email: 'private@example.com'
  });
  await usersService.updateProfile(target.id, { bio: 'A public bio' });
  const { token } = await sessionsService.createSession({ userId: viewer.id });
  const headers = { cookie: `${process.env.SESSION_COOKIE_NAME ?? 'sid'}=${token}` };
  const url = `/api/v1/users/${target.id}/profile`;

  expect((await app.inject({ url })).statusCode).toBe(401);
  const search = await app.inject({ url: '/api/v1/users/search?q=public-profile', headers });
  expect(search.json().users).toMatchObject([{ id: target.id }]);
  const response = await app.inject({ url, headers });
  expect(response.statusCode, response.body).toBe(200);
  expect(response.json()).toEqual({ user: {
    id: target.id, username: target.username, displayName: 'Public Profile',
    avatarUrl: null, bio: 'A public bio', createdAt: target.createdAt.toISOString(), role: 'user'
  } });
  expect((await app.inject({ url: `/api/v1/users/${target.id}`, headers })).statusCode).toBe(403);
  expect((await app.inject({ url: `/api/v1/users/${target.id}/presence`, headers })).statusCode).toBe(404);

  const missing = await app.inject({ url: '/api/v1/users/missing/profile', headers });
  expect(missing.statusCode).toBe(404);
  expect(missing.json().error).toBe('USER_NOT_FOUND');
  for (const status of ['disabled', 'deleted'] as const) {
    await usersRepository.updateManaged(target.id, { status });
    const unavailable = await app.inject({ url, headers });
    expect(unavailable.statusCode).toBe(404);
    expect(unavailable.json()).toEqual(missing.json());
  }
});

it('edits only the current profile and requires recent reauthentication for email', async () => {
  const app = await buildApp();
  onTestFinished(() => app.close());
  const password = 'LocalProfileTest123!';
  const registration = await app.inject({
    method: 'POST', url: '/api/v1/register', payload: { username: 'profile-user', email: 'profile@example.com', password }
  });
  expect(registration.statusCode, registration.body).toBe(200);
  const cookie = registration.headers['set-cookie']!.toString().split(';')[0];
  const userId = registration.json().user.id;
  await app.testContext.usersService.createUser({ username: 'other-user', email: 'taken@example.com' });
  const call = (method: 'GET' | 'PATCH' | 'POST', url: string, payload?: object) =>
    app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload });
  const profileUrl = '/users/me';

  expect((await app.inject({ method: 'GET', url: '/api/v1/users/me' })).statusCode).toBe(401);
  expect((await app.inject({ method: 'PATCH', url: '/api/v1/users/me', payload: { bio: 'Hello' } })).statusCode).toBe(401);
  expect((await call('GET', profileUrl)).json().user).toMatchObject({ id: userId, email: 'profile@example.com', bio: null, avatarUrl: null });
  for (const invalid of [{}, { role: 'admin' }, { status: 'disabled' }, { username: 'new-name' },
    { avatarUrl: '/avatar.png' }, { bio: 'x'.repeat(501) }, { displayName: '' }, { email: 'invalid' }]) {
    expect((await call('PATCH', profileUrl, invalid)).statusCode).toBe(400);
  }
  const saved = await call('PATCH', profileUrl, { displayName: 'New name', bio: '  A short bio  ' });
  expect(saved.statusCode, saved.body).toBe(200);
  expect(saved.json().user).toMatchObject({ id: userId, displayName: 'New name', bio: 'A short bio', role: 'user', status: 'active' });
  expect((await call('GET', '/me')).json().user.displayName).toBe('New name');

  const blocked = await call('PATCH', profileUrl, { email: 'new@example.com', bio: 'Unsaved bio' });
  expect(blocked.statusCode).toBe(403);
  expect(blocked.json().error).toBe('REAUTHENTICATION_REQUIRED');
  expect((await call('GET', profileUrl)).json().user.bio).toBe('A short bio');
  expect((await call('POST', '/reauthenticate', { password })).statusCode).toBe(200);
  expect((await call('PATCH', profileUrl, { email: 'TAKEN@example.com' })).statusCode).toBe(409);
  const updated = await call('PATCH', profileUrl, { email: 'New@example.com' });
  expect(updated.statusCode, updated.body).toBe(200);
  expect(updated.json().user).toMatchObject({ email: 'new@example.com', bio: 'A short bio' });
  expect((await call('PATCH', profileUrl, { email: null })).statusCode).toBe(400);
  expect((await call('PATCH', profileUrl, { bio: null })).statusCode).toBe(200);
  expect((await call('GET', profileUrl)).json().user).toMatchObject({ email: 'new@example.com', bio: null, displayName: 'New name' });
});
