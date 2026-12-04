import { createRandomToken } from "../../shared/crypto/createRandomToken.js";
import { PrismaClient, type Prisma } from "@prisma/client";
import { badRequest, conflict, notFound } from "../../shared/errors/httpErrors.js";
import type { Card, CreateCardInput, MoveCardInput, UpdateCardInput } from "./cards.types.js";
import { assertCardVersion, type CardsRepository } from "./cards.repository.js";
import type { Page, PaginationInput } from "../../shared/pagination.js";

const	cardInclude = {
	assignees: {
		select: { userId: true }
	}
} as const;


	/**
	* "select pg_advisory_xact_lock(
	*         hashtext(
	*                  ${`card-position:${input.listId}`}
	*                 )
	*                              )"
	* Get an exclusive, transaction-level lock using the integer hash 
	* of 'card-position:<listId>' as the key. If another transaction 
	* holds this lock, wait for it. Once this instance has the lock, continues. 
	* It will be released automatically when the transaction ends.
	*
	*
	* "select 1 as locked from (...) acquired"
	*
	* This is just a wrapper to make the query return something.
	* pg_advisory_xact_lock returns void.
	*
	* PostgreSQL doesn't allow a bare function call in a SELECT without 
	* a FROM clause in some contexts, so the implementation wraps it in 
	* a subquery named "acquired" and selects a dummy column "1 as locked".
	*
	* The result is irrelevant, the side effect is what matters.
	*
	*
	* "pg_advisory_xact_lock(...)"
	*
	* This is a PostgreSQL function that acquires an advisory lock.
	* An advisory lock is a tool you use in your code to coordinate 
	* between concurrent transactions.
	*
	* "xact" means the lock is transaction-scoped. It is automatically 
	* released the moment your transaction commits or rolls back. 
	* You don't need to manually unlock it.
	*
	* The function blocks (waits indefinitely) if another transaction 
	* already holds the same lock.
	*
	*
	* "hashtext( ${card-position:${input.listId}} )"
	*
	* The advisory lock function takes an integer as a key. 
	* The string 'card-position:<listId>' needs to become an integer. 
	* hashtext() is a PostgreSQL function that converts a string 
	* into a 32-bit integer hash.
	*
	* The prefix "card-position" is included to avoid collisions with 
	* other advisory locks in the codebase. If you only hashed the boardId, 
	* and somewhere else you also hashed a boardId for a different purpose, 
	* they might accidentally collide. The prefix creates a namespace.
	*
	* The "${...}" is Prisma's tagged template syntax. 
	* Prisma does not concatenate this string into the SQL. 
	* Instead, it converts it into a parameterized query (like $1). 
	* This prevents SQL injection.
	*
	*
	* If the lock still fails to prevent a race due to a deadlock (P2034) 
	* or unique constraint (P2002), the retry wrapper "retryPositions" 
	* catches the error and retries the transaction up to three times.
	*/
export	class	PrismaCardsRepository	implements	CardsRepository
{
	constructor(private readonly prisma: PrismaClient) 
	{}

	async	create(input: CreateCardInput): Promise<Card>
	{
		return retryPositions(async () => this.prisma.$transaction(async (tx) => {

			let	last;
			let	row;

			await lockActiveLists(tx, [input.listId]);
			await tx.$queryRaw`
				select 1 as locked
				from (select pg_advisory_xact_lock(hashtext(${`card-position:${input.listId}`}))) acquired
			`;
			last = await tx.card.findFirst({
				where: {
					listId: input.listId,
					archivedAt: null
				},
				orderBy: { position: "desc" },
				select: { position: true }
			});
			row = await tx.card.create({
				data: {

					id: createRandomToken(16),
					listId: input.listId,
					createdById: input.actorUserId,

					title: input.title.trim(),
					priority: input.priority ?? 'Low',
					description: input.description?.trim() || null,
					position: (last?.position ?? 0) + 1000,
					dueDate: input.dueDate ?? null
				},
				include: cardInclude
			});
			return mapCard(row);
		}));
	}

