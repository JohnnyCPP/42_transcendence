import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requireAuth } from '../authorization/requireAuth.js';
import type { SessionsService } from '../sessions/sessions.service.js';
import { publicUserSchema, userErrorSchema } from '../users/users.types.js';
import type { FriendsService } from './friends.service.js';

const id = z.string().min(1);
const requestParams = z.object({ id });
const friendParams = z.object({ userId: id });
const okResponse = z.object({ ok: z.literal(true) });
const commonSchema = { tags: ['Friends'], security: [] };
const errors = { 400: userErrorSchema, 401: userErrorSchema, 404: userErrorSchema };

export async function registerFriendRoutes(app: FastifyInstance, sessions: SessionsService, friends: FriendsService) {
  const api = app.withTypeProvider<ZodTypeProvider>();
  const preHandler = requireAuth(sessions);

  api.post('/api/v1/friends/requests', {
    preHandler,
    schema: {
      ...commonSchema,
      summary: 'Send a friend request',
      body: z.strictObject({ userId: id }),
      response: {
        201: z.object({ request: z.object({
          id, userAId: id, userBId: id, requestedById: id,
          status: z.literal('pending'), createdAt: z.date(), updatedAt: z.date()
        }) }),
        ...errors,
        409: userErrorSchema
      }
    }
  }, async (request, reply) => {
    const result = await friends.sendRequest(request.currentUser!.id, request.body.userId);
    return reply.code(201).send({ request: result });
  });

  api.get('/api/v1/friends/requests', {
    preHandler,
    schema: {
      ...commonSchema,
      summary: 'List incoming pending friend requests',
      response: {
        200: z.object({ requests: z.array(z.object({ id, createdAt: z.date(), requestedBy: publicUserSchema })) }),
        401: userErrorSchema
      }
    }
  }, async (request) => ({ requests: await friends.listRequests(request.currentUser!.id) }));

  api.get('/api/v1/friends/requests/outgoing', {
    preHandler,
    schema: {
      ...commonSchema,
      summary: 'List outgoing pending friend requests',
      response: {
        200: z.object({ requests: z.array(z.object({ id, createdAt: z.date(), recipient: publicUserSchema })) }),
        401: userErrorSchema
      }
    }
  }, async (request) => ({ requests: await friends.listOutgoingRequests(request.currentUser!.id) }));

  for (const action of ['accept', 'decline'] as const) {
    api.post(`/api/v1/friends/requests/:id/${action}`, {
      preHandler,
      schema: {
        ...commonSchema,
        summary: `${action === 'accept' ? 'Accept' : 'Decline'} an incoming friend request`,
        params: requestParams,
        response: { 200: okResponse, ...errors }
      }
    }, async (request) => {
      await friends.resolveRequest(request.params.id, request.currentUser!.id, action);
      return { ok: true } as const;
    });
  }

  api.get('/api/v1/friends', {
    preHandler,
    schema: {
      ...commonSchema,
      summary: 'List accepted friends',
      response: {
        200: z.object({ friends: z.array(publicUserSchema.extend({
          onlineStatus: z.enum(['online', 'offline']).nullable()
        })) }),
        401: userErrorSchema
      }
    }
  }, async (request) => ({ friends: await friends.listFriends(request.currentUser!.id) }));

  api.delete('/api/v1/friends/:userId', {
    preHandler,
    schema: {
      ...commonSchema,
      summary: 'Remove an accepted friend',
      params: friendParams,
      response: { 200: okResponse, ...errors }
    }
  }, async (request) => {
    await friends.removeFriend(request.currentUser!.id, request.params.userId);
    return { ok: true } as const;
  });
}
