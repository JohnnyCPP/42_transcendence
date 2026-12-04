import { z } from "zod";

export	const	NOTIFICATION_TYPES = {
	CARD_ASSIGNED: "card_assigned",
	CARD_UNASSIGNED: "card_unassigned",
	COMMENT_ADDED: "comment_added",
	CARD_MOVED: "card_moved",
	CARD_DUE_DATE_CHANGED: "card_due_date_changed",
	CARD_DELETED: "card_deleted",
	ORG_MEMBER_ADDED: "org_member_added",
	ORG_MEMBER_REMOVED: "org_member_removed",
	ORG_ROLE_CHANGED: "org_role_changed",
	BOARD_MEMBER_ADDED: "board_member_added",
	BOARD_MEMBER_REMOVED: "board_member_removed",
	BOARD_INVITATION: "board_invitation",
	ORG_INVITATION: "org_invitation",
} as const;

export	type	NotificationType = typeof NOTIFICATION_TYPES[keyof typeof NOTIFICATION_TYPES];

export	type	NotificationEntityType = "card" | "board" | "organization" | "user";

export	type	Notification = {
	id: string;
	userId: string;
	actorId: string | null;
	entityId: string;

	type: NotificationType;
	entityType: NotificationEntityType;
	payload: Record<string, unknown>;

	readAt: Date | null;
	createdAt: Date;
	deletedAt: Date | null;
};

export	type	CreateNotificationInput = {
	id: string;
	userId: string;
	actorId: string | null;
	type: NotificationType;
	entityType: NotificationEntityType;
	entityId: string;
	payload: Record<string, unknown>;
};

export	type	ListNotificationsOptions = {
	unreadOnly: boolean;
	limit: number;
	cursor?: string | null;
};

export	type	ListNotificationsResult = {
	items: Notification[];
	nextCursor: string | null;
};

// ------------------------------------------------------------------------- //
// HTTP schemas and OpenAPI documentation
// ------------------------------------------------------------------------- //

const	notificationTypeValues = Object.values(NOTIFICATION_TYPES) as [NotificationType, ...NotificationType[]];

const	notificationEntityTypeValues: [NotificationEntityType, ...NotificationEntityType[]] =
	["card", "board", "organization", "user"];

const	payloadDescription =
	"Details that depend on `type`:\n" +
	"- `card_assigned`: `cardId`, `cardTitle`, `boardId`, `listId`\n" +
	"- `card_unassigned`: `cardId`, `cardTitle`, `boardId`\n" +
	"- `card_moved`: `cardId`, `cardTitle`, `fromListId`, `fromListName`, `toListId`, `toListName`, `boardId`\n" +
	"- `card_due_date_changed`: `cardId`, `cardTitle`, `boardId`, `dueDate`, `previousDueDate` " +
	"(ISO 8601 strings, or null when there is no date)\n" +
	"- `card_deleted`: `cardId`, `cardTitle`, `boardId`, `listId`";

export	const	notificationSchema = z.object({

	id: z.string(),
	userId: z.string().describe("Recipient of the notification (always the caller)."),
	actorId: z.string().nullable().describe("User whose action caused the notification; null when it has no author."),

	type: z.enum(notificationTypeValues),
	entityType: z.enum(notificationEntityTypeValues).describe("Kind of entity that `entityId` refers to."),
	entityId: z.string(),
	payload: z.record(z.string(), z.unknown()).describe(payloadDescription),

	readAt: z.date().nullable().describe("When the notification was read; null while it is unread."),
	createdAt: z.date()
});

export	const	notificationErrorSchema = z.object({
	error: z.string(),
	message: z.string()
});

const	unauthorizedError = notificationErrorSchema.describe("Authentication required.");

const	notFoundError = notificationErrorSchema.describe(
	"`NOTIFICATION_NOT_FOUND`: the notification does not exist, was deleted, or belongs to another user."
);

export	const	listNotificationsDocs = {

	tags: ["Notifications"],

	summary: "List my notifications",

	description:
		"Returns the caller's notifications, newest first. Deleted notifications are never returned. " +
		"Set `unreadOnly=true` to get only the unread ones.\n\n" +
		"Pagination is cursor-based: pass the `nextCursor` of the previous response as `cursor` to get the " +
		"next page. When `nextCursor` is `null` there are no more pages.\n\n" +
		"New notifications are also pushed in real time over the WebSocket as `notification:new`, " +
		"with the same fields as the items of this list.",

	querystring: z.object({
		unreadOnly: z.enum(["true", "false"]).optional()
			.describe("`true` returns only unread notifications. Defaults to `false`."),
		limit: z.coerce.number().int().min(1).max(100).default(20)
			.describe("Page size (1-100)."),
		cursor: z.string().min(1).optional()
			.describe("The `nextCursor` of the previous page. Omit to start from the newest notification.")
	}),

	response: {
		200: z.object({
			items: z.array(notificationSchema),
			nextCursor: z.string().nullable().describe("Cursor of the next page, or null on the last page.")
		}).describe("One page of notifications."),
		401: unauthorizedError
	}
} as const;

export	const	unreadCountDocs = {

	tags: ["Notifications"],

	summary: "Count my unread notifications",

	description:
		"Returns how many unread, non-deleted notifications the caller has, for example to show a badge. " +
		"New notifications are pushed over the WebSocket as `notification:new`, so a client can increase " +
		"the badge without polling this endpoint.",

	response: {
		200: z.object({
			count: z.number().int().min(0)
		}).describe("Number of unread notifications."),
		401: unauthorizedError
	}
} as const;

export	const	markNotificationReadDocs = {

	tags: ["Notifications"],

	summary: "Mark a notification as read",

	description:
		"Marks one notification of the caller as read. Marking a notification that is already read succeeds. " +
		"Responds 404 when the notification does not exist, was deleted, or belongs to another user " +
		"(the three cases are indistinguishable on purpose).",

	params: z.object({
		id: z.string().min(1).describe("Notification id.")
	}),

	response: {
		200: z.object({ ok: z.literal(true) }).describe("The notification is marked as read."),
		401: unauthorizedError,
		404: notFoundError
	}
} as const;

export	const	markAllNotificationsReadDocs = {

	tags: ["Notifications"],

	summary: "Mark all my notifications as read",

	description:
		"Marks every unread, non-deleted notification of the caller as read and returns how many were changed. " +
		"Returns `count: 0` when there was nothing to mark.",

	response: {
		200: z.object({
			count: z.number().int().min(0).describe("Notifications that were marked as read by this call.")
		}).describe("Result of the operation."),
		401: unauthorizedError
	}
} as const;

export	const	deleteNotificationDocs = {

	tags: ["Notifications"],

	summary: "Delete a notification",

	description:
		"Soft-deletes one notification of the caller: it stops appearing in the list and in the unread count. " +
		"It cannot be restored through the API. A second DELETE of the same notification returns 404.",

	params: z.object({
		id: z.string().min(1).describe("Notification id.")
	}),

	response: {
		200: z.object({ ok: z.literal(true) }).describe("The notification was deleted."),
		401: unauthorizedError,
		404: notFoundError
	}
} as const;
