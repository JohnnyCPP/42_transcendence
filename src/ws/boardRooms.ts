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
 * listas y tarjetas y llegan a todos los suscritos al tablero, menos al socket
 * que hizo el cambio por REST, que ya lo tiene en la respuesta (Story 9.2).
 *
 * También guarda quién está editando cada tarjeta (Story 9.4), dentro de la
 * presencia de cada usuario: Map<cardId, Set<socket>>. Igual que la presencia,
 * cuenta por usuario: card:editing:started sale con el primer socket del
 * usuario que abre la tarjeta y card:editing:stopped con el último que la
 * cierra. Al salir del tablero o cerrar el socket se dejan de editar sus
 * tarjetas, así que nunca queda un indicador sin dueño.
 */
import { toPublicProfile } from "./types.js";
import type { AuthenticatedSocket, CardEditor, PresenceUser } from "./types.js";
import { toBoardEventMessage } from "./boardEvents.js";
import { originSocketId } from "./originSocket.js";
import type { BoardEvent, BoardEventPublisher } from "./boardEvents.js";

type	BoardPresence = {
	user: PresenceUser;
	sockets: Set<AuthenticatedSocket>;
	// Tarjetas que este usuario tiene abiertas, con los sockets que las tienen abiertas.
	editing: Map<string, Set<AuthenticatedSocket>>;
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
				sockets: new Set<AuthenticatedSocket>(),
				editing: new Map()
			};
			room.set(socket.user.id, presence);
		}
		presence.sockets.add(socket);
		// La lista solo al que entra; el aviso a los demás solo si es un usuario nuevo.
		// Con la lista va quién está editando qué, sin las tarjetas del propio usuario.
		socket.send(JSON.stringify({
			type: "presence:list",
			boardId,
			users: [...room.values()].map((entry) => entry.user),
			editing: [...room.values()]
				.filter((entry) => entry.user.id !== socket.user.id)
				.flatMap((entry) => [...entry.editing.keys()].map((cardId) => toCardEditor(cardId, entry.user)))
		}));
		if (isNewUser)
			this.sendToRoom(boardId, { type: "presence:joined", boardId, user: presence.user },
				(other) => other.user.id === socket.user.id);
	}

	leave(boardId: string, socket: AuthenticatedSocket): void
	{
		const	room = this.rooms.get(boardId);
		const	presence = room?.get(socket.user.id);

		if (!room || !presence || !presence.sockets.has(socket))
			return;
		// Primero sus tarjetas: los demás reciben stopped antes que presence:left.
		for (const cardId of [...presence.editing.keys()])
			this.dropEditor(boardId, presence, cardId, socket);
		presence.sockets.delete(socket);
		if (presence.sockets.size > 0)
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

	/**
	 * El socket abre una tarjeta del tablero (Story 9.4). Devuelve false si el
	 * socket no está suscrito al tablero. Repetirlo no cambia nada; un socket
	 * edita una sola tarjeta por tablero (la del modal abierto), así que abrir
	 * otra cierra la anterior.
	 */
	startEditing(boardId: string, cardId: string, socket: AuthenticatedSocket): boolean
	{
		const	presence = this.rooms.get(boardId)?.get(socket.user.id);
		let		sockets;

		if (!presence?.sockets.has(socket))
			return false;
		for (const [otherCardId, editors] of presence.editing)
			if (otherCardId !== cardId && editors.has(socket))
				this.dropEditor(boardId, presence, otherCardId, socket);
		sockets = presence.editing.get(cardId);
		if (sockets?.has(socket))
			return true;
		if (!sockets)
		{
			presence.editing.set(cardId, sockets = new Set<AuthenticatedSocket>());
			this.sendToRoom(boardId, { type: "card:editing:started", boardId, ...toCardEditor(cardId, presence.user) },
				(other) => other.user.id === socket.user.id);
		}
		sockets.add(socket);
		return true;
	}

	stopEditing(boardId: string, cardId: string, socket: AuthenticatedSocket): void
	{
		const	presence = this.rooms.get(boardId)?.get(socket.user.id);

		if (presence)
			this.dropEditor(boardId, presence, cardId, socket);
	}

	publish(boardId: string, event: BoardEvent, actorUserId: string): void
	{
		const	originId = originSocketId();

		// Una tarjeta borrada (o movida a otro tablero) ya no se edita aquí.
		if (event.type === "card:deleted")
			this.clearCard(boardId, event.cardId);
		// Solo se excluye el socket si es del mismo usuario que hizo el cambio:
		// un id ajeno en la cabecera no puede dejar a otro sin sus eventos.
		this.sendToRoom(boardId, toBoardEventMessage(boardId, event, actorUserId),
			(socket) => socket.socketId === originId && socket.user.id === actorUserId);
	}

	// Quita un socket de los editores de la tarjeta; si era el último del usuario, avisa.
	private	dropEditor(boardId: string, presence: BoardPresence, cardId: string, socket: AuthenticatedSocket): void
	{
		const	sockets = presence.editing.get(cardId);

		if (!sockets?.delete(socket) || sockets.size > 0)
			return;
		presence.editing.delete(cardId);
		this.sendStopped(boardId, cardId, presence.user.id);
	}

	private	clearCard(boardId: string, cardId: string): void
	{
		for (const presence of this.rooms.get(boardId)?.values() ?? [])
			if (presence.editing.delete(cardId))
				this.sendStopped(boardId, cardId, presence.user.id);
	}

	private	sendStopped(boardId: string, cardId: string, userId: string): void
	{
		this.sendToRoom(boardId, { type: "card:editing:stopped", boardId, cardId, userId },
			(other) => other.user.id === userId);
	}

	// Manda el mensaje a todos los sockets de la sala menos los que `skip` descarta.
	private	sendToRoom(boardId: string, message: object, skip?: (socket: AuthenticatedSocket) => boolean): void
	{
		const	room = this.rooms.get(boardId);
		const	json = JSON.stringify(message);

		if (!room)
			return;
		for (const presence of room.values())
			for (const socket of presence.sockets)
				if (socket.readyState === socket.OPEN && !skip?.(socket))
					socket.send(json);
	}
}

function	toCardEditor(cardId: string, user: PresenceUser): CardEditor
{
	return { cardId, userId: user.id, username: user.username, displayName: user.displayName ?? user.username, avatarUrl: user.avatarUrl };
}
