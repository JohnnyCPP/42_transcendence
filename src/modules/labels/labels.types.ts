import { z } from "zod";

export	type	Label =
{
	id: string;
	boardId: string;

	name: string;
	color: string;
};

export	type	CreateLabelInput =
{
	boardId: string;
	actorUserId: string;

	name: string;
	color: string;
};

export	type	UpdateLabelInput =
{
	labelId: string;
	actorUserId: string;

	name?: string;
	color?: string;
};

export	type	DeleteLabelInput =
{
	labelId: string;
	actorUserId: string;
};

export	type	CardLabelInput =
{
	cardId: string;
	labelId: string;
	actorUserId: string;
};

export	const	labelSchema = z.object({

	id: z.string(),
	boardId: z.string(),

	name: z.string(),
	color: z.string()
});

export	const	labelErrorSchema = z.object({
	error: z.string(),
	message: z.string()
});

const	labelNameSchema = z.string().trim().min(1).max(50);
const	labelColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex value such as #1a2b3c");

const	commonSessionErrors = {
	401: labelErrorSchema.describe("Authentication required."),
	404: labelErrorSchema.describe("Board, card or label not found, or not accessible to the caller.")
} as const;

const	observerError = labelErrorSchema.describe("Observers have read-only access.");

const	nameTakenError = labelErrorSchema.describe("`LABEL_NAME_TAKEN`: another label of the same board already uses this name.");

export	const	createLabelDocs = {

	tags: ["Labels"],

	summary: "Create a label",

	description:
		"Creates a label on the given board. The caller must have `write` access to the board. " +
		"Label names are unique per board (409 `LABEL_NAME_TAKEN`). `color` is a `#rrggbb` hex value.",

	params: z.object({
		boardId: z.string().min(1)
	}),

	body: z.object({
		name: labelNameSchema,
		color: labelColorSchema
	}),

	response: {
		200: z.object({ label: labelSchema }).describe("The created label."),
		...commonSessionErrors,
		403: observerError,
		409: nameTakenError
	}
} as const;

export	const	listBoardLabelsDocs = {

	tags: ["Labels"],

	summary: "List the labels of a board",

	description:
		"Returns every label defined on the board, ordered by name. " +
		"The caller must have at least `read` access to the board.",

	params: z.object({
		boardId: z.string().min(1)
	}),

	response: {
		200: z.object({ labels: z.array(labelSchema) }).describe("Labels of the board."),
		...commonSessionErrors
	}
} as const;

export	const	updateLabelDocs = {

	tags: ["Labels"],

	summary: "Update a label",

	description:
		"Partially updates a label: only the provided fields change, and at least one must be provided. " +
		"The caller must have `write` access to the label's board.",

	params: z.object({
		labelId: z.string().min(1)
	}),

	body: z.object({
		name: labelNameSchema.optional(),
		color: labelColorSchema.optional()
	}).refine((body) => body.name !== undefined || body.color !== undefined, {

		message: "At least one field must be provided"
	}),

	response: {
		200: z.object({ label: labelSchema }).describe("The updated label."),
		...commonSessionErrors,
		403: observerError,
		409: nameTakenError
	}
} as const;

export	const	deleteLabelDocs = {

	tags: ["Labels"],

	summary: "Delete a label",

	description:
		"Permanently deletes the label and removes it from every card that had it. " +
		"The caller must have `write` access to the label's board.",

	params: z.object({
		labelId: z.string().min(1)
	}),

	response: {
		200: z.object({ ok: z.literal(true) } as const).describe("The label was deleted."),
		...commonSessionErrors,
		403: observerError
	}
} as const;

export	const	listCardLabelsDocs = {

	tags: ["Labels"],

	summary: "List the labels of a card",

	description:
		"Returns the labels attached to the card, ordered by name. " +
		"The caller must have at least `read` access to the card's board.",

	params: z.object({
		cardId: z.string().min(1)
	}),

	response: {
		200: z.object({ labels: z.array(labelSchema) }).describe("Labels attached to the card."),
		...commonSessionErrors
	}
} as const;

export	const	addCardLabelDocs = {

	tags: ["Labels"],

	summary: "Attach a label to a card",

	description:
		"Attaches a label to a card. The label must belong to the same board as the card (otherwise 404). " +
		"Idempotent: attaching a label that is already attached succeeds. Returns the card's labels after the change. " +
		"The caller must have `write` access to the card's board.",

	params: z.object({
		cardId: z.string().min(1),
		labelId: z.string().min(1)
	}),

	response: {
		200: z.object({ labels: z.array(labelSchema) }).describe("Labels attached to the card after the change."),
		...commonSessionErrors,
		403: observerError
	}
} as const;

export	const	removeCardLabelDocs = {

	tags: ["Labels"],

	summary: "Detach a label from a card",

	description:
		"Detaches a label from a card. Idempotent: detaching a label that is not attached succeeds. " +
		"Returns the card's labels after the change. The caller must have `write` access to the card's board.",

	params: z.object({
		cardId: z.string().min(1),
		labelId: z.string().min(1)
	}),

	response: {
		200: z.object({ labels: z.array(labelSchema) }).describe("Labels attached to the card after the change."),
		...commonSessionErrors,
		403: observerError
	}
} as const;
