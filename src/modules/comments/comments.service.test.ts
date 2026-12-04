import { describe, it, expect, beforeEach, vi } from "vitest";
import { CommentsService } from "./comments.service.js";
import { InMemoryCommentsRepository } from "./comments.repository.js";
import { NOTIFICATION_TYPES } from "../notifications/notifications.types.js";
import type { CardsService } from "../cards/cards.service.js";
import type { NotificationsService, NotifyInput } from "../notifications/notifications.service.js";
import type { Comment, CommentsRepository } from "./comments.repository.js";
import type { Card } from "../cards/cards.types.js";

// ---------------------------------------------------------------------------
// Test doubles
// ---------------------------------------------------------------------------

const	ACTOR = "user-actor";
const	BOB = "user-bob";
const	CAROL = "user-carol";

/**
 * Minimal CardsService stub: only `getCardForUser` is used by CommentsService.
 * Each test configures the Card returned, so we don't need a real repository.
 */
function	makeFakeCardsService()
{
	let	getCardForUser;

	getCardForUser = vi.fn<
		(cardId: string, actorUserId: string, permission?: "read" | "write") => Promise<Card>
	>();
	return { getCardForUser } as unknown as CardsService & {
		getCardForUser: ReturnType<typeof vi.fn>;
	};
}

function	makeFakeNotificationsService()
{
	let	notify;
	let	notifyMany;

	notify = vi.fn<(input: NotifyInput) => Promise<void>>().mockResolvedValue(undefined);
	notifyMany = vi.fn<(inputs: NotifyInput[]) => Promise<void>>().mockResolvedValue(undefined);
	return { notify, notifyMany } as unknown as NotificationsService & {
		notify: ReturnType<typeof vi.fn>;
		notifyMany: ReturnType<typeof vi.fn>;
	};
}

function	makeCard(overrides: Partial<Card> = {}): Card
{
	return {
		id: "card-1",
		listId: "list-1",
		createdById: "creator",
		title: "Fix login",
		priority: "Low",
		description: null,
		position: 1000,
		dueDate: null,
		version: 0,
		assigneeIds: [],
		createdAt: new Date("2026-01-01T00:00:00Z"),
		updatedAt: new Date("2026-01-01T00:00:00Z"),
		archivedAt: null,
		...overrides,
	};
}

type	Context = {
	service: CommentsService;
	repository: CommentsRepository;
	cards: ReturnType<typeof makeFakeCardsService>;
	notifications: ReturnType<typeof makeFakeNotificationsService>;
};

function	setup(repository: CommentsRepository = new InMemoryCommentsRepository()): Context
{
	let	cards;
	let	notifications;
	let	service;

	cards = makeFakeCardsService();
	notifications = makeFakeNotificationsService();
	service = new CommentsService(repository, cards, notifications);
	return { service, repository, cards, notifications };
}

// ---------------------------------------------------------------------------
// list
// ---------------------------------------------------------------------------

describe("CommentsService.list", () =>
{
	it("checks read access, then returns the repository's list", async () =>
	{
		const	ctx = setup();

		ctx.cards.getCardForUser.mockResolvedValueOnce(makeCard());
		await ctx.repository.create("card-1", "u1", "first");
		await ctx.repository.create("card-1", "u2", "second");

		const	comments = await ctx.service.list("card-1", ACTOR);

		expect(ctx.cards.getCardForUser).toHaveBeenCalledWith("card-1", ACTOR);
		expect(comments).toHaveLength(2);
		expect(comments.map((c) => c.content)).toEqual(["first", "second"]);
	});

	it("propagates CardsService errors (card not found / forbidden)", async () =>
	{
		const	ctx = setup();

		ctx.cards.getCardForUser.mockRejectedValueOnce(new Error("forbidden"));
		await expect(ctx.service.list("card-1", ACTOR)).rejects.toThrow("forbidden");
	});
});

// ---------------------------------------------------------------------------
// create — notifications
// ---------------------------------------------------------------------------

