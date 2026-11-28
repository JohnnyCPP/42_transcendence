import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startHeartbeat } from "./heartbeat.js";
import type { AuthenticatedSocket } from "./types.js";

const	OPEN = 1;
const	CLOSING = 2;

// startHeartbeat solo usa estos campos, así que basta con un objeto falso.
function	fakeSocket(lastPongAt: number, readyState = OPEN)
{
	return { lastPongAt, readyState, OPEN, ping: vi.fn(), terminate: vi.fn() } as unknown as AuthenticatedSocket;
}

describe("startHeartbeat", () => {
	beforeEach(() => { vi.useFakeTimers(); });
	afterEach(() => { vi.useRealTimers(); });

	it("pings live sockets every 30 seconds", () => {
		const	alive = fakeSocket(Date.now());
		const	stop = startHeartbeat(new Set([alive]));

		vi.advanceTimersByTime(29_999);
		expect(alive.ping).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(alive.ping).toHaveBeenCalledTimes(1);
		// Contesta al ping: sigue vivo en las rondas siguientes.
		alive.lastPongAt = Date.now();
		vi.advanceTimersByTime(30_000);
		expect(alive.ping).toHaveBeenCalledTimes(2);
		expect(alive.terminate).not.toHaveBeenCalled();
		stop();
	});

	it("terminates a socket that has not answered for more than 60 seconds", () => {
		const	silent = fakeSocket(Date.now());
		const	stop = startHeartbeat(new Set([silent]));

		// Nunca contesta: a los 30 s y 60 s aún está en plazo, a los 90 s se corta.
		vi.advanceTimersByTime(60_000);
		expect(silent.ping).toHaveBeenCalledTimes(2);
		expect(silent.terminate).not.toHaveBeenCalled();
		vi.advanceTimersByTime(30_000);
		expect(silent.terminate).toHaveBeenCalledTimes(1);
		expect(silent.ping).toHaveBeenCalledTimes(2);
		stop();
	});

	it("does not ping sockets that are already closing", () => {
		const	closing = fakeSocket(Date.now(), CLOSING);
		const	stop = startHeartbeat(new Set([closing]));

		vi.advanceTimersByTime(30_000);
		expect(closing.ping).not.toHaveBeenCalled();
		stop();
	});

	it("stops pinging after stop()", () => {
		const	alive = fakeSocket(Date.now());
		const	stop = startHeartbeat(new Set([alive]));

		stop();
		vi.advanceTimersByTime(120_000);
		expect(alive.ping).not.toHaveBeenCalled();
	});

	it("sees sockets added after it started", () => {
		const	sockets = new Set<AuthenticatedSocket>();
		const	stop = startHeartbeat(sockets);
		const	late = fakeSocket(Date.now());

		sockets.add(late);
		vi.advanceTimersByTime(30_000);
		expect(late.ping).toHaveBeenCalledTimes(1);
		stop();
	});
});
