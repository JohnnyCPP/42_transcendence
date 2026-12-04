import {
	deleteUserDocs,
	getMeDocs,
	getMyProfileDocs,
	getUserDocs,
	listAdminUsersDocs,
	listUsersDocs,
	publicProfileSchema,
	publicUserSchema,
	updateUserDocs,
	updateMyProfileDocs,
	userErrorSchema
} from "./users.types.js";
import type { FastifyInstance } from 'fastify';
import { requireAuth } from '../authorization/requireAuth.js';
import { assertRecentReauthentication } from '../authorization/assertRecentReauthentication.js';
import { requireRole } from '../authorization/requireRole.js';
import type { SessionsService } from '../sessions/sessions.service.js';
import type { UsersService } from './users.service.js';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { paginationQuerySchema } from '../../shared/http/pagination.js';
import { paginationMetadata } from '../../shared/pagination.js';
import { z } from 'zod';
import { GLOBAL_ROLE, GLOBAL_ROLES } from '../authorization/roles.js';
import { notFound } from '../../shared/errors/httpErrors.js';
import type { FriendsService } from '../friends/friends.service.js';
import type { PresenceService } from '../../ws/presenceService.js';
import type { UsersRepository } from './users.repository.js';

const listQuerySchema = paginationQuerySchema.extend({
  role: z.enum(GLOBAL_ROLES).optional(),
  status: z.enum(['active', 'disabled', 'deleted']).optional()
});
const userParamsSchema = z.object({ id: z.string().min(1) });
const updateUserSchema = z.object({
  displayName: z.string().trim().min(1).max(100).nullable().optional(),
  email: z.email().max(254).optional(),
  role: z.enum(GLOBAL_ROLES).optional(),
  status: z.enum(['active', 'disabled']).optional()
}).refine((value) => Object.keys(value).length > 0);

