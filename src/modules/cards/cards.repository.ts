import { createRandomToken } from "../../shared/crypto/createRandomToken.js";
import { conflict, notFound } from "../../shared/errors/httpErrors.js";
import { paginateArray } from "../../shared/pagination.js";
import type { Page, PaginationInput } from "../../shared/pagination.js";
import type { Card, CreateCardInput, MoveCardInput, UpdateCardInput } from "./cards.types.js";

export	interface	CardsRepository
{
	create(input: CreateCardInput): Promise<Card>;

	listByListId(listId: string, pagination: PaginationInput): Promise<Page<Card>>;

	listAllByListId(listId: string): Promise<Card[]>;

	findById(cardId: string): Promise<Card | null>;

	update(input: UpdateCardInput, expectedListId: string): Promise<Card>;

	move(input: MoveCardInput, expectedListId: string): Promise<Card>;

	archive(cardId: string, expectedListId: string): Promise<Card>;

	replaceAssignees(cardId: string, assigneeIds: string[]): Promise<void>;

	listAssigneeIds(cardId: string): Promise<string[]>;

	assertAssigneesHaveBoardAccess(cardId: string, userIds: string[]): Promise<void>;
}

// Optimistic locking (Story 9.3): without a version the write is not checked.
export	function	assertCardVersion(current: number, expected: number | undefined): void
{
	if (expected !== undefined && expected !== current)
		throw conflict("Card was changed by someone else. Reload and try again.", "CARD_VERSION_CONFLICT");
}

export	class	InMemoryCardsRepository	implements	CardsRepository
{
	private	readonly	cards = new Map<string, Card>();
	private	readonly	cardAssignees = new Map<string, Set<string>>();

	async	create(input: CreateCardInput): Promise<Card>
	{
		let	now;
		let	cards;
		let	card;

		now = new Date();
		cards = this.getActiveCards(input.listId);
		card = {
			id: createRandomToken(16),
			listId: input.listId,
			createdById: input.actorUserId,

			title: input.title.trim(),
			priority: input.priority ?? 'Low',
			description: input.description?.trim() || null,
			position: cards.length ? Math.max(...cards.map((item) => item.position)) + 1000 : 1000,
			dueDate: input.dueDate ?? null,
			version: 0,
			assigneeIds: [],

			createdAt: now,
			updatedAt: now,
			archivedAt: null
		};
		this.cards.set(card.id, card);
		return card;
	}

	async	listByListId(listId: string, pagination: PaginationInput): Promise<Page<Card>>
	{
		return paginateArray(this.getActiveCards(listId), pagination);
	}

	async	listAllByListId(listId: string): Promise<Card[]>
	{
		return this.getActiveCards(listId);
	}

	async	findById(cardId: string): Promise<Card | null>
	{
		let	card;

		card = this.cards.get(cardId);
		if (!card || card.archivedAt)
			return null;
		return card;
	}

	async	update(input: UpdateCardInput, expectedListId: string): Promise<Card>
	{
		let	card: Card | undefined;
		let	updated: Card;

		card = this.cards.get(input.cardId);
		if (!card || card.archivedAt) throw notFound("Card not found", "CARD_NOT_FOUND");
		assertCardVersion(card.version, input.version);
		if (card.listId !== expectedListId) throw conflict("Card was moved. Reload and try again.", "CARD_MOVED");
		if (input.assigneeIds !== undefined)
		{
			await this.replaceAssignees(input.cardId, input.assigneeIds);
			card.assigneeIds = await this.listAssigneeIds(input.cardId);
		}
		updated = {
			...card,
			version: card.version + 1,
			title: input.title?.trim() ?? card.title,
			priority: input.priority ?? card.priority,
			description: input.description === undefined ? card.description : input.description?.trim() || null,
			dueDate: input.dueDate === undefined ? card.dueDate : input.dueDate,
			updatedAt: new Date(),
			assigneeIds: input.assigneeIds !== undefined
			? [...input.assigneeIds].sort()
			: [...(this.cardAssignees.get(input.cardId) ?? [])].sort(),
		};
		this.cards.set(input.cardId, updated);
		return { ...updated };
	}

	async	move(input: MoveCardInput, expectedListId: string): Promise<Card>
	{
		let	card;
		let	targetCards;

		card = this.cards.get(input.cardId);
		if (!card || card.archivedAt) throw notFound("Card not found", "CARD_NOT_FOUND");
		assertCardVersion(card.version, input.version);
		if (card.listId !== expectedListId) throw conflict("Card was moved. Reload and try again.", "CARD_MOVED");
		targetCards = this.getActiveCards(input.targetListId).filter((item) => item.id !== card.id);
		const updated: Card = {
			...card,
			version: card.version + 1,
			listId: input.targetListId,
			position: targetCards.length ? Math.max(...targetCards.map((item) => item.position)) + 1000 : 1000,
			updatedAt: new Date(),
			assigneeIds: [...(this.cardAssignees.get(input.cardId) ?? [])].sort(),
		};
		this.cards.set(input.cardId, updated);
		return { ...updated };
	}

	async	archive(cardId: string, expectedListId: string): Promise<Card>
	{
		let	card;

		card = this.cards.get(cardId);
		if (!card || card.archivedAt) throw notFound("Card not found", "CARD_NOT_FOUND");
		if (card.listId !== expectedListId) throw conflict("Card was moved. Reload and try again.", "CARD_MOVED");
		const updated: Card = {
		...card,
		archivedAt: new Date(),
		version: card.version + 1,
		updatedAt: new Date(),
		assigneeIds: [...(this.cardAssignees.get(cardId) ?? [])].sort(),
		};
		this.cards.set(cardId, updated);
		return { ...updated };
	}

	async	replaceAssignees(cardId: string, assigneeIds: string[]): Promise<void>
	{
		this.cardAssignees.set(cardId, new Set(assigneeIds));
		const card = this.cards.get(cardId);
		if (card) card.assigneeIds = [...assigneeIds].sort();
	}

	async	listAssigneeIds(cardId: string): Promise<string[]>
	{
		const set = this.cardAssignees.get(cardId);
		return set ? [...set].sort() : [];
	}

	async assertAssigneesHaveBoardAccess(cardId: string, userIds: string[]): Promise<void>
	{
		// In-memory stub: skip validation. Tests that exercise this should use
		// the Prisma repo, or explicitly seed the board/org membership tables.
		// for the repository contract, skipping is fine.
		void cardId;
		void userIds;
	}

	private	getActiveCards(listId: string): Card[]
	{
		return [...this.cards.values()]
			.filter((card) => card.listId === listId && !card.archivedAt)
			.sort((left, right) => left.position - right.position);
	}
}
