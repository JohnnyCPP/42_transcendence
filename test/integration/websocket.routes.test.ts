import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { buildApp } from "../../src/app.js";

type App = Awaited<ReturnType<typeof buildApp>>;

// Abre un WebSocket contra la app y guarda los mensajes desde el primer
// instante (onInit), para no perder el "ready" que el servidor envía al conectar.
async	function	connect(app: App, cookie?: string)
{
	const	inbox: any[] = [];
	const	waiters: Array<{ match: (m: any) => boolean; resolve: (m: any) => void }> = [];
	let		closed: Promise<{ code: number; reason: string }> = Promise.resolve({ code: 0, reason: "" });

	const	ws = await app.injectWS("/ws", cookie ? { headers: { cookie } } : {}, {
		onInit(socket)
		{
			closed = new Promise((resolve) => socket.once("close", (code, reason) => resolve({ code, reason: reason.toString() })));
			socket.on("message", (raw) => {
				const	message = JSON.parse(raw.toString());
				const	index = waiters.findIndex((w) => w.match(message));

				if (index === -1)
					return void inbox.push(message);
				waiters.splice(index, 1)[0].resolve(message);
			});
		}
	});

	return {
		ws,
		closed: () => closed,
		next(match: (m: any) => boolean = () => true): Promise<any>
		{
			const	index = inbox.findIndex(match);

			if (index !== -1)
				return Promise.resolve(inbox.splice(index, 1)[0]);
			return new Promise((resolve) => waiters.push({ match, resolve }));
		},
		// Como next, pero sin esperar: lo que ya ha llegado o undefined.
		take(match: (m: any) => boolean): any
		{
			const	index = inbox.findIndex(match);

			return index === -1 ? undefined : inbox.splice(index, 1)[0];
		}
	};
}

