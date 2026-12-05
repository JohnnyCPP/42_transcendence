import { describe, it, expect, beforeEach, vi } from "vitest";
import { BoardsService } from "./boards.service.js";
import { InMemoryBoardsRepository } from "./boards.repository.js";
import { NOTIFICATION_TYPES } from "../notifications/notifications.types.js";
import type { OrganizationsService } from "../organizations/organizations.service.js";
import type { NotificationsService, NotifyInput } from "../notifications/notifications.service.js";
import type { Board, BoardMember } from "./boards.types.js";
import type { OrganizationWithRole } from "../organizations/organizations.types.js";
import type { BoardRole } from "../authorization/roles.js";

// ---------------------------------------------------------------------------
// Test doubles
// ---------------------------------------------------------------------------

const	ACTOR = "user-actor";
const	BOB = "user-bob";
const	CAROL = "user-carol";
const	OUTSIDER = "user-outsider";

type	OrgRole = OrganizationWithRole["role"];

function	makeOrganization(overrides: Partial<OrganizationWithRole> = {}): OrganizationWithRole
{
	return {
		id: "org-1",
		name: "Acme",
		slug: "acme",
		description: null,
		createdByUserId: ACTOR,
		createdAt: new Date("2026-01-01T00:00:00Z"),
		updatedAt: new Date("2026-01-01T00:00:00Z"),
		archivedAt: null,
		role: "member" as OrgRole,
		...overrides,
	};
}

