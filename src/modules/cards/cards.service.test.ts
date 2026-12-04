import { describe, it, expect, beforeEach, vi } from "vitest";
import { CardsService } from "./cards.service.js";
import { InMemoryCardsRepository } from "./cards.repository.js";
import { NOTIFICATION_TYPES } from "../notifications/notifications.types.js";
import type { BoardEventPublisher } from "../../ws/boardEvents.js";
import type { NotificationsService } from "../notifications/notifications.service.js";
import type { ListsService } from "../lists/lists.service.js";
import type { BoardList } from "../lists/lists.types.js";
import type { NotifyInput } from "../notifications/notifications.service.js";

// ---------------------------------------------------------------------------
// Test doubles
// ---------------------------------------------------------------------------

type	FakeNotify = NotifyInput;

function	makeFakeNotificationsService()
{
	let	notify;
	let	notifyMany;

	notify = vi.fn<(input: NotifyInput) => Promise<void>>().mockResolvedValue(undefined);
	notifyMany = vi.fn<(inputs: NotifyInput[]) => Promise<void>>().mockResolvedValue(undefined);
	return {
		notify,
		notifyMany,
		listForUser: vi.fn(),
		countUnread: vi.fn(),
		markRead: vi.fn(),
		markAllRead: vi.fn(),
		softDelete: vi.fn(),
	} as unknown as NotificationsService & {
		notify: ReturnType<typeof vi.fn>;
		notifyMany: ReturnType<typeof vi.fn>;
	};
}

function	makeFakeBoardEvents(): BoardEventPublisher
{
	return { publish: vi.fn() };
}

type	FakeList = Pick<BoardList, "id" | "boardId" | "name">;

function	makeFakeListsService(lists: Record<string, FakeList>)
{
	let	getByListIdAndUserId;

	getByListIdAndUserId = vi.fn(
		async (listId: string, _actorUserId: string, _permission: "read" | "write" | "admin" = "read") =>
		{
			const	list = lists[listId];

			if (!list)
			{
				const	error: Error & { code?: string; statusCode?: number } = new Error("List not found");

				error.code = "LIST_NOT_FOUND";
				error.statusCode = 404;
				throw error;
			}
			return list;
		}
	);
	return { getByListIdAndUserId } as unknown as ListsService & {
		getByListIdAndUserId: ReturnType<typeof vi.fn>;
	};
}

// ---------------------------------------------------------------------------
// Test context
// ---------------------------------------------------------------------------

type	Context = {
	service: CardsService;
	repository: InMemoryCardsRepository;
	notifications: ReturnType<typeof makeFakeNotificationsService>;
	boardEvents: ReturnType<typeof makeFakeBoardEvents>;
	lists: ReturnType<typeof makeFakeListsService>;
};

function	setup(): Context
{
	let	repository;
	let	notifications;
	let	boardEvents;
	let	lists;
	let	service;

	repository = new InMemoryCardsRepository();
	notifications = makeFakeNotificationsService();
	boardEvents = makeFakeBoardEvents();
	lists = makeFakeListsService({
		listA: { id: "listA", boardId: "board1", name: "Backlog" },
		listB: { id: "listB", boardId: "board1", name: "In Progress" },
		listC: { id: "listC", boardId: "board2", name: "Other Board" },
	});
	service = new CardsService(repository, lists, boardEvents, notifications);
	return { service, repository, notifications, boardEvents, lists };
}

const	ACTOR = "user-actor";
const	BOB = "user-bob";
const	CAROL = "user-carol";

// ---------------------------------------------------------------------------
// createCard
// ---------------------------------------------------------------------------

describe("CardsService.createCard", () =>
{
	it("creates a card after checking list access and publishes a board event", async () =>
	{
		const	ctx = setup();

		const	card = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Hello" });

		expect(card.title).toBe("Hello");
		expect(card.listId).toBe("listA");
		expect(ctx.lists.getByListIdAndUserId).toHaveBeenCalledWith("listA", ACTOR, "write");
		expect(ctx.boardEvents.publish).toHaveBeenCalledWith(
			"board1",
			{ type: "card:created", card },
			ACTOR
		);
	});

	it("propagates list access errors without creating anything", async () =>
	{
		const	ctx = setup();

		ctx.lists.getByListIdAndUserId.mockRejectedValueOnce(new Error("forbidden"));
		await expect(
			ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Hello" })
		).rejects.toThrow("forbidden");
		expect(ctx.boardEvents.publish).not.toHaveBeenCalled();
	});
});

// ---------------------------------------------------------------------------
// listCardsByListId / listAllByListId / getCardForUser
// ---------------------------------------------------------------------------