describe("websocket", () => {
	let	app: App;
	let	ownerCookie: string;
	let	ownerId: string;
	let	memberCookie: string;
	let	memberId: string;
	let	strangerCookie: string;
	let	boardId: string;
	let	orgId: string;

	beforeAll(async () => {
		const	cookieName = process.env.SESSION_COOKIE_NAME ?? "sid";

		app = await buildApp();
		await app.ready();
		const	owner = await app.testContext.usersService.createUser({ username: "ws-owner" });
		const	member = await app.testContext.usersService.createUser({ username: "ws-member" });
		const	stranger = await app.testContext.usersService.createUser({ username: "ws-stranger" });
		ownerId = owner.id;
		memberId = member.id;
		ownerCookie = `${cookieName}=${(await app.testContext.sessionsService.createSession({ userId: owner.id })).token}`;
		memberCookie = `${cookieName}=${(await app.testContext.sessionsService.createSession({ userId: member.id })).token}`;
		strangerCookie = `${cookieName}=${(await app.testContext.sessionsService.createSession({ userId: stranger.id })).token}`;
		// El owner crea una organización con un tablero y añade a "member" a la organización.
		// "stranger" no pertenece a ella, así que no puede ver el tablero.
		const	org = await app.testContext.organizationsService.createOrganization({ name: "WS org", createdByUserId: owner.id });
		const	board = await app.inject({ method: "POST", url: `/api/v1/organizations/${org.id}/boards`, headers: { cookie: ownerCookie }, payload: { name: "Board" } });
		boardId = board.json().board.id;
		orgId = org.id;
		const	added = await app.inject({ method: "PUT", url: `/api/v1/organizations/${org.id}/members/${member.id}`, headers: { cookie: ownerCookie }, payload: { role: "member" } });
		expect(added.statusCode).toBe(200);
	});

	afterAll(async () => { await app.close(); });

	it("accepts a valid session cookie and sends ready", async () => {
		const	client = await connect(app, ownerCookie);

		expect(await client.next()).toEqual({ type: "ready", user: { id: ownerId, username: "ws-owner", displayName: null, avatarUrl: null }, socketId: expect.any(String) });
		client.ws.terminate();
	});

	it("tracks connected sockets and records pongs for the heartbeat", async () => {
		const	sockets = app.testContext.boardRooms.sockets;
		const	existing = new Set(sockets);
		const	client = await connect(app, ownerCookie);

		await client.next((m) => m.type === "ready");
		// El socket del servidor de esta conexión es el único que no estaba antes.
		const	server = [...sockets].find((socket) => !existing.has(socket))!;
		const	before = server.lastPongAt;

		// injectWS crea el cliente sin autoPong: aquí se contesta a mano, como haría el navegador.
		client.ws.on("ping", () => client.ws.pong());
		await new Promise((resolve) => setTimeout(resolve, 5));
		await new Promise<void>((resolve) => { server.once("pong", () => resolve()); server.ping(); });
		expect(server.lastPongAt).toBeGreaterThan(before);
		client.ws.terminate();
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(sockets.has(server)).toBe(false);
	});

	it("closes with 4401 when the cookie is missing or invalid", async () => {
		const	missing = await connect(app);
		const	invalid = await connect(app, "sid=not-a-real-token");

		expect(await missing.closed()).toEqual({ code: 4401, reason: "Unauthorized" });
		expect(await invalid.closed()).toEqual({ code: 4401, reason: "Unauthorized" });
	});

	it("rejects subscriptions to boards the user is not a member of", async () => {
		const	client = await connect(app, strangerCookie);

		await client.next((m) => m.type === "ready");
		client.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		expect(await client.next()).toMatchObject({ type: "error", code: "BOARD_FORBIDDEN", boardId });
		client.ws.terminate();
	});

	it("rejects malformed messages without closing the socket", async () => {
		const	client = await connect(app, ownerCookie);

		await client.next((m) => m.type === "ready");
		client.ws.send("not json");
		expect(await client.next()).toMatchObject({ type: "error", code: "INVALID_JSON" });
		client.ws.send(JSON.stringify({ type: "dance" }));
		expect(await client.next()).toMatchObject({ type: "error", code: "INVALID_MESSAGE" });
		client.ws.terminate();
	});

	it("closes with 1009 when a message is larger than 64 KiB", async () => {
		const	client = await connect(app, ownerCookie);

		await client.next((m) => m.type === "ready");
		client.ws.send(JSON.stringify({ type: "subscribe:board", boardId: "x".repeat(64 * 1024) }));
		expect((await client.closed()).code).toBe(1009);
	});

	it("announces presence:joined and presence:left to the room", async () => {
		const	first = await connect(app, ownerCookie);
		const	second = await connect(app, memberCookie);

		await first.next((m) => m.type === "ready");
		await second.next((m) => m.type === "ready");
		first.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		await first.next((m) => m.type === "presence:list");
		second.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		const	state = await second.next((m) => m.type === "presence:list");
		expect(state.users.map((u: any) => u.username).sort()).toEqual(["ws-member", "ws-owner"]);
		expect(await first.next((m) => m.type === "presence:joined")).toMatchObject({ boardId, user: { username: "ws-member" } });
		second.ws.terminate();
		expect(await first.next((m) => m.type === "presence:left")).toEqual({ type: "presence:left", boardId, userId: memberId });
		first.ws.terminate();
	});

	it("treats several tabs of the same user as a single presence", async () => {
		const	watcher = await connect(app, ownerCookie);
		const	tabA = await connect(app, memberCookie);
		const	tabB = await connect(app, memberCookie);

		for (const client of [watcher, tabA, tabB])
			await client.next((m) => m.type === "ready");
		watcher.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		await watcher.next((m) => m.type === "presence:list");
		tabA.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		await tabA.next((m) => m.type === "presence:list");
		expect(await watcher.next((m) => m.type === "presence:joined")).toMatchObject({ user: { username: "ws-member" } });
		// La segunda pestaña no es un usuario nuevo: el watcher no recibe otro joined
		// y la lista de presencia no repite al usuario.
		tabB.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		const	state = await tabB.next((m) => m.type === "presence:list");
		expect(state.users.map((u: any) => u.username).sort()).toEqual(["ws-member", "ws-owner"]);
		// Cerrar una pestaña no es "irse": solo al cerrar la última llega presence:left.
		const	presenceChange = watcher.next((m) => m.type === "presence:joined" || m.type === "presence:left");
		tabA.ws.terminate();
		expect(await Promise.race([presenceChange, new Promise((resolve) => setTimeout(() => resolve("nothing"), 100))])).toBe("nothing");
		tabB.ws.send(JSON.stringify({ type: "unsubscribe:board", boardId }));
		expect(await presenceChange).toEqual({ type: "presence:left", boardId, userId: memberId });
		tabB.ws.terminate();
		watcher.ws.terminate();
	});

	// Story 9.1: cada usuario presente lleva su avatar y la hora a la que entró.

	it("sends each present user with avatar and joinedAt, kept across tabs", async () => {
		await app.testContext.usersService.replaceAvatar(memberId, null, "/api/v1/avatars/member.png");
		const	watcher = await connect(app, ownerCookie);
		const	tabA = await connect(app, memberCookie);
		const	tabB = await connect(app, memberCookie);
		const	stranger = await connect(app, strangerCookie);

		for (const client of [watcher, tabA, tabB, stranger])
			await client.next((m) => m.type === "ready");
		watcher.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		await watcher.next((m) => m.type === "presence:list");
		tabA.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		await tabA.next((m) => m.type === "presence:list");
		const	joined = await watcher.next((m) => m.type === "presence:joined");
		expect(joined.user).toEqual({ id: memberId, username: "ws-member", displayName: null, avatarUrl: "/api/v1/avatars/member.png", joinedAt: expect.any(String) });
		expect(Date.now() - Date.parse(joined.user.joinedAt)).toBeLessThan(2000);
		// La segunda pestaña ve la misma entrada: no se "vuelve a entrar".
		tabB.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		const	list = await tabB.next((m) => m.type === "presence:list");
		expect(list.users.filter((u: any) => u.id === memberId)).toEqual([joined.user]);
		// Alguien de fuera del tablero no puede entrar en la sala ni recibe nada de ella.
		stranger.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		expect(await stranger.next()).toMatchObject({ type: "error", code: "BOARD_FORBIDDEN" });
		for (const client of [watcher, tabA, tabB, stranger])
			client.ws.terminate();
		await app.testContext.usersService.replaceAvatar(memberId, "/api/v1/avatars/member.png", null);
	});

	// Story 5.3: eventos de listas y tarjetas.

	// Conecta al owner, lo suscribe al tablero indicado y devuelve el cliente.
	async	function	subscribedOwner(board = boardId)
	{
		const	client = await connect(app, ownerCookie);

		await client.next((m) => m.type === "ready");
		client.ws.send(JSON.stringify({ type: "subscribe:board", boardId: board }));
		await client.next((m) => m.type === "presence:list");
		return client;
	}

	function	api(method: "POST" | "PATCH" | "DELETE", url: string, payload?: object, cookie = ownerCookie)
	{
		return app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload ? { payload } : {}) });
	}

	it("broadcasts list events to the board room", async () => {
		const	client = await subscribedOwner();
		const	created = await api("POST", `/boards/${boardId}/lists`, { name: "Doing" });
		const	listId = created.json().list.id;

		expect(await client.next((m) => m.type === "list:created")).toEqual({ type: "list:created", boardId, list: created.json().list, entityId: listId, actorUserId: ownerId, timestamp: expect.any(String) });
		await api("PATCH", `/lists/${listId}`, { name: "In progress" });
		expect(await client.next((m) => m.type === "list:updated")).toMatchObject({ boardId, list: { id: listId, name: "In progress" } });
		await api("DELETE", `/lists/${listId}`);
		expect(await client.next((m) => m.type === "list:deleted")).toEqual({ type: "list:deleted", boardId, listId, entityId: listId, actorUserId: ownerId, timestamp: expect.any(String) });
		client.ws.terminate();
	});

	it("broadcasts a list:updated for every list when lists are reordered", async () => {
		const	first = (await api("POST", `/boards/${boardId}/lists`, { name: "First" })).json().list.id;
		const	second = (await api("POST", `/boards/${boardId}/lists`, { name: "Second" })).json().list.id;
		const	client = await subscribedOwner();
		const	active = (await app.inject({ method: "GET", url: `/api/v1/boards/${boardId}/lists?limit=100`, headers: { cookie: ownerCookie } })).json();
		const	listIds = (active.lists ?? active.items).map((list: { id: string }) => list.id).reverse();
		const	reordered = await api("POST", `/boards/${boardId}/lists/reorder`, { listIds });

		expect(reordered.statusCode).toBe(200);
		const	updated = [];
		for (let i = 0; i < listIds.length; i += 1)
			updated.push((await client.next((m) => m.type === "list:updated")).list.id);
		expect(updated.sort()).toEqual([...listIds].sort());
		expect(listIds).toEqual(expect.arrayContaining([first, second]));
		client.ws.terminate();
	});

	it("broadcasts card events to the board room", async () => {
		const	client = await subscribedOwner();
		const	listA = (await api("POST", `/boards/${boardId}/lists`, { name: "A" })).json().list.id;
		const	listB = (await api("POST", `/boards/${boardId}/lists`, { name: "B" })).json().list.id;
		const	created = await api("POST", `/lists/${listA}/cards`, { title: "Live" });
		const	cardId = created.json().card.id;

		expect(await client.next((m) => m.type === "card:created")).toEqual({ type: "card:created", boardId, card: created.json().card, entityId: cardId, actorUserId: ownerId, timestamp: expect.any(String) });
		await api("PATCH", `/cards/${cardId}`, { title: "Live edit" });
		expect(await client.next((m) => m.type === "card:updated")).toMatchObject({ boardId, card: { id: cardId, title: "Live edit" } });
		await api("POST", `/cards/${cardId}/move`, { targetListId: listB });
		expect(await client.next((m) => m.type === "card:moved")).toMatchObject({ boardId, fromListId: listA, card: { id: cardId, listId: listB } });
		await api("DELETE", `/cards/${cardId}`);
		expect(await client.next((m) => m.type === "card:deleted")).toEqual({ type: "card:deleted", boardId, cardId, listId: listB, entityId: cardId, actorUserId: ownerId, timestamp: expect.any(String) });
		client.ws.terminate();
	});

	it("removes a card from the source board when it moves to another board", async () => {
		const	otherBoard = (await api("POST", `/organizations/${orgId}/boards`, { name: "Other board" })).json().board.id;
		const	source = (await api("POST", `/boards/${boardId}/lists`, { name: "Source" })).json().list.id;
		const	target = (await api("POST", `/boards/${otherBoard}/lists`, { name: "Target" })).json().list.id;
		const	cardId = (await api("POST", `/lists/${source}/cards`, { title: "Traveller" })).json().card.id;
		const	sourceWatcher = await subscribedOwner(boardId);
		const	targetWatcher = await subscribedOwner(otherBoard);

		await api("POST", `/cards/${cardId}/move`, { targetListId: target });
		expect(await sourceWatcher.next((m) => m.type === "card:deleted")).toEqual({ type: "card:deleted", boardId, cardId, listId: source, entityId: cardId, actorUserId: ownerId, timestamp: expect.any(String) });
		expect(await targetWatcher.next((m) => m.type === "card:moved")).toMatchObject({ boardId: otherBoard, fromListId: source, card: { id: cardId, listId: target } });
		sourceWatcher.ws.terminate();
		targetWatcher.ws.terminate();
	});

	it("does not publish when the change is rejected", async () => {
		const	client = await subscribedOwner();
		const	listId = (await api("POST", `/boards/${boardId}/lists`, { name: "Guarded" })).json().list.id;

		await client.next((m) => m.type === "list:created");
		const	denied = await api("POST", `/lists/${listId}/cards`, { title: "Intruder" }, strangerCookie);
		expect(denied.statusCode).toBe(404);
		// Un cambio permitido después sirve de marca: si el rechazado hubiera publicado
		// algo, habría llegado antes que este.
		await api("PATCH", `/lists/${listId}`, { name: "Guarded!" });
		expect(await client.next((m) => m.type.startsWith("card:") || m.type.startsWith("list:"))).toMatchObject({ type: "list:updated", list: { name: "Guarded!" } });
		client.ws.terminate();
	});

	// Story 9.2: el sobre de cada evento y quién no lo recibe.

	// Conecta, guarda el socketId que llega en "ready" y suscribe al tablero.
	async	function	subscribed(cookie: string, board = boardId)
	{
		const	client = await connect(app, cookie);
		const	{ socketId } = await client.next((m) => m.type === "ready");

		client.ws.send(JSON.stringify({ type: "subscribe:board", boardId: board }));
		await client.next((m) => m.type === "presence:list");
		return { client, socketId: socketId as string };
	}

	it("delivers a card created by one member to another within 1 second, with actor and timestamp", async () => {
		const	{ client: member } = await subscribed(memberCookie);
		const	listId = (await api("POST", `/boards/${boardId}/lists`, { name: "Live 9.2" })).json().list.id;
		await member.next((m) => m.type === "list:created" && m.entityId === listId);

		const	startedAt = Date.now();
		const	created = await api("POST", `/lists/${listId}/cards`, { title: "From A" });
		const	event = await member.next((m) => m.type === "card:created");
		const	card = created.json().card;

		expect(Date.now() - startedAt).toBeLessThan(1000);
		expect(event).toEqual({ type: "card:created", boardId, card, entityId: card.id, actorUserId: ownerId, timestamp: expect.any(String) });
		expect(Math.abs(Date.parse(event.timestamp) - startedAt)).toBeLessThan(1000);
		await api("POST", `/cards/${card.id}/move`, { targetListId: listId });
		expect(await member.next((m) => m.type === "card:moved")).toMatchObject({ entityId: card.id, actorUserId: ownerId, card: { id: card.id, listId } });
		member.ws.terminate();
	});

	it("skips the socket that made the change but not the other tabs of the same user", async () => {
		const	origin = await subscribed(ownerCookie);
		const	otherTab = await subscribed(ownerCookie);
		const	listId = (await api("POST", `/boards/${boardId}/lists`, { name: "Origin" })).json().list.id;
		const	headers = { cookie: ownerCookie, "x-socket-id": origin.socketId };

		await origin.client.next((m) => m.type === "list:created" && m.entityId === listId);
		await otherTab.client.next((m) => m.type === "list:created" && m.entityId === listId);
		const	fromOrigin = await app.inject({ method: "POST", url: `/api/v1/lists/${listId}/cards`, headers, payload: { title: "Mine" } });
		expect(fromOrigin.statusCode).toBe(200);
		expect(await otherTab.client.next((m) => m.type === "card:created")).toMatchObject({ entityId: fromOrigin.json().card.id });
		// Un cambio sin cabecera sirve de marca: si el origen hubiera recibido el
		// primero, le llegaría antes que este.
		const	marker = (await api("POST", `/lists/${listId}/cards`, { title: "Marker" })).json().card.id;
		expect(await origin.client.next((m) => m.type === "card:created")).toMatchObject({ entityId: marker });
		origin.client.ws.terminate();
		otherTab.client.ws.terminate();
	});

	it("ignores an X-Socket-Id that belongs to another user", async () => {
		const	member = await subscribed(memberCookie);
		const	listId = (await api("POST", `/boards/${boardId}/lists`, { name: "Spoof" })).json().list.id;

		await member.client.next((m) => m.type === "list:created" && m.entityId === listId);
		// El owner manda el socketId del member: el member tiene que seguir recibiendo el evento.
		const	created = await app.inject({ method: "POST", url: `/api/v1/lists/${listId}/cards`, headers: { cookie: ownerCookie, "x-socket-id": member.socketId }, payload: { title: "Spoofed" } });
		expect(await member.client.next((m) => m.type === "card:created")).toMatchObject({ entityId: created.json().card.id });
		member.client.ws.terminate();
	});

	// Story 5.4: limpieza al caerse un socket y vuelta tras reconectar.

	it("removes a dropped socket from every room within 5 seconds and lets it resubscribe", async () => {
		const	otherBoard = (await api("POST", `/organizations/${orgId}/boards`, { name: "Second board" })).json().board.id;
		const	watchers = [await subscribedOwner(boardId), await subscribedOwner(otherBoard)];
		const	dropped = await connect(app, memberCookie);

		await dropped.next((m) => m.type === "ready");
		for (const board of [boardId, otherBoard])
		{
			dropped.ws.send(JSON.stringify({ type: "subscribe:board", boardId: board }));
			await dropped.next((m) => m.type === "presence:list" && m.boardId === board);
		}
		for (const watcher of watchers)
			await watcher.next((m) => m.type === "presence:joined");

		// terminate() corta sin cierre limpio, como una pestaña que se cuelga o un proxy que se cae.
		const	startedAt = Date.now();
		dropped.ws.terminate();
		const	left = await Promise.all(watchers.map((watcher) => watcher.next((m) => m.type === "presence:left")));
		expect(Date.now() - startedAt).toBeLessThan(5000);
		expect(left.map((m) => m.boardId)).toEqual([boardId, otherBoard]);
		expect(left.every((m) => m.userId === memberId)).toBe(true);

		// El cliente reconectado vuelve a suscribirse y los demás lo ven entrar otra vez.
		const	reconnected = await connect(app, memberCookie);
		await reconnected.next((m) => m.type === "ready");
		reconnected.ws.send(JSON.stringify({ type: "subscribe:board", boardId }));
		const	state = await reconnected.next((m) => m.type === "presence:list");
		expect(state.users.map((u: any) => u.username).sort()).toEqual(["ws-member", "ws-owner"]);
		expect(await watchers[0].next((m) => m.type === "presence:joined")).toMatchObject({ boardId, user: { username: "ws-member" } });
		reconnected.ws.terminate();
		for (const watcher of watchers)
			watcher.ws.terminate();
	});

	// Story 9.4: "X está editando esta tarjeta".

	async	function	joinBoard(cookie: string, board = boardId)
	{
		const	client = await connect(app, cookie);

		await client.next((m) => m.type === "ready");
		client.ws.send(JSON.stringify({ type: "subscribe:board", boardId: board }));
		const	list = await client.next((m) => m.type === "presence:list");
		return Object.assign(client, { list });
	}

	// Una tarjeta nueva en una lista nueva del tablero indicado.
	async	function	newCard(board = boardId)
	{
		const	listId = (await api("POST", `/boards/${board}/lists`, { name: "Editing" })).json().list.id;

		return (await api("POST", `/lists/${listId}/cards`, { title: "Edit me" })).json().card.id as string;
	}

	const	editing = (type: "start" | "stop", cardId: string, board = boardId) =>
		JSON.stringify({ type: `card:editing:${type}`, boardId: board, cardId });
	// Lo que haya llegado en `ms` milisegundos que cumpla `match`, o "nothing".
	const	within = async (client: Awaited<ReturnType<typeof connect>>, match: (m: any) => boolean, ms = 150) => {
		await new Promise((resolve) => setTimeout(resolve, ms));
		return client.take(match) ?? "nothing";
	};
	const	isEditing = (m: any) => m.type.startsWith("card:editing:");

	it("broadcasts card:editing:started once per user and card, and stopped when the modal closes", async () => {
		const	cardId = await newCard();
		const	watcher = await joinBoard(ownerCookie);
		const	editor = await joinBoard(memberCookie);

		editor.ws.send(editing("start", cardId));
		expect(await watcher.next(isEditing)).toEqual({ type: "card:editing:started", boardId, cardId, userId: memberId, username: "ws-member", displayName: "ws-member", avatarUrl: null });
		// Repetir el start (un doble clic, un reenvío) no manda otro aviso.
		editor.ws.send(editing("start", cardId));
		expect(await within(watcher, isEditing)).toBe("nothing");
		// El propio editor no recibe su indicador.
		expect(await within(editor, isEditing)).toBe("nothing");
		// Quien entra después lo ve en presence:list.
		const	late = await joinBoard(ownerCookie);
		expect(late.list.editing).toEqual([{ cardId, userId: memberId, username: "ws-member", displayName: "ws-member", avatarUrl: null }]);
		expect(editor.list.editing).toEqual([]);
		editor.ws.send(editing("stop", cardId));
		for (const client of [watcher, late])
			expect(await client.next(isEditing)).toEqual({ type: "card:editing:stopped", boardId, cardId, userId: memberId });
		expect(await within(editor, isEditing)).toBe("nothing");
		// Un stop repetido tampoco manda nada.
		editor.ws.send(editing("stop", cardId));
		expect(await within(watcher, isEditing)).toBe("nothing");
		for (const client of [watcher, editor, late])
			client.ws.terminate();
	});

	it("keeps the indicator while another tab of the same user has the card open", async () => {
		const	cardId = await newCard();
		const	watcher = await joinBoard(ownerCookie);
		const	tabA = await joinBoard(memberCookie);
		const	tabB = await joinBoard(memberCookie);

		tabA.ws.send(editing("start", cardId));
		tabB.ws.send(editing("start", cardId));
		expect(await watcher.next(isEditing)).toMatchObject({ type: "card:editing:started", cardId, userId: memberId });
		expect(await within(watcher, isEditing)).toBe("nothing");
		// Otra pestaña del mismo usuario no se ve a sí misma editando.
		const	tabC = await joinBoard(memberCookie);
		expect(tabC.list.editing).toEqual([]);
		tabC.ws.terminate();
		tabA.ws.send(editing("stop", cardId));
		expect(await within(watcher, isEditing)).toBe("nothing");
		tabB.ws.send(editing("stop", cardId));
		expect(await watcher.next(isEditing)).toMatchObject({ type: "card:editing:stopped", cardId, userId: memberId });
		for (const client of [watcher, tabA, tabB])
			client.ws.terminate();
	});

	it("stops the previous card when the same socket opens another one", async () => {
		const	[first, second] = [await newCard(), await newCard()];
		const	watcher = await joinBoard(ownerCookie);
		const	editor = await joinBoard(memberCookie);

		editor.ws.send(editing("start", first));
		expect(await watcher.next(isEditing)).toMatchObject({ type: "card:editing:started", cardId: first });
		editor.ws.send(editing("start", second));
		expect(await watcher.next(isEditing)).toMatchObject({ type: "card:editing:stopped", cardId: first });
		expect(await watcher.next(isEditing)).toMatchObject({ type: "card:editing:started", cardId: second });
		watcher.ws.terminate();
		editor.ws.terminate();
	});

	it("clears the indicator when the editor disconnects or leaves the board, before presence:left", async () => {
		const	cardId = await newCard();
		const	watcher = await joinBoard(ownerCookie);
		const	editor = await joinBoard(memberCookie);

		editor.ws.send(editing("start", cardId));
		await watcher.next(isEditing);
		editor.ws.terminate();
		expect(await watcher.next((m) => isEditing(m) || m.type === "presence:left")).toEqual({ type: "card:editing:stopped", boardId, cardId, userId: memberId });
		expect(await watcher.next((m) => m.type === "presence:left")).toMatchObject({ userId: memberId });

		// unsubscribe:board también lo limpia, y quien se suscribe luego no ve nada.
		const	again = await joinBoard(memberCookie);
		await watcher.next((m) => m.type === "presence:joined");
		again.ws.send(editing("start", cardId));
		await watcher.next(isEditing);
		again.ws.send(JSON.stringify({ type: "unsubscribe:board", boardId }));
		expect(await watcher.next(isEditing)).toMatchObject({ type: "card:editing:stopped", cardId });
		expect((await joinBoard(ownerCookie)).list.editing).toEqual([]);
		watcher.ws.terminate();
		again.ws.terminate();
	});

	it("clears the indicator when the card is deleted", async () => {
		const	cardId = await newCard();
		const	watcher = await joinBoard(ownerCookie);
		const	editor = await joinBoard(memberCookie);

		editor.ws.send(editing("start", cardId));
		await watcher.next(isEditing);
		await api("DELETE", `/cards/${cardId}`);
		expect(await watcher.next(isEditing)).toEqual({ type: "card:editing:stopped", boardId, cardId, userId: memberId });
		// El stop del modal que se cierra después ya no manda nada.
		editor.ws.send(editing("stop", cardId));
		expect(await within(watcher, isEditing)).toBe("nothing");
		watcher.ws.terminate();
		editor.ws.terminate();
	});

	it("rejects editing a card without access, from another board or without subscribing", async () => {
		const	cardId = await newCard();
		const	otherBoard = (await api("POST", `/organizations/${orgId}/boards`, { name: "Editing elsewhere" })).json().board.id;
		const	foreignCard = await newCard(otherBoard);
		const	watcher = await joinBoard(ownerCookie);
		const	editor = await joinBoard(memberCookie);
		const	stranger = await connect(app, strangerCookie);
		const	unsubscribed = await connect(app, memberCookie);

		await stranger.next((m) => m.type === "ready");
		await unsubscribed.next((m) => m.type === "ready");
		stranger.ws.send(editing("start", cardId));
		expect(await stranger.next((m) => m.type === "error")).toMatchObject({ code: "CARD_EDIT_FORBIDDEN", boardId });
		// Una tarjeta de otro tablero no se puede anunciar en este.
		editor.ws.send(editing("start", foreignCard));
		expect(await editor.next((m) => m.type === "error")).toMatchObject({ code: "CARD_EDIT_FORBIDDEN", boardId });
		editor.ws.send(editing("start", "missing-card"));
		expect(await editor.next((m) => m.type === "error")).toMatchObject({ code: "CARD_EDIT_FORBIDDEN" });
		unsubscribed.ws.send(editing("start", cardId));
		expect(await unsubscribed.next((m) => m.type === "error")).toMatchObject({ code: "BOARD_NOT_SUBSCRIBED", boardId });
		expect(await within(watcher, isEditing)).toBe("nothing");
		for (const client of [watcher, editor, stranger, unsubscribed])
			client.ws.terminate();
	});

	it("handles a stop sent right after a start in order", async () => {
		const	cardId = await newCard();
		const	watcher = await joinBoard(ownerCookie);
		const	editor = await joinBoard(memberCookie);

		// El start espera a la base de datos; el stop no. Sin procesar en orden, el
		// stop llegaría antes y la tarjeta se quedaría marcada.
		editor.ws.send(editing("start", cardId));
		editor.ws.send(editing("stop", cardId));
		expect(await watcher.next(isEditing)).toMatchObject({ type: "card:editing:started" });
		expect(await watcher.next(isEditing)).toMatchObject({ type: "card:editing:stopped" });
		expect((await joinBoard(ownerCookie)).list.editing).toEqual([]);
		watcher.ws.terminate();
		editor.ws.terminate();
	});
});

