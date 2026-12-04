import { conflict, notFound } from "../../shared/errors/httpErrors.js";
import { createRandomToken } from "../../shared/crypto/createRandomToken.js";
import type { AppError } from "../../shared/errors/AppError.js";
import type { Label } from "./labels.types.js";

export	interface	LabelsRepository
{
	create(input: { boardId: string; name: string; color: string }): Promise<Label>;

	findById(labelId: string): Promise<Label | null>;

	listByBoardId(boardId: string): Promise<Label[]>;

	update(labelId: string, changes: { name?: string; color?: string }): Promise<Label>;

	delete(labelId: string): Promise<Label>;

	listByCardId(cardId: string): Promise<Label[]>;

	attachToCard(cardId: string, labelId: string): Promise<void>;

	detachFromCard(cardId: string, labelId: string): Promise<void>;
}

export	function	labelNameTaken(): AppError
{
	return conflict("A label with this name already exists on this board", "LABEL_NAME_TAKEN");
}

function	compareByName(left: Label, right: Label): number
{
	if (left.name < right.name)
		return -1;
	return left.name > right.name ? 1 : 0;
}

export	class	InMemoryLabelsRepository	implements	LabelsRepository
{
	private	readonly	labels = new Map<string, Label>();
	private	readonly	cardLabels = new Map<string, Set<string>>();

	async	create(input: { boardId: string; name: string; color: string }): Promise<Label>
	{
		let	label;

		this.assertNameAvailable(input.boardId, input.name);
		label = {
			id: createRandomToken(16),
			boardId: input.boardId,
			name: input.name,
			color: input.color
		};
		this.labels.set(label.id, label);
		return { ...label };
	}

	async	findById(labelId: string): Promise<Label | null>
	{
		const	label = this.labels.get(labelId);

		return label ? { ...label } : null;
	}

	async	listByBoardId(boardId: string): Promise<Label[]>
	{
		return [...this.labels.values()]
			.filter((label) => label.boardId === boardId)
			.sort(compareByName)
			.map((label) => ({ ...label }));
	}

	async	update(labelId: string, changes: { name?: string; color?: string }): Promise<Label>
	{
		let	current;
		let	updated;

		current = this.labels.get(labelId);
		if (!current)
			throw notFound("Label not found", "LABEL_NOT_FOUND");
		if (changes.name !== undefined && changes.name !== current.name)
			this.assertNameAvailable(current.boardId, changes.name, current.id);
		updated = {
			...current,
			name: changes.name ?? current.name,
			color: changes.color ?? current.color
		};
		this.labels.set(labelId, updated);
		return { ...updated };
	}

	async	delete(labelId: string): Promise<Label>
	{
		const	label = this.labels.get(labelId);

		if (!label)
			throw notFound("Label not found", "LABEL_NOT_FOUND");
		this.labels.delete(labelId);
		for (const attached of this.cardLabels.values())
			attached.delete(labelId);
		return { ...label };
	}

	async	listByCardId(cardId: string): Promise<Label[]>
	{
		const	attached = this.cardLabels.get(cardId) ?? new Set<string>();

		return [...this.labels.values()]
			.filter((label) => attached.has(label.id))
			.sort(compareByName)
			.map((label) => ({ ...label }));
	}

	async	attachToCard(cardId: string, labelId: string): Promise<void>
	{
		let	attached;

		if (!this.labels.has(labelId))
			throw notFound("Label not found", "LABEL_NOT_FOUND");
		attached = this.cardLabels.get(cardId);
		if (!attached)
		{
			attached = new Set<string>();
			this.cardLabels.set(cardId, attached);
		}
		attached.add(labelId);
	}

	async	detachFromCard(cardId: string, labelId: string): Promise<void>
	{
		this.cardLabels.get(cardId)?.delete(labelId);
	}

	private	assertNameAvailable(boardId: string, name: string, ignoredLabelId?: string): void
	{
		for (const label of this.labels.values())
		{
			if (label.boardId === boardId && label.name === name && label.id !== ignoredLabelId)
				throw labelNameTaken();
		}
	}
}