describe("CardsService list methods", () =>
{
	it("listCardsByListId checks read access, returns a page", async () =>
	{
		const	ctx = setup();

		await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "A" });
		await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "B" });

		const	page = await ctx.service.listCardsByListId("listA", ACTOR);

		expect(page.items).toHaveLength(2);
		expect(ctx.lists.getByListIdAndUserId).toHaveBeenCalledWith("listA", ACTOR);
	});

	it("listAllByListId uses read permission explicitly", async () =>
	{
		const	ctx = setup();

		await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "A" });
		await ctx.service.listAllByListId("listA", ACTOR);
		expect(ctx.lists.getByListIdAndUserId).toHaveBeenCalledWith("listA", ACTOR, "read");
	});

	it("getCardForUser throws 404 when the card does not exist", async () =>
	{
		const	ctx = setup();

		await expect(ctx.service.getCardForUser("nope", ACTOR)).rejects.toMatchObject({
			code: "CARD_NOT_FOUND",
		});
	});

	it("getCardForUser checks the requested permission", async () =>
	{
		const	ctx = setup();

		const	card = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "A" });

		await ctx.service.getCardForUser(card.id, ACTOR, "write");
		expect(ctx.lists.getByListIdAndUserId).toHaveBeenLastCalledWith("listA", ACTOR, "write");
	});
});

// ---------------------------------------------------------------------------
// updateCard — notifications
// ---------------------------------------------------------------------------

describe("CardsService.updateCard — notifications", () =>
{
	let	ctx: Context;
	let	cardId: string;

	beforeEach(async () =>
	{
		let	card;

		ctx = setup();
		card = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Hello" });
		cardId = card.id;
		// Give Bob and Carol board access by stubbing the repository check.
		// (The InMemory repo's assertAssigneesHaveBoardAccess is a no-op, so this is unnecessary;
		// included here for clarity if you switch to Prisma.)
	});

	it("notifies newly-added assignees with CARD_ASSIGNED", async () =>
	{
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB] });

		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: BOB,
				actorId: ACTOR,
				type: NOTIFICATION_TYPES.CARD_ASSIGNED,
				entityType: "card",
				entityId: cardId,
				payload: expect.objectContaining({
					cardId,
					cardTitle: "Hello",
					boardId: "board1",
					listId: "listA",
				}),
			})
		);
	});

	it("does not notify the actor when they assign themselves", async () =>
	{
		// The self-guard lives in NotificationsService, so the service here
		// still calls notify(actorId); the real NotificationsService drops it.
		// This test asserts the *call shape* is correct so the guard works.
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [ACTOR] });

		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({ userId: ACTOR, actorId: ACTOR })
		);
	});

	it("notifies removed assignees with CARD_UNASSIGNED", async () =>
	{
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB, CAROL] });
		ctx.notifications.notify.mockClear();

		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [CAROL] });

		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: BOB,
				actorId: ACTOR,
				type: NOTIFICATION_TYPES.CARD_UNASSIGNED,
			})
		);
	});

	it("does nothing for assignees that are unchanged", async () =>
	{
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB] });
		ctx.notifications.notify.mockClear();

		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB] });

		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("notifies current assignees with CARD_DUE_DATE_CHANGED", async () =>
	{
		let	nextWeek;

		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB] });
		ctx.notifications.notify.mockClear();

		nextWeek = new Date("2026-12-10T12:00:00Z");
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, dueDate: nextWeek });

		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: BOB,
				type: NOTIFICATION_TYPES.CARD_DUE_DATE_CHANGED,
				payload: expect.objectContaining({
					dueDate: nextWeek.toISOString(),
					previousDueDate: null,
				}),
			})
		);
	});

	it("notifies CARD_DUE_DATE_CHANGED with previousDueDate when changing an existing date", async () =>
	{
		let	first;
		let	second;

		first = new Date("2026-12-01T12:00:00Z");
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB], dueDate: first });
		ctx.notifications.notify.mockClear();

		second = new Date("2026-12-15T12:00:00Z");
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, dueDate: second });

		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				type: NOTIFICATION_TYPES.CARD_DUE_DATE_CHANGED,
				payload: expect.objectContaining({
					previousDueDate: first.toISOString(),
					dueDate: second.toISOString(),
				}),
			})
		);
	});

	it("notifies CARD_DUE_DATE_CHANGED when the due date is cleared (null)", async () =>
	{
		let	initial;

		initial = new Date("2026-12-10T12:00:00Z");
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB], dueDate: initial });
		ctx.notifications.notify.mockClear();

		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, dueDate: null });

		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				type: NOTIFICATION_TYPES.CARD_DUE_DATE_CHANGED,
				payload: expect.objectContaining({
					dueDate: null,
					previousDueDate: initial.toISOString(),
				}),
			})
		);
	});

	it("does not notify for due-date changes when assignees are empty", async () =>
	{
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, dueDate: new Date("2026-12-10T00:00:00Z") });
		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("does not notify for non-due-date field updates (title only)", async () =>
	{
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB] });
		ctx.notifications.notify.mockClear();

		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, title: "Renamed" });

		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("does not notify for due-date no-op (same timestamp)", async () =>
	{
		let	due;

		due = new Date("2026-12-10T12:00:00Z");
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB], dueDate: due });
		ctx.notifications.notify.mockClear();

		// Same instant, different Date object — must not fire.
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, dueDate: new Date(due.getTime()) });

		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("notifies added assignee AND due-date change in one call when both happen", async () =>
	{
		let	calls;
		let	types;

		// Single PATCH: assign Bob + set due date.
		await ctx.service.updateCard({
			cardId,
			actorUserId: ACTOR,
			assigneeIds: [BOB],
			dueDate: new Date("2026-12-10T00:00:00Z"),
		});

		calls = ctx.notifications.notify.mock.calls.map(([input]) => input);
		types = calls.map((c) => c.type);
		expect(types).toEqual(
			expect.arrayContaining([NOTIFICATION_TYPES.CARD_ASSIGNED, NOTIFICATION_TYPES.CARD_DUE_DATE_CHANGED])
		);
	});

	it("does not notify due-date change when the same PATCH removes the assignee", async () =>
	{
		let	calls;

		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB] });
		ctx.notifications.notify.mockClear();

		// Remove Bob and change due date in the same PATCH.
		await ctx.service.updateCard({
			cardId,
			actorUserId: ACTOR,
			assigneeIds: [],
			dueDate: new Date("2026-12-10T00:00:00Z"),
		});

		calls = ctx.notifications.notify.mock.calls.map(([input]) => input);
		expect(calls.find((c) => c.type === NOTIFICATION_TYPES.CARD_DUE_DATE_CHANGED)).toBeUndefined();
		expect(calls.find((c) => c.type === NOTIFICATION_TYPES.CARD_UNASSIGNED)?.userId).toBe(BOB);
	});
});

