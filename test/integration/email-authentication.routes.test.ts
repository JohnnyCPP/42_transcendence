import { expect, it, onTestFinished } from 'vitest';
import { buildApp } from '../../src/app.js';

it('requires email for registration and login', async () => {
  const app = await buildApp();
  onTestFinished(() => app.close());
  const password = 'LocalEmailPassword123!';
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url: `/api/v1/${url}`, payload });

  expect((await post('register', { username: 'email-user', password })).statusCode).toBe(400);
  expect((await post('register', { username: 'email-user', email: 'invalid', password })).statusCode).toBe(400);
  const registered = await post('register', { username: 'email-user', email: 'Email-User@Example.com', password });
  expect(registered.statusCode, registered.body).toBe(200);
  expect((await post('login', { email: 'EMAIL-USER@example.com', password })).statusCode).toBe(200);
  expect((await post('login', { email: 'email-user@example.com', password: 'wrong-password' })).statusCode).toBe(401);
  expect((await post('login', { username: 'email-user', password })).statusCode).toBe(400);

  const id = registered.json().user.id;
  await app.testContext.usersRepository.updateManaged(id, { email: null });
  expect((await post('login', { username: 'email-user', password })).statusCode).toBe(400);
  await app.testContext.usersRepository.updateManaged(id, { email: 'restored@example.com' });
  expect((await post('login', { username: 'email-user', password })).statusCode).toBe(400);
  expect((await post('login', { email: 'restored@example.com', password })).statusCode).toBe(200);
});
