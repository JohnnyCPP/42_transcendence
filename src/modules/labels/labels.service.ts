import { notFound } from "../../shared/errors/httpErrors.js";
import type { BoardEventPublisher } from "../../ws/boardEvents.js";
import type { BoardsService } from "../boards/boards.service.js";
import type { CardLabelInput, CreateLabelInput, DeleteLabelInput, Label, UpdateLabelInput } from "./labels.types.js";
import type { CardsService } from "../cards/cards.service.js";
import type { LabelsRepository } from "./labels.repository.js";

export	class	LabelsService
{
	constructor(private readonly labelsRepository: LabelsRepository,
				private readonly boardsService: BoardsService,
				private readonly cardsService: CardsService,
				private readonly boardEvents: BoardEventPublisher) {}

	async	createLabel(input: CreateLabelInput): Promise<Label>
	{
		let	label;

		await this.boardsService.getByBoardIdAndUserId(input.boardId, input.actorUserId, "write");
		label = await this.labelsRepository.create({

			boardId: input.boardId,
			name: input.name,
			color: input.color.toLowerCase()
		});
		this.boardEvents.publish(label.boardId, { type: "label:created", label }, input.actorUserId);
		return label;
	}

	async	listBoardLabels(boardId: string, actorUserId: string): Promise<Label[]>
	{
		await this.boardsService.getByBoardIdAndUserId(boardId, actorUserId, "read");
		return this.labelsRepository.listByBoardId(boardId);
	}

	async	updateLabel(input: UpdateLabelInput): Promise<Label>
	{
		let	updated;

		const	label = await this.getLabelForUser(input.labelId, input.actorUserId, "write");

		updated = await this.labelsRepository.update(label.id, {

			name: input.name,
			color: input.color?.toLowerCase()
		});
		this.boardEvents.publish(updated.boardId, { type: "label:updated", label: updated }, input.actorUserId);
		return updated;
	}

	async	deleteLabel(input: DeleteLabelInput): Promise<Label>
	{
		let	deleted;

		const	label = await this.getLabelForUser(input.labelId, input.actorUserId, "write");

		deleted = await this.labelsRepository.delete(label.id);
		this.boardEvents.publish(deleted.boardId, { type: "label:deleted", labelId: deleted.id }, input.actorUserId);
		return deleted;
	}

	async	listCardLabels(cardId: string, actorUserId: string): Promise<Label[]>
	{
		let	boardId;

		boardId = await this.cardsService.getBoardIdOfCard(cardId, actorUserId, "read");
		return this.listLabelsOfCardOnBoard(cardId, boardId);
	}

	async	addLabelToCard(input: CardLabelInput): Promise<Label[]>
	{
		let	boardId;
		let	label;
		let	labels;

		boardId = await this.cardsService.getBoardIdOfCard(input.cardId, input.actorUserId, "write");
		label = await this.labelsRepository.findById(input.labelId);
		if (!label || label.boardId !== boardId)
			throw notFound("Label not found", "LABEL_NOT_FOUND");
		await this.labelsRepository.attachToCard(input.cardId, label.id);
		labels = await this.listLabelsOfCardOnBoard(input.cardId, boardId);
		this.boardEvents.publish(boardId, { type: "card:labels-changed", cardId: input.cardId, labels }, input.actorUserId);
		return labels;
	}

	async	removeLabelFromCard(input: CardLabelInput): Promise<Label[]>
	{
		let	boardId;
		let	labels;

		boardId = await this.cardsService.getBoardIdOfCard(input.cardId, input.actorUserId, "write");
		await this.labelsRepository.detachFromCard(input.cardId, input.labelId);
		labels = await this.listLabelsOfCardOnBoard(input.cardId, boardId);
		this.boardEvents.publish(boardId, { type: "card:labels-changed", cardId: input.cardId, labels }, input.actorUserId);
		return labels;
	}

	private	async	getLabelForUser(labelId: string,
									actorUserId: string,
									permission: "read" | "write"): Promise<Label>
	{
		let	label;

		label = await this.labelsRepository.findById(labelId);
		if (!label)
			throw notFound("Label not found", "LABEL_NOT_FOUND");
		await this.boardsService.getByBoardIdAndUserId(label.boardId, actorUserId, permission);
		return label;
	}

	private	async	listLabelsOfCardOnBoard(cardId: string, boardId: string): Promise<Label[]>
	{
		const	labels = await this.labelsRepository.listByCardId(cardId);

		return labels.filter((label) => label.boardId === boardId);
	}
}