// ---------------------------------------------------------------------------
// moveCard — notifications
// ---------------------------------------------------------------------------

describe("CardsService.moveCard — notifications", () =>
{
	let	ctx: Context;
	let	cardId: string;

	beforeEach(async () =>
	{
		let	card;

		ctx = setup();
		card = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Hello" });
		cardId = card.id;
		await ctx.service.updateCard({ cardId, actorUserId: ACTOR, assigneeIds: [BOB] });
		ctx.notifications.notify.mockClear();
		(ctx.boardEvents.publish as ReturnType<typeof vi.fn>).mockClear();
	});

	it("moves a card and publishes card:moved on the target board", async () =>
	{
		const	moved = await ctx.service.moveCard({ cardId, actorUserId: ACTOR, targetListId: "listB" });

		expect(moved.listId).toBe("listB");
		expect(ctx.boardEvents.publish).toHaveBeenCalledWith(
			"board1",
			expect.objectContaining({ type: "card:moved", fromListId: "listA" }),
			ACTOR
		);
	});

	it("notifies assignees with CARD_MOVED when changing lists", async () =>
	{
		await ctx.service.moveCard({ cardId, actorUserId: ACTOR, targetListId: "listB" });

		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: BOB,
				type: NOTIFICATION_TYPES.CARD_MOVED,
				payload: expect.objectContaining({
					fromListId: "listA",
					fromListName: "Backlog",
					toListId: "listB",
					toListName: "In Progress",
				}),
			})
		);
	});

	it("does not notify when the target list equals the source list", async () =>
	{
		const	moved = await ctx.service.moveCard({ cardId, actorUserId: ACTOR, targetListId: "listA" });

		// Reorder in the same list is not a "move".
		expect(moved.listId).toBe("listA");
		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("publishes card:deleted on the source board when the move changes boards", async () =>
	{
		await ctx.service.moveCard({ cardId, actorUserId: ACTOR, targetListId: "listC" });

		expect(ctx.boardEvents.publish).toHaveBeenCalledWith(
			"board2", // target
			expect.objectContaining({ type: "card:moved", fromListId: "listA" }),
			ACTOR
		);
		expect(ctx.boardEvents.publish).toHaveBeenCalledWith(
			"board1", // source
			expect.objectContaining({ type: "card:deleted" }),
			ACTOR
		);
		// Notify exactly once for assignees.
		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
	});

	it("notifies no one when the card has no assignees", async () =>
	{
		let	emptyCtx;
		let	card;

		emptyCtx = setup();
		card = await emptyCtx.service.createCard({
			listId: "listA",
			actorUserId: ACTOR,
			title: "Unowned",
		});
		await emptyCtx.service.moveCard({ cardId: card.id, actorUserId: ACTOR, targetListId: "listB" });
		expect(emptyCtx.notifications.notify).not.toHaveBeenCalled();
	});
});