// Story 5.5: apagado limpio. Usa su propia app porque la cierra, y un servidor
// real escuchando: los clientes de injectWS no devuelven el frame de cierre.
describe("websocket shutdown", () => {
	it("closes every socket with 1001 on app.close() and finishes quickly", async () => {
		const	cookieName = process.env.SESSION_COOKIE_NAME ?? "sid";
		const	app = await buildApp();
		const	address = await app.listen({ host: "127.0.0.1", port: 0 });
		const	user = await app.testContext.usersService.createUser({ username: "ws-shutdown" });
		const	cookie = `${cookieName}=${(await app.testContext.sessionsService.createSession({ userId: user.id })).token}`;
		const	clients = await Promise.all([0, 1].map(() => new Promise<WebSocket>((resolve) => {
			const	ws = new WebSocket(`${address.replace("http", "ws")}/ws`, { headers: { cookie } });

			ws.once("message", () => resolve(ws));
		})));
		const	closed = clients.map((ws) => new Promise((resolve) => ws.once("close", (code, reason) => resolve({ code, reason: reason.toString() }))));

		const	startedAt = Date.now();
		await app.close();
		expect(Date.now() - startedAt).toBeLessThan(1000);
		expect(await Promise.all(closed)).toEqual(Array(2).fill({ code: 1001, reason: "Server shutting down" }));
		expect(app.testContext.boardRooms.sockets.size).toBe(0);
	});
});