function	makeFakeOrganizationsService()
{
	let	getOrganizationForUser;
	let	listOrganizationIds;

	getOrganizationForUser = vi.fn<
		(organizationId: string, userId: string) => Promise<OrganizationWithRole>
	>();
	listOrganizationIds = vi.fn<(userId: string) => Promise<string[]>>();
	return { getOrganizationForUser, listOrganizationIds } as unknown as OrganizationsService & {
		getOrganizationForUser: ReturnType<typeof vi.fn>;
		listOrganizationIds: ReturnType<typeof vi.fn>;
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

type	Context = {
	service: BoardsService;
	repository: InMemoryBoardsRepository;
	organizations: ReturnType<typeof makeFakeOrganizationsService>;
	notifications: ReturnType<typeof makeFakeNotificationsService>;
};

function	setup(): Context
{
	let	repository;
	let	organizations;
	let	notifications;
	let	service;

	repository = new InMemoryBoardsRepository();
	organizations = makeFakeOrganizationsService();
	notifications = makeFakeNotificationsService();
	service = new BoardsService(repository, organizations, notifications);
	return { service, repository, organizations, notifications };
}

/**
 * Seeds a board directly in the repository (bypassing `createBoard`, which
 * calls the organization service). Tests that exercise `createBoard` and
 * `getByBoardIdAndUserId` separately will use this helper.
 */
async	function	seedBoard(repository: InMemoryBoardsRepository, overrides: Partial<Board> = {}): Promise<Board>
{
	return repository.create({
		organizationId: "org-1",
		actorUserId: "seed-actor",
		name: "Sprint 1",
		description: null,
		...overrides,
	} as never);
}

// ---------------------------------------------------------------------------
// createBoard
// ---------------------------------------------------------------------------

describe("BoardsService.createBoard", () =>
{
	it("allows owner to create a board", async () =>
	{
		const	ctx = setup();

		ctx.organizations.getOrganizationForUser.mockResolvedValueOnce(makeOrganization({ role: "owner" }));

		const	board = await ctx.service.createBoard({
			organizationId: "org-1",
			actorUserId: ACTOR,
			name: "Sprint 1",
		});

		expect(board.name).toBe("Sprint 1");
		expect(board.organizationId).toBe("org-1");
		expect(ctx.organizations.getOrganizationForUser).toHaveBeenCalledWith("org-1", ACTOR);
	});

	it("allows admin to create a board", async () =>
	{
		const	ctx = setup();

		ctx.organizations.getOrganizationForUser.mockResolvedValueOnce(makeOrganization({ role: "admin" }));
		await expect(
			ctx.service.createBoard({ organizationId: "org-1", actorUserId: ACTOR, name: "X" })
		).resolves.toBeDefined();
	});

	it("rejects a member (non-admin) with ORGANIZATION_ADMIN_REQUIRED", async () =>
	{
		const	ctx = setup();

		ctx.organizations.getOrganizationForUser.mockResolvedValueOnce(makeOrganization({ role: "member" }));
		await expect(
			ctx.service.createBoard({ organizationId: "org-1", actorUserId: ACTOR, name: "X" })
		).rejects.toMatchObject({ code: "ORGANIZATION_ADMIN_REQUIRED" });
	});
});

// ---------------------------------------------------------------------------
// listByUser / listOrganizationBoards
// ---------------------------------------------------------------------------

describe("BoardsService.listByUser", () =>
{
	it("returns an empty page when the user has no organizations", async () =>
	{
		const	ctx = setup();

		ctx.organizations.listOrganizationIds.mockResolvedValueOnce([]);

		const	page = await ctx.service.listByUser(ACTOR);

		expect(page.items).toEqual([]);
		expect(page.total).toBe(0);
		expect(ctx.organizations.listOrganizationIds).toHaveBeenCalledWith(ACTOR);
	});

	it("returns boards from every organization the user belongs to", async () =>
	{
		const	ctx = setup();
		let	page;

		ctx.organizations.listOrganizationIds.mockResolvedValueOnce(["org-1", "org-2"]);
		await seedBoard(ctx.repository, { organizationId: "org-1", name: "A" });
		await seedBoard(ctx.repository, { organizationId: "org-2", name: "B" });
		await seedBoard(ctx.repository, { organizationId: "org-3", name: "C" }); // not in list

		page = await ctx.service.listByUser(ACTOR);

		expect(page.items.map((b) => b.name).sort()).toEqual(["A", "B"]);
	});
});

describe("BoardsService.listOrganizationBoards", () =>
{
	it("checks org access then lists boards", async () =>
	{
		const	ctx = setup();
		let	page;

		ctx.organizations.getOrganizationForUser.mockResolvedValueOnce(makeOrganization({ role: "member" }));
		await seedBoard(ctx.repository, { organizationId: "org-1", name: "A" });

		page = await ctx.service.listOrganizationBoards("org-1", ACTOR);

		expect(page.items.map((b) => b.name)).toEqual(["A"]);
		expect(ctx.organizations.getOrganizationForUser).toHaveBeenCalledWith("org-1", ACTOR);
	});
});

// ---------------------------------------------------------------------------
// getByBoardIdAndUserId — permission resolution
// ---------------------------------------------------------------------------

describe("BoardsService.getByBoardIdAndUserId", () =>
{
	it("throws BOARD_NOT_FOUND if the board does not exist", async () =>
	{
		const	ctx = setup();

		await expect(ctx.service.getByBoardIdAndUserId("missing", ACTOR)).rejects.toMatchObject({
			code: "BOARD_NOT_FOUND",
		});
	});

	it("throws if the caller cannot access the board's organization", async () =>
	{
		const	ctx = setup();
		let	board;

		board = await seedBoard(ctx.repository);
		ctx.organizations.getOrganizationForUser.mockRejectedValueOnce(new Error("forbidden"));
		await expect(ctx.service.getByBoardIdAndUserId(board.id, OUTSIDER)).rejects.toThrow("forbidden");
	});

	it("organization owner / admin gets implicit board admin", async () =>
	{
		const	ctx = setup();
		let	board;
		let	got;

		board = await seedBoard(ctx.repository);
		ctx.organizations.getOrganizationForUser.mockResolvedValueOnce(makeOrganization({ role: "admin" }));

		// admin permission should pass
		got = await ctx.service.getByBoardIdAndUserId(board.id, ACTOR, "admin");
		expect(got.id).toBe(board.id);
	});

	it("organization member with no board membership gets MEMBER role", async () =>
	{
		const	ctx = setup();
		let	board;

		board = await seedBoard(ctx.repository);
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "member" }));

		// read passes
		await expect(ctx.service.getByBoardIdAndUserId(board.id, ACTOR, "read")).resolves.toBeDefined();
		// write passes (member role)
		await expect(ctx.service.getByBoardIdAndUserId(board.id, ACTOR, "write")).resolves.toBeDefined();
		// admin fails
		await expect(ctx.service.getByBoardIdAndUserId(board.id, ACTOR, "admin")).rejects.toMatchObject({
			code: "BOARD_ADMIN_REQUIRED",
		});
	});

	it("observer explicit board member is read-only", async () =>
	{
		const	ctx = setup();
		let	board;

		board = await seedBoard(ctx.repository);
		await ctx.repository.upsertMember({ boardId: board.id, userId: BOB, role: "observer" });
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "member" }));

		await expect(ctx.service.getByBoardIdAndUserId(board.id, BOB, "read")).resolves.toBeDefined();
		await expect(ctx.service.getByBoardIdAndUserId(board.id, BOB, "write")).rejects.toMatchObject({
			code: "BOARD_READ_ONLY",
		});
	});

	it("explicit board admin overrides org member role", async () =>
	{
		const	ctx = setup();
		let	board;

		board = await seedBoard(ctx.repository);
		await ctx.repository.upsertMember({ boardId: board.id, userId: BOB, role: "admin" });
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "member" }));

		await expect(ctx.service.getByBoardIdAndUserId(board.id, BOB, "admin")).resolves.toBeDefined();
	});
});