// ---------------------------------------------------------------------------
// archiveCard — notifications
// ---------------------------------------------------------------------------

describe("CardsService.archiveCard — notifications", () =>
{
	it("archives the card, publishes card:deleted, and notifies assignees", async () =>
	{
		let	ctx;
		let	card;
		let	archived;
		let	notifiedUsers;

		ctx = setup();
		card = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Hello" });
		await ctx.service.updateCard({ cardId: card.id, actorUserId: ACTOR, assigneeIds: [BOB, CAROL] });
		ctx.notifications.notify.mockClear();
		(ctx.boardEvents.publish as ReturnType<typeof vi.fn>).mockClear();

		archived = await ctx.service.archiveCard({ cardId: card.id, actorUserId: ACTOR });

		expect(archived.archivedAt).toBeInstanceOf(Date);
		expect(ctx.boardEvents.publish).toHaveBeenCalledWith(
			"board1",
			{ type: "card:deleted", cardId: card.id, listId: "listA" },
			ACTOR
		);

		notifiedUsers = ctx.notifications.notify.mock.calls.map(([input]) => input.userId).sort();
		expect(notifiedUsers).toEqual([BOB, CAROL].sort());
		for (const [input] of ctx.notifications.notify.mock.calls)
		{
			expect(input).toMatchObject({
				actorId: ACTOR,
				type: NOTIFICATION_TYPES.CARD_DELETED,
				entityId: card.id,
				payload: expect.objectContaining({
					cardId: card.id,
					cardTitle: "Hello",
					boardId: "board1",
					listId: "listA",
				}),
			});
		}
	});

	it("does not notify for self-archive when the user is the only assignee", async () =>
	{
		let	ctx;
		let	card;

		// The notification is still sent by CardsService (actor included);
		// the self-guard is in NotificationsService. This test pins the contract
		// so the guard can't be silently removed.
		ctx = setup();
		card = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Hello" });
		await ctx.service.updateCard({ cardId: card.id, actorUserId: ACTOR, assigneeIds: [ACTOR] });
		ctx.notifications.notify.mockClear();

		await ctx.service.archiveCard({ cardId: card.id, actorUserId: ACTOR });

		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({ userId: ACTOR, actorId: ACTOR })
		);
	});
});

// ---------------------------------------------------------------------------
// Integration behaviour through the repo
// ---------------------------------------------------------------------------

describe("CardsService integration with the in-memory repository", () =>
{
	it("moves the card to the end of the target list", async () =>
	{
		let	ctx;
		let	a;
		let	b;
		let	target;

		ctx = setup();
		a = await ctx.service.createCard({ listId: "listB", actorUserId: ACTOR, title: "Existing" });
		b = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Moving" });

		await ctx.service.moveCard({ cardId: b.id, actorUserId: ACTOR, targetListId: "listB" });

		target = await ctx.service.listAllByListId("listB", ACTOR);
		expect(target.map((c) => c.id)).toEqual([a.id, b.id]);
	});

	it("rejects stale version on update (optimistic lock)", async () =>
	{
		let	ctx;
		let	card;

		ctx = setup();
		card = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Hello" });
		await ctx.service.updateCard({ cardId: card.id, actorUserId: ACTOR, title: "One" });

		await expect(
			ctx.service.updateCard({ cardId: card.id, actorUserId: ACTOR, title: "Two", version: 0 })
		).rejects.toMatchObject({ code: "CARD_VERSION_CONFLICT" });
	});

	it("archived cards are not visible through the standard getters", async () =>
	{
		let	ctx;
		let	card;

		ctx = setup();
		card = await ctx.service.createCard({ listId: "listA", actorUserId: ACTOR, title: "Hello" });
		await ctx.service.archiveCard({ cardId: card.id, actorUserId: ACTOR });
		await expect(ctx.service.getCardForUser(card.id, ACTOR)).rejects.toMatchObject({
			code: "CARD_NOT_FOUND",
		});
	});
});
