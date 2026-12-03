/**
 * Tipos compartidos de la capa WebSocket.
 */
import { z } from "zod";
import type { WebSocket } from "@fastify/websocket";
import type { User } from "../modules/users/users.types.js";

export	type	PublicProfile = Pick<User, "id" | "username" | "displayName" | "avatarUrl">;

// Un usuario presente en un tablero: su perfil público y desde cuándo está.
export	type	PresenceUser = PublicProfile & { joinedAt: string };

// Quién edita una tarjeta (Story 9.4). displayName ya trae el username si no tiene nombre.
export	type	CardEditor = {
	cardId: string;
	userId: string;
	username: string;
	displayName: string;
	avatarUrl: string | null;
};

export	type	WsAuth = {
	user: User;
	sessionId: string;
};

export	type	AuthenticatedSocket = WebSocket & {
	user: User;
	sessionId: string;
	lastPongAt: number;
	// Id público de esta conexión; el cliente lo manda en X-Socket-Id (Story 9.2).
	socketId: string;
};

declare module "fastify"
{
	interface FastifyRequest
	{
		wsAuth?: WsAuth | null;
	}
}

export	const	clientMessageSchema = z.discriminatedUnion("type", [
	z.object({ type: z.literal("subscribe:friends") }),
	z.object({ type: z.literal("subscribe:board"), boardId: z.string().min(1) }),
	z.object({ type: z.literal("unsubscribe:board"), boardId: z.string().min(1) }),
	z.object({ type: z.literal("card:editing:start"), boardId: z.string().min(1), cardId: z.string().min(1) }),
	z.object({ type: z.literal("card:editing:stop"), boardId: z.string().min(1), cardId: z.string().min(1) })
]);

export	type	ClientMessage = z.infer<typeof clientMessageSchema>;

export	function	toPublicProfile(user: User): PublicProfile
{
	return { id: user.id, username: user.username, displayName: user.displayName, avatarUrl: user.avatarUrl };
}