// ---------------------------------------------------------------------------
// setBoardMemberRole — notifications
// ---------------------------------------------------------------------------

describe("BoardsService.setBoardMemberRole", () =>
{
	let	ctx: Context;
	let	board: Board;

	beforeEach(async () =>
	{
		ctx = setup();
		board = await seedBoard(ctx.repository, { organizationId: "org-1", name: "Sprint 1" });
		// ACTOR is an org admin → resolved as board admin.
		ctx.organizations.getOrganizationForUser.mockImplementation(async (orgId: string, userId: string) =>
		{
			if (userId === ACTOR) return makeOrganization({ id: orgId, role: "admin" });
			if (userId === BOB || userId === CAROL) return makeOrganization({ id: orgId, role: "member" });
			throw new Error("forbidden");
		});
	});

	it("rejects an invalid role", async () =>
	{
		await expect(
			ctx.service.setBoardMemberRole({
				boardId: board.id,
				actorUserId: ACTOR,
				userId: BOB,
				role: "not-a-role" as BoardRole,
			})
		).rejects.toMatchObject({ code: "INVALID_ROLE" });
	});

	it("checks that the target user belongs to the board's organization", async () =>
	{
		ctx.organizations.getOrganizationForUser.mockImplementation(async (orgId: string, userId: string) =>
		{
			if (userId === ACTOR) return makeOrganization({ id: orgId, role: "admin" });
			throw new Error("forbidden"); // outsider
		});

		await expect(
			ctx.service.setBoardMemberRole({
				boardId: board.id,
				actorUserId: ACTOR,
				userId: OUTSIDER,
				role: "member",
			})
		).rejects.toThrow("forbidden");
	});

	it("creates a new membership and notifies the new member with BOARD_MEMBER_ADDED", async () =>
	{
		const	result = await ctx.service.setBoardMemberRole({
			boardId: board.id,
			actorUserId: ACTOR,
			userId: BOB,
			role: "member",
		});

		expect(result.userId).toBe(BOB);
		expect(result.role).toBe("member");
		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: BOB,
				actorId: ACTOR,
				type: NOTIFICATION_TYPES.BOARD_MEMBER_ADDED,
				entityType: "board",
				entityId: board.id,
				payload: expect.objectContaining({
					boardId: board.id,
					boardName: "Sprint 1",
					organizationId: "org-1",
					role: "member",
				}),
			})
		);
	});

	it("does NOT notify when updating an existing member's role", async () =>
	{
		// Pre-seed the membership.
		await ctx.repository.upsertMember({ boardId: board.id, userId: BOB, role: "member" });

		await ctx.service.setBoardMemberRole({
			boardId: board.id,
			actorUserId: ACTOR,
			userId: BOB,
			role: "admin",
		});

		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("does NOT notify when re-assigning the same role to a new member (still new → notifies)", async () =>
	{
		// If the member is genuinely new, the notification fires even with the
		// same default role. This pins the "!existing" branch.
		await ctx.service.setBoardMemberRole({
			boardId: board.id,
			actorUserId: ACTOR,
			userId: BOB,
			role: "member",
		});
		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				type: NOTIFICATION_TYPES.BOARD_MEMBER_ADDED,
				userId: BOB,
			})
		);
	});

	it("upserts (preserves joinedAt) when the member already exists", async () =>
	{
		let	first;
		let	result;

		first = await ctx.repository.upsertMember({
			boardId: board.id,
			userId: BOB,
			role: "member",
		});
		await new Promise((r) => setTimeout(r, 5)); // ensure timestamp differs
		result = await ctx.service.setBoardMemberRole({
			boardId: board.id,
			actorUserId: ACTOR,
			userId: BOB,
			role: "admin",
		});

		expect(result.joinedAt.getTime()).toBe(first.joinedAt.getTime());
		expect(result.role).toBe("admin");
	});

	it("does not fail if NotificationsService.notify rejects", async () =>
	{
		ctx.notifications.notify.mockRejectedValueOnce(new Error("WS down"));
		await expect(
			ctx.service.setBoardMemberRole({
				boardId: board.id,
				actorUserId: ACTOR,
				userId: BOB,
				role: "member",
			})
		).resolves.toBeDefined();
	});
});