describe("CommentsService.create", () =>
{
	it("checks write access, creates the comment, returns it", async () =>
	{
		const	ctx = setup();

		ctx.cards.getCardForUser.mockResolvedValueOnce(makeCard());

		const	comment = await ctx.service.create("card-1", ACTOR, "  hello world  ");

		expect(ctx.cards.getCardForUser).toHaveBeenCalledWith("card-1", ACTOR, "write");
		expect(comment.content).toBe("  hello world  "); // repo stores raw; route trims via zod
		expect(comment.authorId).toBe(ACTOR);
	});

	it("notifies each assignee plus the card creator (except the author)", async () =>
	{
		const	ctx = setup();
		let	recipients;

		ctx.cards.getCardForUser.mockResolvedValueOnce(
			makeCard({ createdById: "creator", assigneeIds: [BOB, CAROL] })
		);

		await ctx.service.create("card-1", ACTOR, "hi", { username: "actor", displayName: "Actor" });

		recipients = ctx.notifications.notify.mock.calls.map(([input]) => input.userId).sort();
		expect(recipients).toEqual([BOB, CAROL, "creator"].sort());
	});

	it("does NOT notify the author when they are also an assignee", async () =>
	{
		const	ctx = setup();
		let	recipients;

		ctx.cards.getCardForUser.mockResolvedValueOnce(
			makeCard({ createdById: "creator", assigneeIds: [ACTOR, BOB] })
		);

		await ctx.service.create("card-1", ACTOR, "hi");

		recipients = ctx.notifications.notify.mock.calls.map(([input]) => input.userId).sort();
		expect(recipients).toEqual([BOB, "creator"].sort());
	});

	it("does NOT notify the author when they are the card creator", async () =>
	{
		const	ctx = setup();

		ctx.cards.getCardForUser.mockResolvedValueOnce(makeCard({ createdById: ACTOR }));

		await ctx.service.create("card-1", ACTOR, "hi");

		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("deduplicates recipients (creator who is also an assignee gets ONE notification)", async () =>
	{
		const	ctx = setup();
		let	recipients;

		ctx.cards.getCardForUser.mockResolvedValueOnce(
			makeCard({ createdById: BOB, assigneeIds: [BOB, CAROL] })
		);

		await ctx.service.create("card-1", ACTOR, "hi");

		recipients = ctx.notifications.notify.mock.calls.map(([input]) => input.userId);
		expect(recipients.filter((id) => id === BOB)).toHaveLength(1);
		expect(recipients).toContain(CAROL);
		expect(recipients).toHaveLength(2);
	});

	it("sends notifications of type COMMENT_ADDED with card + comment payload", async () =>
	{
		const	ctx = setup();
		let	longContent;

		ctx.cards.getCardForUser.mockResolvedValueOnce(
			makeCard({ createdById: "creator", assigneeIds: [BOB] })
		);

		longContent = "x".repeat(200);
		await ctx.service.create("card-1", ACTOR, longContent, {
			username: "actor",
			displayName: "Actor Name",
		});

		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				actorId: ACTOR,
				type: NOTIFICATION_TYPES.COMMENT_ADDED,
				entityType: "card",
				entityId: "card-1",
				payload: expect.objectContaining({
					cardId: "card-1",
					cardTitle: "Fix login",
					commentPreview: "x".repeat(120), // truncated
					actorUsername: "actor",
					actorDisplayName: "Actor Name",
				}),
			})
		);
	});

	it("trims whitespace in the preview but keeps the stored comment intact", async () =>
	{
		const	ctx = setup();
		let	comment;
		let	call;

		ctx.cards.getCardForUser.mockResolvedValueOnce(makeCard({ assigneeIds: [BOB] }));

		comment = await ctx.service.create("card-1", ACTOR, "   spaced   ");

		// The repository stores raw content; the notification preview is trimmed.
		expect(comment.content).toBe("   spaced   ");
		call = ctx.notifications.notify.mock.calls[0][0] as NotifyInput;
		expect((call.payload as { commentPreview: string }).commentPreview).toBe("spaced");
	});

	it("fires no notifications when there are no recipients", async () =>
	{
		const	ctx = setup();

		ctx.cards.getCardForUser.mockResolvedValueOnce(makeCard({ createdById: ACTOR, assigneeIds: [] }));

		await ctx.service.create("card-1", ACTOR, "hi");

		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("does NOT fail the request if NotificationsService.notify rejects", async () =>
	{
		const	ctx = setup();
		let	comment;

		// `create` uses `void this.notificationsService.notify(...)` so a delivery
		// error must not bubble up. The comment is still returned.
		ctx.cards.getCardForUser.mockResolvedValueOnce(makeCard({ assigneeIds: [BOB] }));
		ctx.notifications.notify.mockRejectedValueOnce(new Error("WS down"));

		comment = await ctx.service.create("card-1", ACTOR, "hi");
		expect(comment).toBeDefined();
		// We can't assert "no unhandled rejection" here reliably; the key point is
		// that `create` resolves. If the promise leaked, this test would flake under
		// vitest's --reporter=verbose with unhandled rejection reporting.
	});
});

// ---------------------------------------------------------------------------
// update
// ---------------------------------------------------------------------------

describe("CommentsService.update", () =>
{
	it("checks write access, updates the comment, returns it", async () =>
	{
		const	ctx = setup();
		let	created;
		let	updated;

		ctx.cards.getCardForUser.mockResolvedValue(makeCard());
		created = await ctx.repository.create("card-1", ACTOR, "before");

		updated = await ctx.service.update("card-1", created.id, ACTOR, "after");

		expect(ctx.cards.getCardForUser).toHaveBeenCalledWith("card-1", ACTOR, "write");
		expect(updated?.content).toBe("after");
	});

	it("throws COMMENT_NOT_FOUND if the comment does not exist", async () =>
	{
		const	ctx = setup();

		ctx.cards.getCardForUser.mockResolvedValue(makeCard());
		await expect(
			ctx.service.update("card-1", "missing", ACTOR, "x")
		).rejects.toMatchObject({ code: "COMMENT_NOT_FOUND" });
	});

	it("throws COMMENT_NOT_FOUND if the comment belongs to a different card", async () =>
	{
		const	ctx = setup();
		let	created;

		ctx.cards.getCardForUser.mockResolvedValue(makeCard());
		created = await ctx.repository.create("other-card", ACTOR, "before");

		await expect(
			ctx.service.update("card-1", created.id, ACTOR, "after")
		).rejects.toMatchObject({ code: "COMMENT_NOT_FOUND" });
	});
});

// ---------------------------------------------------------------------------
// delete
// ---------------------------------------------------------------------------

describe("CommentsService.delete", () =>
{
	it("soft-deletes the comment, checks write access first", async () =>
	{
		const	ctx = setup();
		let	created;
		let	list;

		ctx.cards.getCardForUser.mockResolvedValue(makeCard());
		created = await ctx.repository.create("card-1", ACTOR, "x");

		await ctx.service.delete("card-1", created.id, ACTOR);

		expect(ctx.cards.getCardForUser).toHaveBeenCalledWith("card-1", ACTOR, "write");
		list = await ctx.repository.list("card-1");
		expect(list.map((c) => c.id)).not.toContain(created.id);
	});

	it("throws COMMENT_NOT_FOUND for missing comment", async () =>
	{
		const	ctx = setup();

		ctx.cards.getCardForUser.mockResolvedValue(makeCard());
		await expect(
			ctx.service.delete("card-1", "missing", ACTOR)
		).rejects.toMatchObject({ code: "COMMENT_NOT_FOUND" });
	});

	it("throws COMMENT_NOT_FOUND for a comment on a different card", async () =>
	{
		const	ctx = setup();
		let	created;

		ctx.cards.getCardForUser.mockResolvedValue(makeCard());
		created = await ctx.repository.create("other-card", ACTOR, "x");

		await expect(
			ctx.service.delete("card-1", created.id, ACTOR)
		).rejects.toMatchObject({ code: "COMMENT_NOT_FOUND" });
	});
});

// ---------------------------------------------------------------------------
// InMemoryCommentsRepository — contract checks
// ---------------------------------------------------------------------------

describe("InMemoryCommentsRepository — contract", () =>
{
	it("findById returns a snapshot, not the live object (mutation-safe)", async () =>
	{
		let	repo;
		let	created;
		let	snapshot;

		repo = new InMemoryCommentsRepository();
		created = await repo.create("card-1", "u1", "hello");

		snapshot = await repo.findById(created.id);
		expect(snapshot).not.toBeNull();

		// Update through the repository.
		await repo.update(created.id, "changed");

		// The previously returned snapshot must NOT reflect the change — Prisma
		// behaves this way because each query returns a fresh object.
		expect(snapshot!.content).toBe("hello");
	});

	it("update returns null after soft-delete", async () =>
	{
		let	repo;
		let	created;

		repo = new InMemoryCommentsRepository();
		created = await repo.create("card-1", "u1", "hello");
		await repo.delete(created.id);
		await expect(repo.update(created.id, "x")).resolves.toBeNull();
	});

	it("list excludes soft-deleted comments", async () =>
	{
		let	repo;
		let	a;
		let	b;
		let	list;

		repo = new InMemoryCommentsRepository();
		a = await repo.create("card-1", "u1", "a");
		b = await repo.create("card-1", "u1", "b");
		await repo.delete(a.id);

		list = await repo.list("card-1");
		expect(list.map((c) => c.id)).toEqual([b.id]);
	});
});
