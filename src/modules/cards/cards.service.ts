import { defaultPagination } from "../../shared/pagination.js";
import { notFound } from "../../shared/errors/httpErrors.js";
import { NOTIFICATION_TYPES } from "../notifications/notifications.types.js";
import type { ArchiveCardInput, Card, CreateCardInput, MoveCardInput, UpdateCardInput } from "./cards.types.js";
import type { CardsRepository } from "./cards.repository.js";
import type { BoardEventPublisher } from "../../ws/boardEvents.js";
import type { BoardList } from "../lists/lists.types.js";
import type { ListsService } from "../lists/lists.service.js";
import type { NotificationsService } from "../notifications/notifications.service.js";
import type { Page, PaginationInput } from "../../shared/pagination.js";

export	class	CardsService
{
	constructor(private readonly cardsRepository: CardsRepository,
				private readonly listsService: ListsService,
				private readonly boardEvents: BoardEventPublisher,
			    private readonly notificationsService: NotificationsService) {}

	async	createCard(input: CreateCardInput): Promise<Card>
	{
		let	list;
		let	card;

		list = await this.listsService.getByListIdAndUserId(input.listId, input.actorUserId, "write");
		card = await this.cardsRepository.create(input);
		this.boardEvents.publish(list.boardId, { type: "card:created", card }, input.actorUserId);
		return card;
	}

	async	listCardsByListId(listId: string, actorUserId: string, pagination: PaginationInput = defaultPagination): Promise<Page<Card>>
	{
		await this.listsService.getByListIdAndUserId(listId, actorUserId);
		return this.cardsRepository.listByListId(listId, pagination);
	}

	async	listAllByListId(listId: string, actorUserId: string): Promise<Card[]>
	{
		await this.listsService.getByListIdAndUserId(listId, actorUserId, "read");
		return this.cardsRepository.listAllByListId(listId);
	}

	async	getCardForUser(cardId: string,
						   actorUserId: string,
						   permission: "read" | "write" = "read"): Promise<Card>
	{
		return (await this.getCardWithList(cardId, actorUserId, permission)).card;
	}

	// Tablero de la tarjeta, si el usuario tiene ese permiso sobre ella (Story 9.4).
	async	getBoardIdOfCard(cardId: string,
							 actorUserId: string,
							 permission: "read" | "write"): Promise<string>
	{
		return (await this.getCardWithList(cardId, actorUserId, permission)).list.boardId;
	}

	async	updateCard(input: UpdateCardInput): Promise<Card>
	{
		const	{ card: current, list } = await this.getCardWithList(input.cardId, input.actorUserId, "write");
		const	before = new Set(current.assigneeIds);
		const	desired = input.assigneeIds !== undefined ? new Set(input.assigneeIds) : before;
		const	added = [...desired].filter((id) => !before.has(id));
		const	removed = [...before].filter((id) => !desired.has(id));

		if (added.length > 0)
		{
			await this.cardsRepository.assertAssigneesHaveBoardAccess(current.id, added);
		}
		const card = await this.cardsRepository.update({ ...input, cardId: current.id }, current.listId);
		this.boardEvents.publish(list.boardId, { type: "card:updated", card }, input.actorUserId);
		for (const userId of added)
		{
			void this.notificationsService.notify({
				userId,
				actorId: input.actorUserId,
				type: NOTIFICATION_TYPES.CARD_ASSIGNED,
				entityType: "card",
				entityId: card.id,
				payload: {
					cardId: card.id,
					cardTitle: card.title,
					boardId: list.boardId,
					listId: card.listId
				}
			});
		}
		for (const userId of removed)
		{
			void this.notificationsService.notify({
				userId,
				actorId: input.actorUserId,
				type: NOTIFICATION_TYPES.CARD_UNASSIGNED,
				entityType: "card",
				entityId: card.id,
				payload: { cardId: card.id, cardTitle: card.title, boardId: list.boardId }
			});
		}
		const dueDateChanged = input.dueDate !== undefined &&
								(current.dueDate?.getTime() ?? null) !== (input.dueDate?.getTime() ?? null);
		if (dueDateChanged)
		{
			for (const userId of card.assigneeIds)
			{
				void this.notificationsService.notify({
					userId,
					actorId: input.actorUserId,
					type: NOTIFICATION_TYPES.CARD_DUE_DATE_CHANGED,
					entityType: "card",
					entityId: card.id,
					payload: {
						cardId: card.id,
						cardTitle: card.title,
						boardId: list.boardId,
						dueDate: card.dueDate ? card.dueDate.toISOString() : null,
						previousDueDate: current.dueDate ? current.dueDate.toISOString() : null,
					},
				});
			}
		}
		return card;
	}

	async	moveCard(input: MoveCardInput): Promise<Card>
	{
		let	card;
		const	{ card: current, list: sourceList } = await this.getCardWithList(input.cardId, input.actorUserId, "write");
		const	targetList = await this.listsService.getByListIdAndUserId(input.targetListId, input.actorUserId, "write");

		// Se guarda antes de mover: el repositorio puede modificar el mismo objeto.
		const	fromListId = sourceList.id;
		card = await this.cardsRepository.move({ ...input, cardId: current.id }, fromListId);
		this.boardEvents.publish(targetList.boardId, { type: "card:moved", card, fromListId }, input.actorUserId);
		// Si cambia de tablero, en el de origen la tarjeta simplemente desaparece.
		if (sourceList.boardId !== targetList.boardId)
			this.boardEvents.publish(sourceList.boardId, { type: "card:deleted", cardId: card.id, listId: fromListId }, input.actorUserId);
		if (sourceList.id !== targetList.id)
		{
			for (const userId of current.assigneeIds)
			{
				void this.notificationsService.notify({
					userId,
					actorId: input.actorUserId,
					type: NOTIFICATION_TYPES.CARD_MOVED,
					entityType: "card",
					entityId: card.id,
					payload: {
						cardId: card.id,
						cardTitle: card.title,
						fromListId: sourceList.id,
						fromListName: sourceList.name,
						toListId: targetList.id,
						toListName: targetList.name,
						boardId: targetList.boardId,
					},
				});
			}
		}
		return card;
	}

	async	archiveCard(input: ArchiveCardInput): Promise<Card>
	{
		let	card;
		const	{ card: current, list } = await this.getCardWithList(input.cardId, input.actorUserId, "write");

		card = await this.cardsRepository.archive(current.id, current.listId);
		this.boardEvents.publish(list.boardId, { type: "card:deleted", cardId: card.id, listId: card.listId }, input.actorUserId);
		for (const userId of current.assigneeIds)
		{
			void this.notificationsService.notify({
				userId,
				actorId: input.actorUserId,
				type: NOTIFICATION_TYPES.CARD_DELETED,
				entityType: "card",
				entityId: card.id,
				payload: {
					cardId: card.id,
					cardTitle: current.title,
					boardId: list.boardId,
					listId: card.listId,
				},
			});
		}
		return card;
	}

	// Como getCardForUser, pero devuelve también la lista que ya se carga para
	// comprobar permisos: de ahí sale el boardId de los eventos sin otra consulta.
	private	async	getCardWithList(cardId: string,
									actorUserId: string,
									permission: "read" | "write"): Promise<{ card: Card; list: BoardList }>
	{
		let	card;
		let	list;

		card = await this.cardsRepository.findById(cardId);
		if (!card)
			throw notFound("Card not found", "CARD_NOT_FOUND");
		list = await this.listsService.getByListIdAndUserId(card.listId, actorUserId, permission);
		return { card, list };
	}
}