// ---------------------------------------------------------------------------
// removeBoardMember — notifications
// ---------------------------------------------------------------------------

describe("BoardsService.removeBoardMember", () =>
{
	let	ctx: Context;
	let	board: Board;

	beforeEach(async () =>
	{
		ctx = setup();
		board = await seedBoard(ctx.repository, { organizationId: "org-1", name: "Sprint 1" });
		ctx.organizations.getOrganizationForUser.mockImplementation(async (orgId: string, userId: string) =>
		{
			if (userId === ACTOR) return makeOrganization({ id: orgId, role: "admin" });
			return makeOrganization({ id: orgId, role: "member" });
		});
		await ctx.repository.upsertMember({ boardId: board.id, userId: BOB, role: "member" });
	});

	it("removes the member and notifies them with BOARD_MEMBER_REMOVED", async () =>
	{
		await ctx.service.removeBoardMember(board.id, ACTOR, BOB);

		expect(await ctx.repository.findMember(board.id, BOB)).toBeNull();
		expect(ctx.notifications.notify).toHaveBeenCalledTimes(1);
		expect(ctx.notifications.notify).toHaveBeenCalledWith(
			expect.objectContaining({
				userId: BOB,
				actorId: ACTOR,
				type: NOTIFICATION_TYPES.BOARD_MEMBER_REMOVED,
				entityType: "board",
				entityId: board.id,
				payload: expect.objectContaining({
					boardId: board.id,
					boardName: "Sprint 1",
					organizationId: "org-1",
				}),
			})
		);
	});

	it("throws BOARD_MEMBER_NOT_FOUND and does NOT notify if the user is not a board member", async () =>
	{
		await expect(
			ctx.service.removeBoardMember(board.id, ACTOR, CAROL)
		).rejects.toMatchObject({ code: "BOARD_MEMBER_NOT_FOUND" });
		expect(ctx.notifications.notify).not.toHaveBeenCalled();
	});

	it("does not fail the request if NotificationsService.notify rejects", async () =>
	{
		ctx.notifications.notify.mockRejectedValueOnce(new Error("WS down"));
		await expect(ctx.service.removeBoardMember(board.id, ACTOR, BOB)).resolves.toBeUndefined();
		expect(await ctx.repository.findMember(board.id, BOB)).toBeNull();
	});
});

