import { expect, it, onTestFinished } from 'vitest';
import { buildApp } from '../../src/app.js';

it('enforces the same password policy at registration and password change', async () => {
  const app = await buildApp();
  onTestFinished(() => app.close());
  const register = (password: string, username = 'password-user') => app.inject({
    method: 'POST', url: '/api/v1/register', payload: { username, email: `${username}@example.com`, password }
  });
  const invalid = ['Abcdef1', 'abcdefgh1', 'Abcdefgh', `A1${'x'.repeat(127)}`];
  for (const password of invalid) expect((await register(password)).statusCode).toBe(400);

  const registration = await register('Abcdefg1');
  expect(registration.statusCode, registration.body).toBe(200);
  expect((await register(`A1${'x'.repeat(126)}`, 'long-password-user')).statusCode).toBe(200);
  const cookie = registration.headers['set-cookie']!.toString().split(';')[0];
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url: `/api/v1/${url}`, headers: { cookie }, payload });
  expect((await post('reauthenticate', { password: 'Abcdefg1' })).statusCode).toBe(200);
  for (const newPassword of invalid) expect((await post('change-password', { newPassword })).statusCode).toBe(400);
  expect((await post('change-password', { newPassword: 'Newpass1' })).statusCode).toBe(200);
  expect((await app.inject({ method: 'POST', url: '/api/v1/login', payload: { email: 'password-user@example.com', password: 'Newpass1' } })).statusCode).toBe(200);
});
