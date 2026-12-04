import { createRandomToken } from "../../shared/crypto/createRandomToken.js";
import { labelNameTaken } from "./labels.repository.js";
import { notFound } from "../../shared/errors/httpErrors.js";
import type { Label } from "./labels.types.js";
import type { LabelsRepository } from "./labels.repository.js";
import type { PrismaClient } from "@prisma/client";

function	mapLabel(row: { id: string; boardId: string; name: string; color: string }): Label
{
	return {
		id: row.id,
		boardId: row.boardId,
		name: row.name,
		color: row.color
	};
}

// P2002: unique constraint (boardId, name)
// P2025: the row to update/delete does not exist (deleted concurrently)
// P2003: foreign key violation (the label was deleted while attaching it)
function	translateError(error: unknown): never
{
	const	code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;

	if (code === "P2002")
		throw labelNameTaken();
	if (code === "P2025" || code === "P2003")
		throw notFound("Label not found", "LABEL_NOT_FOUND");
	throw error;
}

export	class	PrismaLabelsRepository	implements	LabelsRepository
{
	constructor(private readonly prisma: PrismaClient)
	{}

	async	create(input: { boardId: string; name: string; color: string }): Promise<Label>
	{
		try
		{
			return mapLabel(await this.prisma.label.create({
				data: {
					id: createRandomToken(16),
					boardId: input.boardId,
					name: input.name,
					color: input.color
				}
			}));
		}
		catch (error)
		{
			return translateError(error);
		}
	}

	async	findById(labelId: string): Promise<Label | null>
	{
		const	row = await this.prisma.label.findUnique({ where: { id: labelId } });

		return row ? mapLabel(row) : null;
	}

	async	listByBoardId(boardId: string): Promise<Label[]>
	{
		const	rows = await this.prisma.label.findMany({
			where: { boardId },
			orderBy: { name: "asc" }
		});

		return rows.map(mapLabel);
	}

	async	update(labelId: string, changes: { name?: string; color?: string }): Promise<Label>
	{
		try
		{
			return mapLabel(await this.prisma.label.update({
				where: { id: labelId },
				data: {
					name: changes.name,
					color: changes.color
				}
			}));
		}
		catch (error)
		{
			return translateError(error);
		}
	}

	async	delete(labelId: string): Promise<Label>
	{
		try
		{
			return mapLabel(await this.prisma.label.delete({ where: { id: labelId } }));
		}
		catch (error)
		{
			return translateError(error);
		}
	}

	async	listByCardId(cardId: string): Promise<Label[]>
	{
		const	rows = await this.prisma.cardLabel.findMany({
			where: { cardId },
			include: { label: true },
			orderBy: { label: { name: "asc" } }
		});

		return rows.map((row) => mapLabel(row.label));
	}

	async	attachToCard(cardId: string, labelId: string): Promise<void>
	{
		try
		{
			await this.prisma.cardLabel.createMany({
				data: [{ cardId, labelId }],
				skipDuplicates: true
			});
		}
		catch (error)
		{
			translateError(error);
		}
	}

	async	detachFromCard(cardId: string, labelId: string): Promise<void>
	{
		await this.prisma.cardLabel.deleteMany({ where: { cardId, labelId } });
	}
}