// ---------------------------------------------------------------------------
// getBoardAccess
// ---------------------------------------------------------------------------

describe("BoardsService.getBoardAccess", () =>
{
	it("returns org role, board role, canWrite, canArchive", async () =>
	{
		const	ctx = setup();
		let	board;
		let	access;

		board = await seedBoard(ctx.repository);
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "member" }));

		access = await ctx.service.getBoardAccess(board.id, ACTOR);
		expect(access.organizationRole).toBe("member");
		expect(access.boardRole).toBe("member");
		expect(access.canWrite).toBe(true);
		expect(access.canArchive).toBe(false);
	});

	it("observer: canWrite = false", async () =>
	{
		const	ctx = setup();
		let	board;
		let	access;

		board = await seedBoard(ctx.repository);
		await ctx.repository.upsertMember({ boardId: board.id, userId: BOB, role: "observer" });
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "member" }));

		access = await ctx.service.getBoardAccess(board.id, BOB);
		expect(access.boardRole).toBe("observer");
		expect(access.canWrite).toBe(false);
	});

	it("board admin: canArchive = true", async () =>
	{
		const	ctx = setup();
		let	board;
		let	access;

		board = await seedBoard(ctx.repository);
		await ctx.repository.upsertMember({ boardId: board.id, userId: BOB, role: "admin" });
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "member" }));

		access = await ctx.service.getBoardAccess(board.id, BOB);
		expect(access.canArchive).toBe(true);
	});
});

// ---------------------------------------------------------------------------
// archiveBoard
// ---------------------------------------------------------------------------

describe("BoardsService.archiveBoard", () =>
{
	it("requires admin permission", async () =>
	{
		const	ctx = setup();
		let	board;

		board = await seedBoard(ctx.repository);
		await ctx.repository.upsertMember({ boardId: board.id, userId: BOB, role: "member" });
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "member" }));

		await expect(ctx.service.archiveBoard(board.id, BOB)).rejects.toMatchObject({
			code: "BOARD_ADMIN_REQUIRED",
		});
	});

	it("archives the board and returns it with archivedAt set", async () =>
	{
		const	ctx = setup();
		let	board;
		let	archived;

		board = await seedBoard(ctx.repository);
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "admin" }));

		archived = await ctx.service.archiveBoard(board.id, ACTOR);
		expect(archived.archivedAt).toBeInstanceOf(Date);
	});

	it("throws BOARD_NOT_FOUND when archiving an already-archived board", async () =>
	{
		const	ctx = setup();
		let	board;

		board = await seedBoard(ctx.repository);
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "admin" }));
		await ctx.service.archiveBoard(board.id, ACTOR);

		await expect(ctx.service.archiveBoard(board.id, ACTOR)).rejects.toMatchObject({
			code: "BOARD_NOT_FOUND",
		});
	});
});

// ---------------------------------------------------------------------------
// InMemoryBoardsRepository — contract checks
// ---------------------------------------------------------------------------