export async function registerUserRoutes(app: FastifyInstance, sessionsService: SessionsService, usersService: UsersService,
  friends: FriendsService, presence: PresenceService, usersRepository: UsersRepository)
{
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  typedApp.get('/api/v1/users/:id/profile', {
    preHandler: requireAuth(sessionsService),
    schema: {
      tags: ['Users'],
      summary: 'Get an active user’s public profile',
      params: userParamsSchema,
      response: {
        200: z.object({ user: publicProfileSchema }),
        401: userErrorSchema,
        404: userErrorSchema
      },
      security: []
    }
  }, async (request) => ({ user: await usersService.getPublicProfile(request.params.id) }));

  typedApp.get('/api/v1/users/:id/friends', {
    preHandler: requireAuth(sessionsService),
    schema: {
      tags: ['Users'],
      summary: 'List an active user’s accepted friends',
      description: 'Returns public friend details. Online status is visible only for the viewer and their accepted friends; otherwise it is null.',
      params: userParamsSchema,
      response: {
        200: z.object({ friends: z.array(publicUserSchema.extend({
          onlineStatus: z.enum(['online', 'offline']).nullable()
        })) }),
        401: userErrorSchema,
        404: userErrorSchema
      },
      security: []
    }
  }, async (request) => ({ friends: await friends.listProfileFriends(request.params.id, request.currentUser!.id) }));

  typedApp.get('/api/v1/users/:id/presence', {
    preHandler: requireAuth(sessionsService),
    schema: { tags: ['Users'], summary: 'Get a friend’s presence', params: userParamsSchema,
      response: { 200: z.object({ status: z.enum(['online', 'offline']), lastSeenAt: z.date().nullable() }),
        401: userErrorSchema, 404: userErrorSchema }, security: [] }
  }, async (request) => {
    const id = request.params.id;
    if (id !== request.currentUser!.id && !(await friends.areFriends(id, request.currentUser!.id)))
      throw notFound('User not found', 'USER_NOT_FOUND');
    const user = await usersService.findById(id);
    if (!user || user.status !== 'active') throw notFound('User not found', 'USER_NOT_FOUND');
    return { status: presence.isOnline(id) ? 'online' as const : 'offline' as const,
      lastSeenAt: await usersRepository.getLastSeenAt(id) };
  });
  typedApp.get('/api/v1/me', { preHandler: requireAuth(sessionsService),
		schema: {
			tags: getMeDocs.tags,
			summary: getMeDocs.summary,
			description: getMeDocs.description,
			response: getMeDocs.response,
			security: getMeDocs.security
		}
  }, async (request) => ({
    user: request.currentUser!
  }));

  typedApp.get('/api/v1/users/me', {
    preHandler: requireAuth(sessionsService),
    schema: getMyProfileDocs
  }, async (request) => ({ user: request.currentUser! }));

  typedApp.patch('/api/v1/users/me', {
    preHandler: requireAuth(sessionsService),
    schema: updateMyProfileDocs
  }, async (request) => {
    if (request.body.email !== undefined) {
      assertRecentReauthentication(request.currentSession!.reauthenticatedAt);
    }
    const user = await usersService.updateProfile(request.currentUser!.id, request.body);
    return { user };
  });

  typedApp.get(
    '/api/v1/admin-users',
    {
      preHandler: [requireAuth(sessionsService), requireRole(GLOBAL_ROLE.ADMIN)],
		schema: {
			tags: listAdminUsersDocs.tags,
			summary: listAdminUsersDocs.summary,
			description: listAdminUsersDocs.description,
			querystring: listAdminUsersDocs.querystring,
			response: listAdminUsersDocs.response,
			security: listAdminUsersDocs.security
		}
    },
    async (request) => {
      const page = await usersService.listUsers(request.query);
      return { users: page.items, pagination: paginationMetadata(page) };
    }
  );

  typedApp.get('/api/v1/users', {
    preHandler: [requireAuth(sessionsService), requireRole(GLOBAL_ROLE.MODERATOR, GLOBAL_ROLE.ADMIN)],
		schema: {
			tags: listUsersDocs.tags,
			summary: listUsersDocs.summary,
			description: listUsersDocs.description,
			querystring: listUsersDocs.querystring,
			response: listUsersDocs.response,
			security: listUsersDocs.security
		}
  }, async (request) => {
    const { limit, offset, role, status } = request.query;
    const page = await usersService.listUsers({ limit, offset }, { role, status });
    return { users: page.items, pagination: paginationMetadata(page) };
  });

  typedApp.get('/api/v1/users/:id', {
    preHandler: [requireAuth(sessionsService), requireRole(GLOBAL_ROLE.MODERATOR, GLOBAL_ROLE.ADMIN)],
		schema: {
			tags: getUserDocs.tags,
			summary: getUserDocs.summary,
			description: getUserDocs.description,
			params: getUserDocs.params,
			response: getUserDocs.response,
			security: getUserDocs.security
		}
  }, async (request) => ({ user: await usersService.getManagedUser(request.params.id) }));

  typedApp.get('/api/v1/users/search', {
    preHandler: requireAuth(sessionsService),
    schema: {
      tags: ['Users'],
      summary: 'Search active users by username or display name',
      querystring: paginationQuerySchema.extend({ q: z.string().trim().min(1).max(100) }),
      response: {
        200: z.object({
          users: z.array(publicUserSchema),
          pagination: z.object({ limit: z.number(), offset: z.number(), total: z.number(), hasMore: z.boolean() })
        }),
        400: userErrorSchema,
        401: userErrorSchema
      },
      security: []
    }
  }, async (request) => {
    const { q, limit, offset } = request.query;
    const page = await usersService.searchUsers(q, request.currentUser!.id, { limit, offset });
    return { users: page.items, pagination: paginationMetadata(page) };
  });

  typedApp.patch('/api/v1/users/:id', {
    preHandler: [requireAuth(sessionsService), requireRole(GLOBAL_ROLE.ADMIN)],
		schema: {
			tags: updateUserDocs.tags,
			summary: updateUserDocs.summary,
			description: updateUserDocs.description,
			params: updateUserDocs.params,
			body: updateUserDocs.body,
			response: updateUserDocs.response,
			security: updateUserDocs.security
		}
  }, async (request) => ({ user: await usersService.updateManagedUser(request.currentUser!.id, request.params.id, request.body) }));

  typedApp.delete('/api/v1/users/:id', {
    preHandler: [requireAuth(sessionsService), requireRole(GLOBAL_ROLE.ADMIN)],
		schema: {
			tags: deleteUserDocs.tags,
			summary: deleteUserDocs.summary,
			description: deleteUserDocs.description,
			params: deleteUserDocs.params,
			response: deleteUserDocs.response,
			security: deleteUserDocs.security
		}
  }, async (request) => ({ user: await usersService.deleteManagedUser(request.currentUser!.id, request.params.id) }));
}
