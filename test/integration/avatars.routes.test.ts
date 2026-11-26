import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished, vi } from 'vitest';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9FEAAAAASUVORK5CYII=', 'base64');
const boundary = 'avatar-integration-test';
const avatarPath = '/api/v1/users/me/avatar';

function multipart(...parts: { filename: string; type: string; bytes: Buffer }[]) {
  const payload = Buffer.concat([
    ...parts.flatMap(({ filename, type, bytes }) => [
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="avatar"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`),
      bytes,
      Buffer.from('\r\n')
    ]),
    Buffer.from(`--${boundary}--\r\n`)
  ]);
  return { payload, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

it('validates uploads, serves the stored image and cleans up on replacement and deletion', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'taskflow-avatars-'));
  vi.stubEnv('UPLOADS_DIR', directory);
  const { buildApp } = await import('../../src/app.js');
  const app = await buildApp();
  onTestFinished(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  const user = await app.testContext.usersService.createUser({ username: 'avatar-owner' });
  const session = await app.testContext.sessionsService.createSession({ userId: user.id });
  const cookie = `${process.env.SESSION_COOKIE_NAME ?? 'sid'}=${session.token}`;
  const valid = { filename: 'original-name.PNG', type: 'image/png', bytes: png };
  const upload = (...parts: Parameters<typeof multipart>) => {
    const input = multipart(...parts);
    return app.inject({ method: 'POST', url: avatarPath, payload: input.payload,
      headers: { ...input.headers, cookie } });
  };
  expect((await app.inject({ method: 'POST', url: avatarPath, ...multipart(valid) })).statusCode).toBe(401);
  expect((await upload({ ...valid, filename: 'mismatch.jpg' })).statusCode).toBe(400);
  expect((await upload({ ...valid, type: 'image/webp' })).statusCode).toBe(400);
  expect((await upload({ ...valid, bytes: Buffer.from('not an image') })).statusCode).toBe(400);
  expect((await upload(valid, valid)).statusCode).toBe(400);
  expect((await upload({ ...valid, bytes: Buffer.alloc(2 * 1024 * 1024 + 1) })).statusCode).toBe(413);

  const first = await upload(valid);
  expect(first.statusCode, first.body).toBe(201);
  const firstUrl = first.json().avatarUrl;
  expect(firstUrl).toMatch(/^\/api\/v1\/avatars\/[a-f0-9-]{36}\.png$/);
  const image = await app.inject({ method: 'GET', url: firstUrl });
  expect(image.headers['content-type']).toBe('image/png');
  expect(image.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(image.rawPayload).toEqual(png);

  const replacement = await upload(valid);
  expect(replacement.statusCode, replacement.body).toBe(201);
  const newUrl = replacement.json().avatarUrl;
  expect(newUrl).not.toBe(firstUrl);
  expect((await app.inject({ method: 'GET', url: firstUrl })).statusCode).toBe(404);
  expect((await app.inject({ method: 'GET', url: '/api/v1/users/me', headers: { cookie } })).json().user.avatarUrl).toBe(newUrl);
  expect((await app.inject({ method: 'DELETE', url: avatarPath, headers: { cookie } })).statusCode).toBe(204);
  expect((await app.inject({ method: 'GET', url: newUrl })).statusCode).toBe(404);
  expect((await app.inject({ method: 'GET', url: '/api/v1/users/me', headers: { cookie } })).json().user.avatarUrl).toBeNull();
  expect(await readdir(join(directory, 'avatars'))).toEqual([]);
});
