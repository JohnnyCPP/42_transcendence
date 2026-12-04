import type { PrismaClient, Prisma } from "@prisma/client";
import type { NotificationsRepository } from "./notifications.repository.js";
import type {
	CreateNotificationInput,
	ListNotificationsOptions,
	ListNotificationsResult,
	Notification
} from "./notifications.types.js";

export	class	PrismaNotificationsRepository	implements	NotificationsRepository
{
	constructor(private readonly prisma: PrismaClient) {}

	async	create(input: CreateNotificationInput): Promise<Notification>
	{
		let	row;

		row = await this.prisma.notification.create({
			data: {
				id: input.id,
				userId: input.userId,
				actorId: input.actorId,
				type: input.type,
				entityType: input.entityType,
				entityId: input.entityId,
				payload: input.payload as Prisma.InputJsonValue
			}
		});
		return toDomain(row);
	}

	async	listForUser(userId: string, options: ListNotificationsOptions): Promise<ListNotificationsResult>
	{
		let	unreadOnly;
		let	limit;
		let	cursor;
		let	rows;
		let	hasNext;
		let	items;
		let	nextCursor;

		({ unreadOnly, limit, cursor } = options);

		rows = await this.prisma.notification.findMany({
			where: {
				userId,
				deletedAt: null,
				...(unreadOnly ? { readAt: null } : {}),
				...(cursor ? { id: { not: cursor } } : {})
			},

			orderBy: [{ createdAt: "desc" }, { id: "desc" }],
			take: limit + 1 // fetch one extra to know if there is a next page
		});

		hasNext = rows.length > limit;
		items = (hasNext ? rows.slice(0, limit) : rows).map(toDomain);
		nextCursor = hasNext ? items[items.length - 1].id : null;

		return { items, nextCursor };
	}

	async	countUnread(userId: string): Promise<number>
	{
		return this.prisma.notification.count({
			where: { userId, readAt: null, deletedAt: null }
		});
	}

	async	markRead(userId: string, notificationId: string): Promise<Notification | null>
	{
		let	result;
		let	row;

		result = await this.prisma.notification.updateMany({
			where: { id: notificationId, userId, deletedAt: null },
			data: { readAt: new Date() }
		});

		if (result.count === 0)
			return null;

		row = await this.prisma.notification.findUnique({ where: { id: notificationId } });
		return row ? toDomain(row) : null;
	}

	async	markAllRead(userId: string): Promise<number>
	{
		let	result;

		result = await this.prisma.notification.updateMany({
			where: { userId, readAt: null, deletedAt: null },
			data: { readAt: new Date() }
		});
		return result.count;
	}

	async	softDelete(userId: string, notificationId: string): Promise<boolean>
	{
		let	result;

		result = await this.prisma.notification.updateMany({
			where: { id: notificationId, userId, deletedAt: null },
			data: { deletedAt: new Date() }
		});
		return result.count > 0;
	}
}

type	NotificationRow = {
	id: string;
	userId: string;
	actorId: string | null;
	type: string;
	entityType: string;
	entityId: string;
	payload: Prisma.JsonValue;
	readAt: Date | null;
	createdAt: Date;
	deletedAt: Date | null;
};

function	toDomain(row: NotificationRow): Notification
{
	return {
		id: row.id,
		userId: row.userId,
		actorId: row.actorId,

		type: row.type as Notification["type"],
		entityType: row.entityType as Notification["entityType"],
		entityId: row.entityId,
		payload: (row.payload ?? {}) as Record<string, unknown>,
		readAt: row.readAt,
		createdAt: row.createdAt,
		deletedAt: row.deletedAt
	};
}