	async	listByListId(listId: string, pagination: PaginationInput): Promise<Page<Card>>
	{
		let	where;
		let	rows;
		let	total;

		where = {
			listId,
			archivedAt: null
		};
		[rows, total] = await Promise.all([
			this.prisma.card.findMany({
				where,
				orderBy: { position: "asc" },
				take: pagination.limit,
				skip: pagination.offset,
				include: cardInclude
			}),
			this.prisma.card.count({ where })
		]);
		return {
			items: rows.map(mapCard),
			total,
			...pagination
		};
	}

	async	listAllByListId(listId: string): Promise<Card[]>
	{
		const rows = await this.prisma.card.findMany({
			where: {
				listId,
				archivedAt: null
			},
			orderBy: { position: "asc" },
			include: cardInclude
		});
		return rows.map(mapCard);
	}

	async	findById(cardId: string): Promise<Card | null>
	{
		let	row;

		row = await this.prisma.card.findFirst({
			where: {
				id: cardId,
				archivedAt: null
			},
			include: cardInclude
		});
		return row ? mapCard(row) : null;
	}

	async	update(input: UpdateCardInput, expectedListId: string): Promise<Card>
	{
		return this.prisma.$transaction(async (tx) => {
			await lockActiveCard(tx, input.cardId, expectedListId, input.version);
			if (input.assigneeIds !== undefined)
			{
				await tx.cardAssignee.deleteMany({ where: { cardId: input.cardId } });
				if (input.assigneeIds.length > 0)
				{
					await tx.cardAssignee.createMany({
						data: input.assigneeIds.map((userId) => ({ cardId: input.cardId, userId })),
						skipDuplicates: true
					});
				}
			}
			const row = await tx.card.update({

				where: { id: input.cardId },
				data: {
					version: { increment: 1 },
					title: input.title?.trim(),
					priority: input.priority,
					description: input.description === undefined ? undefined : input.description?.trim() || null,
					dueDate: input.dueDate === undefined ? undefined : input.dueDate
				},
				include: cardInclude
			});
			return mapCard(row);
		});
	}

	async	move(input: MoveCardInput, expectedListId: string): Promise<Card>
	{
		return retryPositions(async () => this.prisma.$transaction(async (tx) => {

			let	last;
			let	row;

			await lockActiveLists(tx, [expectedListId, input.targetListId]);
			await lockActiveCard(tx, input.cardId, expectedListId, input.version);
			await tx.$queryRaw`
				select 1 as locked
				from (select pg_advisory_xact_lock(hashtext(${`card-position:${input.targetListId}`}))) acquired
			`;
			last = await tx.card.findFirst({

				where: {
					listId: input.targetListId,
					archivedAt: null,
					NOT: { id: input.cardId }
				},
				orderBy: { position: "desc" },
				select: { position: true }
			});
			row = await tx.card.update({

				where: { id: input.cardId },
				data: {
					listId: input.targetListId,
					position: (last?.position ?? 0) + 1000,
					version: { increment: 1 }
				},
				include: cardInclude
			});
			return mapCard(row);
		}));
	}

	async	archive(cardId: string, expectedListId: string): Promise<Card>
	{
		return this.prisma.$transaction(async (tx) => {
			await lockActiveCard(tx, cardId, expectedListId);
			const row = await tx.card.update({
				where: { id: cardId },
				data: { archivedAt: new Date(), version: { increment: 1 } },
				include: cardInclude
			});
			return mapCard(row);
		});
	}

	async	replaceAssignees(cardId: string, assigneeIds: string[]): Promise<void>
	{
		await this.prisma.$transaction(async (tx) => {

			await tx.cardAssignee.deleteMany({ where: { cardId } });
			if (assigneeIds.length > 0)
			{
				await tx.cardAssignee.createMany({
					data: assigneeIds.map((userId) => ({ cardId, userId })),
					skipDuplicates: true
				});
			}
		});
	}

