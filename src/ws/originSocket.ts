/**
 * Socket que originó una petición REST (Story 9.2).
 *
 * El navegador que hace un cambio ya lo pinta con la respuesta REST, así que
 * el evento WebSocket de ese cambio no se le manda a su propio socket. El
 * frontend envía el id de su socket (el que recibe en "ready") en la cabecera
 * X-Socket-Id.
 *
 * Los servicios no conocen la petición HTTP. En vez de pasar el id por cada
 * ruta y cada servicio, un hook lo guarda en un AsyncLocalStorage mientras
 * dura la petición, y BoardRooms lo lee al publicar.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { FastifyInstance } from "fastify";

export	const	ORIGIN_SOCKET_HEADER = "x-socket-id";

const	storage = new AsyncLocalStorage<string>();

export	function	registerOriginSocket(fastifyInstance: FastifyInstance): void
{
	// preHandler es el último hook antes del handler, ya con el cuerpo leído:
	// todo lo que ejecuta el handler (también tras sus await) ve este valor.
	fastifyInstance.addHook("preHandler", (request, _reply, done) => {
		const	socketId = request.headers[ORIGIN_SOCKET_HEADER];

		if (typeof socketId !== "string" || socketId.length === 0)
			return done();
		storage.run(socketId, done);
	});
}

export	function	originSocketId(): string | undefined
{
	return storage.getStore();
}
