// Story 5.3: concurrent card moves against real PostgreSQL, and their real-time events.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from '@prisma/client';
import { PrismaCardsRepository } from '../../src/modules/cards/cards.prismaRepository.js';

// The runner sets NODE_ENV=development to use the real Prisma repositories.
if (!process.env.DATABASE_URL?.match(/^postgresql:\/\/local_cards:local_cards_only@127\.0\.0\.1:\d+\/local_cards$/))
	throw new Error("Run this test only through npm run test:cards:integration");
const { buildApp } = await import("../../src/app.js");

type App = Awaited<ReturnType<typeof buildApp>>;

const	CARDS = 10;

describe("card positions under concurrency with PostgreSQL", () => {
	let	app: App;
	let	cookie: string;
	let	boardId: string;
	let	listA: string;
	let	listB: string;

	const	call = (method: "GET" | "POST" | "DELETE" | "PATCH", url: string, payload?: object) =>
		app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload ? { payload } : {}) });
	const	positionsOf = async (listId: string): Promise<number[]> =>
		(await call("GET", `/lists/${listId}/cards?limit=100`)).json().cards.map((card: { position: number }) => card.position);

	beforeAll(async () => {
		app = await buildApp();
		await app.ready();
		const	registered = await app.inject({ method: "POST", url: "/api/v1/register", payload: { username: "cards-owner", email: "cards-owner@example.com", password: "Local test password 123" } });
		expect(registered.statusCode, registered.body).toBe(200);
		cookie = registered.headers["set-cookie"]!.toString().split(";")[0];
		const	org = await call("POST", "/organizations", { name: "Cards org" });
		expect(org.statusCode, org.body).toBe(201);
		boardId = (await call("POST", `/organizations/${org.json().organization.id}/boards`, { name: "Board" })).json().board.id;
		listA = (await call("POST", `/boards/${boardId}/lists`, { name: "A" })).json().list.id;
		listB = (await call("POST", `/boards/${boardId}/lists`, { name: "B" })).json().list.id;
	});

	afterAll(async () => { await app.close(); });

	it('creates and moves cards into positions previously occupied by archived cards', async () => {
		const list = await call('POST', `/boards/${boardId}/lists`, { name: 'Archived card test' });
		const listId = list.json().list.id;
		const first = await call('POST', `/lists/${listId}/cards`, { title: 'Archived' });
		expect(first.statusCode, first.body).toBe(200);
		expect((await call('DELETE', `/cards/${first.json().card.id}`)).statusCode).toBe(200);
		const replacement = await call('POST', `/lists/${listId}/cards`, { title: 'Replacement' });
		expect(replacement.statusCode, replacement.body).toBe(200);
		expect((await call('DELETE', `/cards/${replacement.json().card.id}`)).statusCode).toBe(200);
		const other = await call('POST', `/lists/${listA}/cards`, { title: 'Move into archived position' });
		const moved = await call('POST', `/cards/${other.json().card.id}/move`, { targetListId: listId });
		expect(moved.statusCode, moved.body).toBe(200);
	});

	it('rejects a stale second move of the same card', async () => {
		const thirdList = await call('POST', `/boards/${boardId}/lists`, { name: 'Other destination' });
		const created = await call('POST', `/lists/${listA}/cards`, { title: 'Concurrent move' });
		const card = created.json().card;
		const prisma = new PrismaClient();
		try {
			const repository = new PrismaCardsRepository(prisma);
			const results = await Promise.allSettled([
				repository.move({ cardId: card.id, actorUserId: card.createdById, targetListId: listB }, listA),
				repository.move({ cardId: card.id, actorUserId: card.createdById, targetListId: thirdList.json().list.id }, listA),
			]);
			expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
			const rejected = results.find((result) => result.status === 'rejected');
			expect(rejected?.status === 'rejected' && rejected.reason.code).toBe('CARD_MOVED');
			expect((await call('DELETE', `/cards/${card.id}`)).statusCode).toBe(200);
		} finally { await prisma.$disconnect(); }
	});

	it('does not create a card in a list archived while the request waits', async () => {
		const created = await call('POST', `/boards/${boardId}/lists`, { name: 'Closing list' });
		const listId = created.json().list.id;
		const prisma = new PrismaClient();
		let release!: () => void;
		let locked!: () => void;
		const acquired = new Promise<void>((resolve) => { locked = resolve; });
		const unlock = new Promise<void>((resolve) => { release = resolve; });
		const holding = prisma.$transaction(async (tx) => {
			await tx.$queryRaw`SELECT id FROM board_lists WHERE id = ${listId} FOR UPDATE`;
			locked();
			await unlock;
			await tx.boardList.update({ where: { id: listId }, data: { archivedAt: new Date() } });
		});
		await acquired;
		const pending = call('POST', `/lists/${listId}/cards`, { title: 'Must not be created' });
		try { await new Promise((resolve) => setTimeout(resolve, 250)); }
		finally { release(); await holding; }
		try {
			const response = await pending;
			expect(response.statusCode, response.body).toBe(404);
			expect(await prisma.card.count({ where: { listId } })).toBe(0);
		} finally { await prisma.$disconnect(); }
	});

	it('rejects mutations using an archived card or an outdated location', async () => {
		const created = await call('POST', `/lists/${listA}/cards`, { title: 'Concurrent edits' });
		const card = created.json().card;
		const prisma = new PrismaClient();
		try {
			const repository = new PrismaCardsRepository(prisma);
			await repository.move({ cardId: card.id, actorUserId: card.createdById, targetListId: listB }, listA);
			await expect(repository.update({ cardId: card.id, actorUserId: card.createdById, title: 'Stale edit' }, listA)).rejects.toMatchObject({ code: 'CARD_MOVED' });
			await repository.archive(card.id, listB);
			await expect(repository.move({ cardId: card.id, actorUserId: card.createdById, targetListId: listA }, listB)).rejects.toMatchObject({ code: 'CARD_NOT_FOUND' });
			await expect(repository.update({ cardId: card.id, actorUserId: card.createdById, title: 'Archived edit' }, listB)).rejects.toMatchObject({ code: 'CARD_NOT_FOUND' });
		} finally { await prisma.$disconnect(); }
	});

	it("creates and moves cards concurrently without duplicate positions, publishing one event per move", async () => {
		const	created = await Promise.all(Array.from({ length: CARDS }, (_, i) => call("POST", `/lists/${listA}/cards`, { title: `Card ${i}` })));

		expect(created.map((response) => response.statusCode)).toEqual(Array(CARDS).fill(200));
		expect(new Set(await positionsOf(listA)).size).toBe(CARDS);

		// Un cliente suscrito al tablero recoge los eventos de los movimientos.
		const	moved: Array<{ fromListId: string; card: { id: string; listId: string } }> = [];
		let		subscribed!: () => void;
		const	ready = new Promise<void>((resolve) => { subscribed = resolve; });
		// El listener va en onInit para no perder el "ready" que llega nada más conectar.
		const	ws = await app.injectWS("/ws", { headers: { cookie } }, {
			onInit(socket)
			{
				socket.on("message", (raw) => {
					const	message = JSON.parse(raw.toString());

					if (message.type === "ready")
						socket.send(JSON.stringify({ type: "subscribe:board", boardId }));
					if (message.type === "presence:list")
						subscribed();
					if (message.type === "card:moved")
						moved.push(message);
				});
			}
		});
		await ready;

		// Todas las tarjetas a la misma lista a la vez: cada movimiento calcula su
		// posición como "la última + 1000", así que sin bloqueo chocarían.
		const	moves = await Promise.all(created.map((response) =>
			call("POST", `/cards/${response.json().card.id}/move`, { targetListId: listB })));

		expect(moves.map((response) => response.statusCode)).toEqual(Array(CARDS).fill(200));
		const	positions = await positionsOf(listB);
		expect(positions).toHaveLength(CARDS);
		expect(new Set(positions).size).toBe(CARDS);
		expect(await positionsOf(listA)).toEqual([]);

		await expect.poll(() => moved.length).toBe(CARDS);
		expect(moved.every((event) => event.fromListId === listA && event.card.listId === listB)).toBe(true);
		ws.terminate();
	});
});