	async	listAssigneeIds(cardId: string): Promise<string[]>
	{
		let	rows;

		rows = await this.prisma.cardAssignee.findMany({
			where: { cardId },
			select: { userId: true },
			orderBy: { userId: "asc" }
		});
		return rows.map((r) => r.userId);
	}

	async	assertAssigneesHaveBoardAccess(cardId: string, userIds: string[]): Promise<void>
	{
		let	card;
		let	boardId;
		let	organizationId;
		let	valid;
		let	validSet;
		let	invalid;

		if (userIds.length === 0)
			return;
		card = await this.prisma.card.findUnique({
			where: { id: cardId },
			select: {
				list: {
					select: {
						boardId: true,
						board: { select: { organizationId: true } }
					}
				}
			}
		});
		if (!card)
			throw notFound("Card not found", "CARD_NOT_FOUND");
		boardId = card.list.boardId;
		organizationId = card.list.board.organizationId;
		valid = await this.prisma.user.findMany({
			where: {
				id: { in: userIds },
				OR: [
					{ boardMemberships: { some: { boardId } } },
					{ memberships: { some: { organizationId } } }
				]
			},
			select: { id: true }
		});
		validSet = new Set(valid.map((u) => u.id));
		invalid = userIds.filter((id) => !validSet.has(id));
		if (invalid.length > 0)
		{
			throw badRequest(
				`Some users cannot be assigned to this card: ${invalid.join(", ")}`,
				"ASSIGNEE_NOT_IN_BOARD"
			);
		}
	}
}

// Lock list rows in a stable order: archiving a list updates the same row.
async function lockActiveLists(tx: Prisma.TransactionClient, ids: string[]): Promise<void>
{
	for (const id of [...new Set(ids)].sort()) {
		await tx.$queryRaw`SELECT id FROM board_lists WHERE id = ${id} FOR UPDATE`;
		if (!await tx.boardList.findFirst({ where: { id, archivedAt: null }, select: { id: true } }))
			throw notFound("List not found", "LIST_NOT_FOUND");
	}
}

// Serialize mutations of the same card and reject stale, pre-authorized locations.
// With the row locked, the version check and the write that increases it are
// atomic: of two requests with the same version, only the first one passes.
async function lockActiveCard(tx: Prisma.TransactionClient, cardId: string, expectedListId: string,
							  expectedVersion?: number): Promise<void>
{
	await tx.$queryRaw`SELECT id FROM cards WHERE id = ${cardId} FOR UPDATE`;
	const card = await tx.card.findFirst({ where: { id: cardId, archivedAt: null }, select: { listId: true, version: true } });
	if (!card) throw notFound("Card not found", "CARD_NOT_FOUND");
	assertCardVersion(card.version, expectedVersion);
	if (card.listId !== expectedListId) throw conflict("Card was moved. Reload and try again.", "CARD_MOVED");
}

function	mapCard(row: {

	id: string;
	listId: string;
	createdById: string;

	title: string;
	priority: Card['priority'];
	description: string | null;
	position: number;
	dueDate: Date | null;
	version: number;

	createdAt: Date;
	updatedAt: Date;
	archivedAt: Date | null;
	assignees: { userId: string }[]; }): Card
{
	return { ...row, assigneeIds: row.assignees.map((a) => a.userId) };
}

async	function	retryPositions<T>(operation: () => Promise<T>): Promise<T>
{
	let	attempt;
	let	code;

	for (attempt = 0; attempt < 3; attempt += 1)
	{
		try
		{
			return await operation();
		}
		catch (error)
		{
			code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
			if ((code !== "P2002" && code !== "P2034") || attempt === 2)
				throw error;
		}
	}
	throw new Error("Unreachable position retry state");
}
