import {
	deleteNotificationDocs,
	listNotificationsDocs,
	markAllNotificationsReadDocs,
	markNotificationReadDocs,
	unreadCountDocs
} from "./notifications.types.js";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { requireAuth } from "../authorization/requireAuth.js";
import type { NotificationsService } from "./notifications.service.js";
import type { SessionsService } from "../sessions/sessions.service.js";

export	async	function	registerNotificationsRoutes(app: FastifyInstance,
												   notificationsService: NotificationsService,
												   sessionsService: SessionsService): Promise<void>
{
	const	typedApp = app.withTypeProvider<ZodTypeProvider>();

	typedApp.get("/api/v1/notifications", {

			preHandler: requireAuth(sessionsService),
			schema: {
					tags: listNotificationsDocs.tags,
					summary: listNotificationsDocs.summary,
					description: listNotificationsDocs.description,
					querystring: listNotificationsDocs.querystring,
					response: listNotificationsDocs.response,
					security: []
			}
		},
		async (request) => {

			let	unreadOnly;
			let	limit;
			let	cursor;

			({ unreadOnly, limit, cursor } = request.query);
			return notificationsService.listForUser(request.currentUser!.id, {
				unreadOnly: unreadOnly === "true",
				limit,
				cursor
			});
		}
	);

	typedApp.get("/api/v1/notifications/unread-count", { 
		preHandler: requireAuth(sessionsService),
		schema: {
					tags: unreadCountDocs.tags,
					summary: unreadCountDocs.summary,
					description: unreadCountDocs.description,
					response: unreadCountDocs.response,
					security: []
		}
	},
		async (request) => {

			let	count;

			count = await notificationsService.countUnread(request.currentUser!.id);
			return { count };
		}
	);

	typedApp.post("/api/v1/notifications/:id/read", {
			preHandler: requireAuth(sessionsService),
			schema: {
					tags: markNotificationReadDocs.tags,
					summary: markNotificationReadDocs.summary,
					description: markNotificationReadDocs.description,
					params: markNotificationReadDocs.params,
					response: markNotificationReadDocs.response,
					security: []
			}
		},
		async (request) => {

			await notificationsService.markRead(request.currentUser!.id, request.params.id);
			return { ok: true } as const;
		}
	);

	typedApp.post("/api/v1/notifications/read-all", { 
		preHandler: requireAuth(sessionsService),
		schema: {
					tags: markAllNotificationsReadDocs.tags,
					summary: markAllNotificationsReadDocs.summary,
					description: markAllNotificationsReadDocs.description,
					response: markAllNotificationsReadDocs.response,
					security: []
		}
	},
		async (request) => {

			return notificationsService.markAllRead(request.currentUser!.id);
		}
	);

	typedApp.delete("/api/v1/notifications/:id", {
			preHandler: requireAuth(sessionsService),
			schema: {
					tags: deleteNotificationDocs.tags,
					summary: deleteNotificationDocs.summary,
					description: deleteNotificationDocs.description,
					params: deleteNotificationDocs.params,
					response: deleteNotificationDocs.response,
					security: []
			}
		},
		async (request) => {

			await notificationsService.softDelete(request.currentUser!.id, request.params.id);
			return { ok: true } as const;
		}
	);
}
