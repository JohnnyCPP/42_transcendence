import {
	deleteAvatarDocs,
	replaceAvatarDocs,
	getAvatarDocs
} from "./avatars.types.js";
import multipart from '@fastify/multipart';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import type { FastifyBaseLogger, FastifyInstance, FastifyRequest } from 'fastify';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/errors/AppError.js';
import { badRequest, notFound } from '../../shared/errors/httpErrors.js';
import { requireAuth } from '../authorization/requireAuth.js';
import type { SessionsService } from '../sessions/sessions.service.js';
import type { UsersService } from './users.service.js';

const avatarUrlPrefix = '/api/v1/avatars/';
const storedFilename = /^[a-f0-9-]{36}\.(png|jpg|webp)$/;
const maxAvatarBytes = 2 * 1024 * 1024;
const contentTypes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' } as const;

function imageExtension(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return '.png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return '.jpg';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  return null;
}

async function readAvatar(request: FastifyRequest) {
  let image: { bytes: Buffer; extension: keyof typeof contentTypes } | undefined;
  try {
    for await (const part of request.parts({
      limits: { fileSize: maxAvatarBytes + 1, files: 1, fields: 0, parts: 2 }
    })) {
      if (part.type !== 'file' || part.fieldname !== 'avatar' || image) {
        throw badRequest('Send one image in the avatar field', 'INVALID_AVATAR_UPLOAD');
      }
      const bytes = await part.toBuffer();
      if (bytes.length > maxAvatarBytes) {
        throw new AppError('Avatar must be at most 2 MiB', 413, 'AVATAR_TOO_LARGE');
      }
      const extension = imageExtension(bytes);
      const originalExtension = extname(part.filename).toLowerCase();
      if (!extension || part.mimetype !== contentTypes[extension] ||
        (originalExtension !== extension && !(extension === '.jpg' && originalExtension === '.jpeg'))) {
        throw badRequest('Avatar must be a PNG, JPEG, or WebP image with a matching extension', 'INVALID_AVATAR_IMAGE');
      }
      image = { bytes, extension };
    }
  } catch (error) {
    const errors = request.server.multipartErrors;
    if (error instanceof errors.RequestFileTooLargeError) {
      throw new AppError('Avatar must be at most 2 MiB', 413, 'AVATAR_TOO_LARGE');
    }
    if (error instanceof AppError) throw error;
    // The multipart parser also reports malformed framing and exceeded part counts here.
    throw badRequest('Send one image in the avatar field as multipart/form-data', 'INVALID_AVATAR_UPLOAD');
  }
  if (!image) throw badRequest('Send one image in the avatar field', 'INVALID_AVATAR_UPLOAD');
  return image;
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

export async function registerAvatarRoutes(
  app: FastifyInstance,
  sessionsService: SessionsService,
  usersService: UsersService
) {
  await app.register(multipart);
  const directory = resolve(env.UPLOADS_DIR, 'avatars');
  const auth = requireAuth(sessionsService);

  async function discard(url: string | null, log: FastifyBaseLogger) {
    if (!url?.startsWith(avatarUrlPrefix)) return;
    const filename = url.slice(avatarUrlPrefix.length);
    if (!storedFilename.test(filename)) return;
    try {
      await unlink(join(directory, filename));
    } catch (error) {
      if (!isMissing(error)) log.warn({ err: error, filename }, 'Could not remove an unused avatar');
    }
  }

  app.post('/api/v1/users/me/avatar', { onRequest: auth,
			schema: {
					tags: replaceAvatarDocs.tags,
					summary: replaceAvatarDocs.summary,
					description: replaceAvatarDocs.description,
					response: replaceAvatarDocs.response,
					security: []
			}
  }, async (request, reply) => {
    const { id, avatarUrl: previousUrl } = request.currentUser!;
    const { bytes, extension } = await readAvatar(request);
    const filename = randomUUID() + extension;
    const avatarUrl = avatarUrlPrefix + filename;
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, filename), bytes, { flag: 'wx' });
    try {
      await usersService.replaceAvatar(id, previousUrl, avatarUrl);
    } catch (error) {
      await discard(avatarUrl, request.log);
      throw error;
    }
    await discard(previousUrl, request.log);
    return reply.code(201).send({ avatarUrl });
  });

  app.delete('/api/v1/users/me/avatar', { preHandler: auth,
			schema: {
					tags: deleteAvatarDocs.tags,
					summary: deleteAvatarDocs.summary,
					description: deleteAvatarDocs.description,
					response: deleteAvatarDocs.response,
					security: []
			}
  }, async (request, reply) => {
    const { id, avatarUrl } = request.currentUser!;
    if (avatarUrl !== null) {
      await usersService.replaceAvatar(id, avatarUrl, null);
      await discard(avatarUrl, request.log);
    }
    return reply.code(204).send();
  });

  app.get<{ Params: { filename: string } }>(avatarUrlPrefix + ':filename', {
			schema: {
					tags: getAvatarDocs.tags,
					summary: getAvatarDocs.summary,
					description: getAvatarDocs.description,
					querystring: getAvatarDocs.querystring,
					response: getAvatarDocs.response,
					security: []
			}
  }, async (request, reply) => {
    const { filename } = request.params;
    if (!storedFilename.test(filename)) throw notFound('Avatar not found', 'AVATAR_NOT_FOUND');
    const type = contentTypes[extname(filename) as keyof typeof contentTypes];
    try {
      const image = await readFile(join(directory, filename));
      return reply.type(type)
        .header('Cache-Control', 'public, max-age=31536000, immutable')
        .header('X-Content-Type-Options', 'nosniff')
        .send(image);
    } catch (error) {
      if (isMissing(error)) throw notFound('Avatar not found', 'AVATAR_NOT_FOUND');
      throw error;
    }
  });
}
