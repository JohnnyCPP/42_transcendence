import {
	addCardLabelDocs,
	createLabelDocs,
	deleteLabelDocs,
	listBoardLabelsDocs,
	listCardLabelsDocs,
	removeCardLabelDocs,
	updateLabelDocs
} from "./labels.types.js";
import { requireAuth } from "../authorization/requireAuth.js";
import type { FastifyInstance } from "fastify";
import type { LabelsService } from "./labels.service.js";
import type { SessionsService } from "../sessions/sessions.service.js";
import type { ZodTypeProvider } from "fastify-type-provider-zod";

export	async	function	registerLabelRoutes(fastifyInstance: FastifyInstance,
											    labelsService: LabelsService,
											    sessionsService: SessionsService)
{
	const	typedApp = fastifyInstance.withTypeProvider<ZodTypeProvider>();

	typedApp.post("/api/v1/boards/:boardId/labels", {

		preHandler: requireAuth(sessionsService),
		schema: {
					tags: createLabelDocs.tags,
					summary: createLabelDocs.summary,
					description: createLabelDocs.description,
					params: createLabelDocs.params,
					body: createLabelDocs.body,
					response: createLabelDocs.response,
					security: []
		}
	}, async (request) => ({

		label: await labelsService.createLabel({

			boardId: request.params.boardId,
			actorUserId: request.currentUser!.id,
			name: request.body.name,
			color: request.body.color
		})
	}));

	typedApp.get("/api/v1/boards/:boardId/labels", {

		preHandler: requireAuth(sessionsService),
		schema: {
					tags: listBoardLabelsDocs.tags,
					summary: listBoardLabelsDocs.summary,
					description: listBoardLabelsDocs.description,
					params: listBoardLabelsDocs.params,
					response: listBoardLabelsDocs.response,
					security: []
		}
	}, async (request) => ({

		labels: await labelsService.listBoardLabels(request.params.boardId, request.currentUser!.id)
	}));

	typedApp.patch("/api/v1/labels/:labelId", {

		preHandler: requireAuth(sessionsService),
		schema: {
					tags: updateLabelDocs.tags,
					summary: updateLabelDocs.summary,
					description: updateLabelDocs.description,
					params: updateLabelDocs.params,
					body: updateLabelDocs.body,
					response: updateLabelDocs.response,
					security: []
		}
	}, async (request) => ({

		label: await labelsService.updateLabel({

			labelId: request.params.labelId,
			actorUserId: request.currentUser!.id,
			name: request.body.name,
			color: request.body.color
		})
	}));

	typedApp.delete("/api/v1/labels/:labelId", {

		preHandler: requireAuth(sessionsService),
		schema: {
					tags: deleteLabelDocs.tags,
					summary: deleteLabelDocs.summary,
					description: deleteLabelDocs.description,
					params: deleteLabelDocs.params,
					response: deleteLabelDocs.response,
					security: []
		}
	}, async (request) => {

		await labelsService.deleteLabel({

			labelId: request.params.labelId,
			actorUserId: request.currentUser!.id
		});
		return { ok: true } as const;
	});

	typedApp.get("/api/v1/cards/:cardId/labels", {

		preHandler: requireAuth(sessionsService),
		schema: {
					tags: listCardLabelsDocs.tags,
					summary: listCardLabelsDocs.summary,
					description: listCardLabelsDocs.description,
					params: listCardLabelsDocs.params,
					response: listCardLabelsDocs.response,
					security: []
		}
	}, async (request) => ({

		labels: await labelsService.listCardLabels(request.params.cardId, request.currentUser!.id)
	}));

	typedApp.put("/api/v1/cards/:cardId/labels/:labelId", {

		preHandler: requireAuth(sessionsService),
		schema: {
					tags: addCardLabelDocs.tags,
					summary: addCardLabelDocs.summary,
					description: addCardLabelDocs.description,
					params: addCardLabelDocs.params,
					response: addCardLabelDocs.response,
					security: []
		}
	}, async (request) => ({

		labels: await labelsService.addLabelToCard({

			cardId: request.params.cardId,
			labelId: request.params.labelId,
			actorUserId: request.currentUser!.id
		})
	}));

	typedApp.delete("/api/v1/cards/:cardId/labels/:labelId", {

		preHandler: requireAuth(sessionsService),
		schema: {
					tags: removeCardLabelDocs.tags,
					summary: removeCardLabelDocs.summary,
					description: removeCardLabelDocs.description,
					params: removeCardLabelDocs.params,
					response: removeCardLabelDocs.response,
					security: []
		}
	}, async (request) => ({

		labels: await labelsService.removeLabelFromCard({

			cardId: request.params.cardId,
			labelId: request.params.labelId,
			actorUserId: request.currentUser!.id
		})
	}));
}
