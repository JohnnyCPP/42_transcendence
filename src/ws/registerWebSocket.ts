/**
 * Capa WebSocket en tiempo real (Épica 5).
 *
 * GET /ws solo acepta conexiones con una cookie de sesión válida: las
 * demás se cierran con el código 4401. Una vez dentro, el cliente puede
 * suscribirse a los tableros de los que es miembro y recibe la presencia
 * de quién más los está viendo y de quién está editando cada tarjeta.
 * Las conexiones se mantienen con ping/pong
 * y, al apagar el servidor, se cierran limpiamente con el código 1001.
 */
import { randomUUID } from "node:crypto";
import websocket from "@fastify/websocket";
import { authenticateSocket } from "./authenticateSocket.js";
import { startHeartbeat } from "./heartbeat.js";
import { clientMessageSchema, toPublicProfile } from "./types.js";
import type { AuthenticatedSocket } from "./types.js";
import type { BoardRooms } from "./boardRooms.js";
import type { FastifyInstance } from "fastify";
import type { Services } from "../bootstrap/createServices.js";
import type { PresenceService } from "./presenceService.js";

// Docker manda SIGKILL a los 10 s de SIGTERM: 5 s de espera deja margen.
const	SHUTDOWN_TIMEOUT_MS = 5_000;
// Los mensajes del cliente ocupan unos bytes; ws acepta hasta 100 MiB por
// defecto. Un mensaje más grande cierra el socket con 1009.
const	MAX_MESSAGE_BYTES = 64 * 1024;
// Limita también la memoria retenida mientras una operación espera a la BD.
export const MAX_PENDING_MESSAGES = 64;

export	async	function	registerWebSocket(fastifyInstance: FastifyInstance,
											  services: Services,
											  boardRooms: BoardRooms, presence: PresenceService): Promise<void>
{
	const	stopHeartbeat = startHeartbeat(boardRooms.sockets);

	// Se ejecuta dentro de app.close(), antes de dejar de aceptar conexiones.
	await fastifyInstance.register(websocket, {
		options: { maxPayload: MAX_MESSAGE_BYTES },
		preClose: async () => {
			const	clients = [...fastifyInstance.websocketServer.clients];
			const	closing = clients
				.filter((socket) => socket.readyState === socket.OPEN)
				.map((socket) => new Promise<void>((resolve) => {
					socket.once("close", () => resolve());
					socket.close(1001, "Server shutting down");
				}));

			stopHeartbeat();
			await Promise.race([
				Promise.all(closing),
				new Promise((resolve) => setTimeout(resolve, SHUTDOWN_TIMEOUT_MS).unref())
			]);
			// Los que no han contestado al cierre en 5 s se cortan.
			for (const socket of clients)
				socket.terminate();
			fastifyInstance.websocketServer.close();
		}
	});
	fastifyInstance.get("/ws", {
		websocket: true,
		preValidation: authenticateSocket(services.sessionsService)
	}, (socket, request) => {
		if (!request.wsAuth)
		{
			socket.close(4401, "Unauthorized");
			return;
		}
		const	client: AuthenticatedSocket = Object.assign(socket, {
			user: request.wsAuth.user,
			sessionId: request.wsAuth.sessionId,
			lastPongAt: Date.now(),
			socketId: randomUUID()
		});
		boardRooms.add(client);
		presence.connect(client);
		client.on("pong", () => { client.lastPongAt = Date.now(); });
		client.on("close", () => { boardRooms.remove(client); presence.disconnect(client); });
		// Los mensajes de un socket se atienden de uno en uno y en orden: si no, un
		// stop podría adelantar al start que aún comprueba permisos y dejaría la
		// tarjeta marcada como "en edición" para siempre.
		let	queue = Promise.resolve();
		let pendingMessages = 0;

		client.on("message", (raw) => {
			if (client.readyState !== client.OPEN) return;
			if (pendingMessages >= MAX_PENDING_MESSAGES) {
				client.close(1008, "Too many pending messages");
				return;
			}
			pendingMessages++;
			queue = queue
				.then(() => client.readyState === client.OPEN ? handleMessage(client, raw.toString()) : undefined)
				.catch((error) => fastifyInstance.log.error(error, "Failed to handle WebSocket message"))
				.finally(() => { pendingMessages--; });
		});
		client.send(JSON.stringify({ type: "ready", user: toPublicProfile(client.user), socketId: client.socketId }));
	});

	async	function	handleMessage(client: AuthenticatedSocket, raw: string): Promise<void>
	{
		let	json: unknown;
		let	parsed;

		try
		{
			json = JSON.parse(raw);
		}
		catch
		{
			return sendError(client, "INVALID_JSON", "Message is not valid JSON");
		}
		parsed = clientMessageSchema.safeParse(json);
		if (!parsed.success)
			return sendError(client, "INVALID_MESSAGE", "Unknown or malformed message");
		if (parsed.data.type === 'subscribe:friends') {
			presence.subscribe(client);
			try {
				const friends = await services.friendsService.listFriends(client.user.id);
				if (client.readyState === client.OPEN) client.send(JSON.stringify({ type: 'friends:presence:state', users: friends.map(({ id, onlineStatus }) => ({ id, status: onlineStatus })) }));
			} catch (error) { fastifyInstance.log.error(error, 'Failed to load friend presence'); }
			return;
		}
		if (parsed.data.type === "unsubscribe:board")
			return boardRooms.leave(parsed.data.boardId, client);
		if (parsed.data.type === "card:editing:stop")
			return boardRooms.stopEditing(parsed.data.boardId, parsed.data.cardId, client);
		if (parsed.data.type === "card:editing:start")
			return startEditing(client, parsed.data.boardId, parsed.data.cardId);
		try
		{
			await services.boardsService.getByBoardIdAndUserId(parsed.data.boardId, client.user.id, "read");
		}
		catch
		{
			return sendError(client, "BOARD_FORBIDDEN", "You are not a member of this board", parsed.data.boardId);
		}
		if (client.readyState === client.OPEN)
			boardRooms.join(parsed.data.boardId, client);
	}

	// Story 9.4: solo quien puede editar la tarjeta, y solo si es de ese tablero.
	async	function	startEditing(client: AuthenticatedSocket, boardId: string, cardId: string): Promise<void>
	{
		let	cardBoardId;

		try
		{
			cardBoardId = await services.cardsService.getBoardIdOfCard(cardId, client.user.id, "write");
		}
		catch
		{
			cardBoardId = null;
		}
		if (cardBoardId !== boardId)
			return sendError(client, "CARD_EDIT_FORBIDDEN", "You cannot edit this card on this board", boardId);
		if (client.readyState === client.OPEN && !boardRooms.startEditing(boardId, cardId, client))
			sendError(client, "BOARD_NOT_SUBSCRIBED", "Subscribe to the board first", boardId);
	}
}

function	sendError(client: AuthenticatedSocket, code: string, message: string, boardId?: string): void
{
	if (client.readyState === client.OPEN)
		client.send(JSON.stringify({ type: "error", code, message, boardId }));
}
