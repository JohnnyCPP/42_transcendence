/**
 * Heartbeat de la capa WebSocket (Story 5.5).
 *
 * Cada `intervalMs` manda un frame ping a todos los sockets. El navegador
 * contesta pong solo, y registerWebSocket guarda la hora en `lastPongAt`.
 * Un socket que lleva más de `timeoutMs` sin pong es una conexión medio
 * abierta (wifi caído, portátil suspendido): se corta con terminate(), y su
 * evento "close" lo quita de las salas como cualquier otro cierre.
 */
import type { AuthenticatedSocket } from "./types.js";

export	const	HEARTBEAT_INTERVAL_MS = 30_000;
export	const	HEARTBEAT_TIMEOUT_MS = 60_000;

export	function	startHeartbeat(sockets: Set<AuthenticatedSocket>,
								   intervalMs = HEARTBEAT_INTERVAL_MS,
								   timeoutMs = HEARTBEAT_TIMEOUT_MS): () => void
{
	const	timer = setInterval(() => {
		const	now = Date.now();

		for (const socket of sockets)
		{
			if (now - socket.lastPongAt > timeoutMs)
			{
				socket.terminate();
				continue;
			}
			if (socket.readyState === socket.OPEN)
				socket.ping();
		}
	}, intervalMs);

	// El intervalo no debe mantener vivo el proceso (tests, apagado).
	timer.unref();
	return () => clearInterval(timer);
}
