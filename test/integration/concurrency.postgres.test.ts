// Story 9.3: two users editing the same board at the same time, against real PostgreSQL.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

// The runner sets NODE_ENV=development to use the real Prisma repositories.
if (!process.env.DATABASE_URL?.match(/^postgresql:\/\/local_cards:local_cards_only@127\.0\.0\.1:\d+\/local_cards$/))
	throw new Error("Run this test only through npm run test:cards:integration");
const { buildApp } = await import("../../src/app.js");

type App = Awaited<ReturnType<typeof buildApp>>;
type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

// Lo que la historia pide: los dos clientes llegan al mismo estado en 2 segundos.
const	CONVERGE = { timeout: 2000 };

describe("concurrent edits by two users with PostgreSQL", () => {
	const	prisma = new PrismaClient();
	let		app: App;
	let		alice: string;
	let		bob: string;
	let		boardId: string;
	let		todo: string;
	let		doing: string;
	let		done: string;
	// Eventos de tiempo real que recibe cada usuario, como los vería su navegador.
	const	seenBy: Record<"alice" | "bob", any[]> = { alice: [], bob: [] };
	const	sockets: Array<{ terminate(): void }> = [];

	const	call = (cookie: string, method: Method, url: string, payload?: object) =>
		app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload ? { payload } : {}) });
	const	register = async (username: string) => {
		const	response = await app.inject({ method: "POST", url: "/api/v1/register", payload: { username, email: `${username}@example.com`, password: "Local test password 123" } });

		expect(response.statusCode, response.body).toBe(200);
		return { id: response.json().user.id as string, cookie: response.headers["set-cookie"]!.toString().split(";")[0] };
	};
	const	listen = async (who: "alice" | "bob", cookie: string) => {
		let		subscribed!: () => void;
		const	ready = new Promise<void>((resolve) => { subscribed = resolve; });

		sockets.push(await app.injectWS("/ws", { headers: { cookie } }, {
			onInit(socket)
			{
				socket.on("message", (raw) => {
					const	message = JSON.parse(raw.toString());

					if (message.type === "ready")
						socket.send(JSON.stringify({ type: "subscribe:board", boardId }));
					else if (message.type === "presence:list")
						subscribed();
					else if (message.type.startsWith("card:") || message.type.startsWith("list:"))
						seenBy[who].push(message);
				});
			}
		}));
		await ready;
	};
	const	newCard = async (title: string, listId = todo) => {
		const	response = await call(alice, "POST", `/lists/${listId}/cards`, { title });

		expect(response.statusCode, response.body).toBe(200);
		return response.json().card;
	};
	// El último estado de una tarjeta que un usuario conoce por sus eventos.
	const	lastSeen = (who: "alice" | "bob", cardId: string) =>
		seenBy[who].filter((event) => event.entityId === cardId).at(-1)?.card;
	const	duplicatedActivePositions = () => prisma.$queryRaw<unknown[]>`
		SELECT list_id, position FROM cards WHERE archived_at IS NULL
		GROUP BY list_id, position HAVING count(*) > 1
		UNION ALL
		SELECT board_id, position FROM board_lists WHERE archived_at IS NULL
		GROUP BY board_id, position HAVING count(*) > 1`;

	beforeAll(async () => {
		app = await buildApp();
		await app.ready();
		const	owner = await register("concurrency-alice");
		const	member = await register("concurrency-bob");

		alice = owner.cookie;
		bob = member.cookie;
		const	org = (await call(alice, "POST", "/organizations", { name: "Concurrency org" })).json().organization;
		const	added = await call(alice, "PUT", `/organizations/${org.id}/members/${member.id}`, { role: "member" });

		expect(added.statusCode, added.body).toBe(200);
		boardId = (await call(alice, "POST", `/organizations/${org.id}/boards`, { name: "Board" })).json().board.id;
		[todo, doing, done] = await Promise.all(["Todo", "Doing", "Done"].map(async (name) =>
			(await call(alice, "POST", `/boards/${boardId}/lists`, { name })).json().list.id as string));
		await listen("alice", alice);
		await listen("bob", bob);
	});

	afterAll(async () => {
		sockets.forEach((socket) => socket.terminate());
		await app.close();
		await prisma.$disconnect();
	});

	it("moves different cards of the same list at the same time, both live for both users", async () => {
		const	[first, second] = await Promise.all([newCard("First"), newCard("Second")]);

		const	moves = await Promise.all([
			call(alice, "POST", `/cards/${first.id}/move`, { targetListId: doing, version: first.version }),
			call(bob, "POST", `/cards/${second.id}/move`, { targetListId: doing, version: second.version })
		]);

		expect(moves.map((response) => response.statusCode)).toEqual([200, 200]);
		const	positions = moves.map((response) => response.json().card.position);
		expect(new Set(positions).size).toBe(2);
		for (const who of ["alice", "bob"] as const)
			await expect.poll(() => [lastSeen(who, first.id)?.listId, lastSeen(who, second.id)?.listId], CONVERGE).toEqual([doing, doing]);
		expect(await duplicatedActivePositions()).toEqual([]);
	});

	it("lets only one of two simultaneous moves of the same card win, and both users converge", async () => {
		const	card = await newCard("Contested");

		const	moves = await Promise.all([
			call(alice, "POST", `/cards/${card.id}/move`, { targetListId: doing, version: card.version }),
			call(bob, "POST", `/cards/${card.id}/move`, { targetListId: done, version: card.version })
		]);

		// Gana el que bloquea la fila primero; el otro llega con una versión vieja.
		expect(moves.map((response) => response.statusCode).sort()).toEqual([200, 409]);
		const	winner = moves.find((response) => response.statusCode === 200)!.json().card;
		const	loser = moves.find((response) => response.statusCode === 409)!.json();
		expect(loser.error).toBe("CARD_VERSION_CONFLICT");
		expect(winner.version).toBe(card.version + 1);

		// El que pierde recarga la tarjeta; los dos acaban viendo lo mismo.
		const	reloaded = (await call(bob, "GET", `/cards/${card.id}`)).json().card;
		expect(reloaded).toMatchObject({ listId: winner.listId, position: winner.position, version: winner.version });
		for (const who of ["alice", "bob"] as const)
			await expect.poll(() => lastSeen(who, card.id), CONVERGE).toMatchObject({ listId: winner.listId, version: winner.version });
		expect(seenBy.alice.filter((event) => event.type === "card:moved" && event.entityId === card.id)).toHaveLength(1);
		expect(await duplicatedActivePositions()).toEqual([]);
	});

	it("rejects the second of two simultaneous text edits made from the same version", async () => {
		const	card = await newCard("Original");

		const	edits = await Promise.all([
			call(alice, "PATCH", `/cards/${card.id}`, { title: "Alice's title", version: card.version }),
			call(bob, "PATCH", `/cards/${card.id}`, { title: "Bob's title", version: card.version })
		]);

		expect(edits.map((response) => response.statusCode).sort()).toEqual([200, 409]);
		const	saved = edits.find((response) => response.statusCode === 200)!.json().card;
		expect(edits.find((response) => response.statusCode === 409)!.json().error).toBe("CARD_VERSION_CONFLICT");
		expect((await call(bob, "GET", `/cards/${card.id}`)).json().card).toMatchObject({ title: saved.title, version: 1 });

		// Con la versión nueva, el que perdió puede volver a guardar su cambio.
		const	retried = await call(bob, "PATCH", `/cards/${card.id}`, { title: "Merged title", version: saved.version });
		expect(retried.statusCode, retried.body).toBe(200);
		for (const who of ["alice", "bob"] as const)
			await expect.poll(() => lastSeen(who, card.id), CONVERGE).toMatchObject({ title: "Merged title", version: 2 });
	});

	it("applies edits without a version as last write wins, and publishes both", async () => {
		const	card = await newCard("No version");

		const	edits = await Promise.all([
			call(alice, "PATCH", `/cards/${card.id}`, { title: "From Alice" }),
			call(bob, "PATCH", `/cards/${card.id}`, { description: "From Bob" })
		]);

		expect(edits.map((response) => response.statusCode)).toEqual([200, 200]);
		expect(edits.map((response) => response.json().card.version).sort()).toEqual([1, 2]);
		// Las dos ediciones llegan a todos, en orden de versión; la última es el estado final.
		for (const who of ["alice", "bob"] as const)
			await expect.poll(() => seenBy[who].filter((event) => event.type === "card:updated" && event.entityId === card.id).map((event) => event.card.version), CONVERGE).toEqual([1, 2]);
		expect((await call(alice, "GET", `/cards/${card.id}`)).json().card).toMatchObject({ title: "From Alice", description: "From Bob", version: 2 });
	});

	it("rejects a list rename made from an old version", async () => {
		const	list = (await call(alice, "POST", `/boards/${boardId}/lists`, { name: "Rename me" })).json().list;

		const	renames = await Promise.all([
			call(alice, "PATCH", `/lists/${list.id}`, { name: "Alice's name", version: list.version }),
			call(bob, "PATCH", `/lists/${list.id}`, { name: "Bob's name", version: list.version })
		]);

		expect(renames.map((response) => response.statusCode).sort()).toEqual([200, 409]);
		expect(renames.find((response) => response.statusCode === 409)!.json().error).toBe("LIST_VERSION_CONFLICT");
		expect(await call(alice, "DELETE", `/lists/${list.id}`).then((response) => response.statusCode)).toBe(200);
	});

	it("rolls a failed reorder back without leaving shifted positions", async () => {
		const	before = (await call(alice, "GET", `/boards/${boardId}/lists?limit=100`)).json().lists;
		const	ids = before.map((list: { id: string }) => list.id);

		// Un trigger hace fallar la segunda fase del reorder (las posiciones finales),
		// cuando la primera ya ha movido todas las listas a posiciones negativas.
		await prisma.$executeRawUnsafe(`
			CREATE FUNCTION fail_reorder() RETURNS trigger AS $$
			BEGIN RAISE EXCEPTION 'simulated failure'; END $$ LANGUAGE plpgsql`);
		await prisma.$executeRawUnsafe(`
			CREATE TRIGGER fail_reorder BEFORE UPDATE ON board_lists
			FOR EACH ROW WHEN (OLD.position < 0 AND NEW.position > 0) EXECUTE FUNCTION fail_reorder()`);
		try {
			const	failed = await call(alice, "POST", `/boards/${boardId}/lists/reorder`, { listIds: [...ids].reverse() });

			expect(failed.statusCode).toBe(500);
		} finally {
			await prisma.$executeRawUnsafe("DROP TRIGGER fail_reorder ON board_lists");
			await prisma.$executeRawUnsafe("DROP FUNCTION fail_reorder()");
		}
		const	after = (await call(alice, "GET", `/boards/${boardId}/lists?limit=100`)).json().lists;
		expect(after.map((list: { id: string; position: number; version: number }) => [list.id, list.position, list.version]))
			.toEqual(before.map((list: { id: string; position: number; version: number }) => [list.id, list.position, list.version]));

		// Dos reordenaciones a la vez: se aplican una detrás de otra, sin choques.
		const	both = await Promise.all([
			call(alice, "POST", `/boards/${boardId}/lists/reorder`, { listIds: [...ids].reverse() }),
			call(bob, "POST", `/boards/${boardId}/lists/reorder`, { listIds: ids })
		]);
		expect(both.map((response) => response.statusCode)).toEqual([200, 200]);
		expect(await duplicatedActivePositions()).toEqual([]);
	});
});