describe("InMemoryBoardsRepository — contract", () =>
{
	it("findById returns a snapshot, not the live object", async () =>
	{
		let	repo;
		let	board;
		let	snapshot;

		repo = new InMemoryBoardsRepository();
		board = await repo.create({
			organizationId: "org-1",
			actorUserId: "u1",
			name: "Sprint 1",
		});

		snapshot = await repo.findById(board.id);
		expect(snapshot).not.toBeNull();

		await repo.update({ boardId: board.id, actorUserId: "u1", name: "Renamed" });

		// Prisma returns a fresh object on every query; the snapshot must not
		// reflect the update.
		expect(snapshot!.name).toBe("Sprint 1");
	});

	it("findById returns null for archived boards", async () =>
	{
		let	repo;
		let	board;

		repo = new InMemoryBoardsRepository();
		board = await repo.create({ organizationId: "org-1", actorUserId: "u1", name: "Sprint 1" });
		await repo.archive(board.id);
		expect(await repo.findById(board.id)).toBeNull();
	});

	it("archive is idempotent (second call does not change archivedAt)", async () =>
	{
		let	repo;
		let	board;
		let	first;
		let	second;

		repo = new InMemoryBoardsRepository();
		board = await repo.create({ organizationId: "org-1", actorUserId: "u1", name: "Sprint 1" });
		first = await repo.archive(board.id);
		await new Promise((r) => setTimeout(r, 5));
		second = await repo.archive(board.id);
		expect(second.archivedAt!.getTime()).toBe(first.archivedAt!.getTime());
	});

	it("upsertMember preserves joinedAt when the member already exists", async () =>
	{
		let	repo;
		let	board;
		let	first;
		let	second;

		repo = new InMemoryBoardsRepository();
		board = await repo.create({ organizationId: "org-1", actorUserId: "u1", name: "Sprint 1" });
		first = await repo.upsertMember({ boardId: board.id, userId: "u2", role: "member" });
		await new Promise((r) => setTimeout(r, 5));
		second = await repo.upsertMember({ boardId: board.id, userId: "u2", role: "admin" });
		expect(second.joinedAt.getTime()).toBe(first.joinedAt.getTime());
	});
});

// ---------------------------------------------------------------------------
// Realtime events: other participants learn about board changes
// ---------------------------------------------------------------------------

describe("BoardsService realtime events", () =>
{
	function	setupWithEvents()
	{
		const	ctx = setup();
		const	boardEvents = { publish: vi.fn() };
		const	organizationEvents = { boardsChanged: vi.fn() };
		const	service = new BoardsService(ctx.repository, ctx.organizations, ctx.notifications,
			boardEvents, organizationEvents);

		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "owner" }));
		return { ...ctx, service, boardEvents, organizationEvents };
	}

	it("archiving a board tells its room (board:deleted) and the whole organization", async () =>
	{
		const	ctx = setupWithEvents();
		const	board = await seedBoard(ctx.repository);

		await ctx.service.archiveBoard(board.id, ACTOR);

		expect(ctx.boardEvents.publish).toHaveBeenCalledWith(board.id, { type: "board:deleted" }, ACTOR);
		expect(ctx.organizationEvents.boardsChanged).toHaveBeenCalledWith("org-1", ACTOR);
	});

	it("the board is already archived when the events go out", async () =>
	{
		const	ctx = setupWithEvents();
		const	board = await seedBoard(ctx.repository);
		let	archivedWhenPublished;

		ctx.boardEvents.publish.mockImplementation(async () => {
			archivedWhenPublished = (await ctx.repository.findById(board.id)) === null;
		});
		await ctx.service.archiveBoard(board.id, ACTOR);
		await Promise.resolve();

		expect(archivedWhenPublished).toBe(true);
	});

	it("creating and renaming a board tell the whole organization", async () =>
	{
		const	ctx = setupWithEvents();
		const	board = await ctx.service.createBoard({ organizationId: "org-1", actorUserId: ACTOR, name: "New" } as never);

		await ctx.service.updateBoard({ boardId: board.id, actorUserId: ACTOR, name: "Renamed" } as never);

		expect(ctx.organizationEvents.boardsChanged).toHaveBeenCalledTimes(2);
		expect(ctx.organizationEvents.boardsChanged).toHaveBeenNthCalledWith(1, "org-1", ACTOR);
		expect(ctx.organizationEvents.boardsChanged).toHaveBeenNthCalledWith(2, "org-1", ACTOR);
	});

	it("a refused archive sends nothing", async () =>
	{
		const	ctx = setupWithEvents();
		const	board = await seedBoard(ctx.repository);

		await ctx.repository.upsertMember({ boardId: board.id, userId: BOB, role: "member" });
		ctx.organizations.getOrganizationForUser.mockResolvedValue(makeOrganization({ role: "member" }));
		await expect(ctx.service.archiveBoard(board.id, BOB)).rejects.toBeTruthy();

		expect(ctx.boardEvents.publish).not.toHaveBeenCalled();
		expect(ctx.organizationEvents.boardsChanged).not.toHaveBeenCalled();
	});
});
