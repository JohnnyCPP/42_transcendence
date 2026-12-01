/**
 * Salas por tablero y presencia (Épica 5, Story 9.1).
 *
 * Cada tablero tiene una sala con quién lo está viendo, guardada por usuario:
 * Map<boardId, Map<userId, { user, joinedAt, sockets }>>. Un usuario con
 * varias pestañas (varios sockets) en el mismo tablero es una sola presencia:
 * presence:joined sale con su primer socket y presence:left con el último.
 *
 * Todo vive en memoria del proceso: tras reiniciar el backend no hay nadie
 * presente hasta que los navegadores reconectan y se vuelven a suscribir.
 *
 * Además guarda todos los sockets conectados (estén o no en una sala), que el
 * heartbeat (heartbeat.ts) recorre para detectar conexiones muertas.
 *
 * Implementa BoardEventPublisher: los servicios publican aquí los cambios de
 * listas y tarjetas y llegan a todos los suscritos al tablero.
 */
import { toPublicProfile } from "./types.js";
import type { AuthenticatedSocket, PresenceUser } from "./types.js";
import type { BoardEvent, BoardEventPublisher } from "./boardEvents.js";

type	BoardPresence = {
	user: PresenceUser;
	sockets: Set<AuthenticatedSocket>;
};

type	Room = Map<string, BoardPresence>;

export	class	BoardRooms implements BoardEventPublisher
{
	readonly	sockets = new Set<AuthenticatedSocket>();
	private		rooms = new Map<string, Room>();

	add(socket: AuthenticatedSocket): void
	{
		this.sockets.add(socket);
	}

	join(boardId: string, socket: AuthenticatedSocket): void
	{
		let	room = this.rooms.get(boardId);
		let	presence;

		if (!room)
		{
			room = new Map();
			this.rooms.set(boardId, room);
		}
		presence = room.get(socket.user.id);
		if (presence?.sockets.has(socket))
			return;
		const	isNewUser = !presence;

		if (!presence)
		{
			presence = {
				user: { ...toPublicProfile(socket.user), joinedAt: new Date().toISOString() },
				sockets: new Set<AuthenticatedSocket>()
			};
			room.set(socket.user.id, presence);
		}
		presence.sockets.add(socket);
		// La lista solo al que entra; el aviso a los demás solo si es un usuario nuevo.
		socket.send(JSON.stringify({ type: "presence:list", boardId, users: [...room.values()].map((entry) => entry.user) }));
		if (isNewUser)
			this.sendToRoom(boardId, { type: "presence:joined", boardId, user: presence.user }, socket.user.id);
	}

	leave(boardId: string, socket: AuthenticatedSocket): void
	{
		const	room = this.rooms.get(boardId);
		const	presence = room?.get(socket.user.id);

		if (!room || !presence || !presence.sockets.delete(socket) || presence.sockets.size > 0)
			return;
		room.delete(socket.user.id);
		if (room.size === 0)
			this.rooms.delete(boardId);
		else
			this.sendToRoom(boardId, { type: "presence:left", boardId, userId: socket.user.id });
	}

	remove(socket: AuthenticatedSocket): void
	{
		this.sockets.delete(socket);
		for (const boardId of [...this.rooms.keys()])
			this.leave(boardId, socket);
	}

	publish(boardId: string, event: BoardEvent): void
	{
		this.sendToRoom(boardId, { ...event, boardId });
	}

	private	sendToRoom(boardId: string, message: object, exceptUserId?: string): void
	{
		const	room = this.rooms.get(boardId);
		const	json = JSON.stringify(message);

		if (!room)
			return;
		for (const [userId, presence] of room)
			if (userId !== exceptUserId)
				for (const socket of presence.sockets)
					if (socket.readyState === socket.OPEN)
						socket.send(json);
	}
}
