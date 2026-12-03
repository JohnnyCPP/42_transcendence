import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { requireAuth } from "../authorization/requireAuth.js";
import type { NotificationsService } from "./notifications.service.js";
import type { SessionsService } from "../sessions/sessions.service.js";

const	listQuerySchema = z.object({
	unreadOnly: z.coerce.boolean().default(false),
	limit: z.coerce.number().int().min(1).max(100).default(20),
	cursor: z.string().optional()
});

const	idParamsSchema = z.object({
	id: z.string().min(1)
});

export	async	function	registerNotificationsRoutes(app: FastifyInstance,
												   notificationsService: NotificationsService,
												   sessionsService: SessionsService): Promise<void>
{
	const	typedApp = app.withTypeProvider<ZodTypeProvider>();

	typedApp.get("/api/v1/notifications", {

			preHandler: requireAuth(sessionsService),
			schema: { querystring: listQuerySchema }
		},
		async (request) => {

			let	unreadOnly;
			let	limit;
			let	cursor;

			({ unreadOnly, limit, cursor } = request.query);
			return notificationsService.listForUser(request.currentUser!.id, {
				unreadOnly,
				limit,
				cursor
			});
		}
	);

	typedApp.get("/api/v1/notifications/unread-count", { 
		preHandler: requireAuth(sessionsService) },
		async (request) => {

			let	count;

			count = await notificationsService.countUnread(request.currentUser!.id);
			return { count };
		}
	);

	typedApp.post("/api/v1/notifications/:id/read", {
			preHandler: requireAuth(sessionsService),
			schema: { params: idParamsSchema }
		},
		async (request) => {

			await notificationsService.markRead(request.currentUser!.id, request.params.id);
			return { ok: true };
		}
	);

	typedApp.post("/api/v1/notifications/read-all", { 
		preHandler: requireAuth(sessionsService) },
		async (request) => {

			return notificationsService.markAllRead(request.currentUser!.id);
		}
	);

	typedApp.delete("/api/v1/notifications/:id", {
			preHandler: requireAuth(sessionsService),
			schema: { params: idParamsSchema }
		},
		async (request) => {

			await notificationsService.softDelete(request.currentUser!.id, request.params.id);
			return { ok: true };
		}
	);
}
