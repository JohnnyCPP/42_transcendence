import type {
	CreateNotificationInput,
	ListNotificationsOptions,
	ListNotificationsResult,
	Notification
} from "./notifications.types.js";

export	interface	NotificationsRepository
{
	create(input: CreateNotificationInput): Promise<Notification>;

	listForUser(userId: string, options: ListNotificationsOptions): Promise<ListNotificationsResult>;

	countUnread(userId: string): Promise<number>;

	markRead(userId: string, notificationId: string): Promise<Notification | null>;

	markAllRead(userId: string): Promise<number>;

	softDelete(userId: string, notificationId: string): Promise<boolean>;
}

export	class	InMemoryNotificationsRepository	implements	NotificationsRepository
{
	private	readonly	rows = new Map<string, Notification>();

	async	create(input: CreateNotificationInput): Promise<Notification>
	{
		let	row;

		row = {
			id: input.id,
			userId: input.userId,
			actorId: input.actorId,
			type: input.type,
			entityType: input.entityType,
			entityId: input.entityId,
			payload: { ...input.payload }, // copy to avoid aliasing caller state
			readAt: null,
			createdAt: new Date(),
			deletedAt: null
		};

		if (this.rows.has(row.id))
		{
			throw new Error(`Duplicate notification id: ${row.id}`);
		}
		this.rows.set(row.id, row);
		return clone(row);
	}

	async	listForUser(userId: string, options: ListNotificationsOptions): Promise<ListNotificationsResult>
	{
		let	unreadOnly;
		let	limit;
		let	cursor;
		let	filtered;
		let	cursorIndex;
		let	hasNext;
		let	items;
		let	nextCursor;

		({ unreadOnly, limit, cursor } = options);

		filtered = [...this.rows.values()].filter((row) =>
		{
			if (row.userId !== userId)
				return false;
			if (row.deletedAt !== null)
				return false;
			if (unreadOnly && row.readAt !== null)
				return false;
			return true;
		});

		filtered.sort((a, b) =>
		{
			let	byCreated;

			byCreated = b.createdAt.getTime() - a.createdAt.getTime();
			if (byCreated !== 0)
				return byCreated;
			return b.id.localeCompare(a.id);
		});

		if (cursor)
		{
			cursorIndex = filtered.findIndex((row) => row.id === cursor);
			if (cursorIndex >= 0)
				filtered = filtered.slice(cursorIndex + 1);
		}

		hasNext = filtered.length > limit;
		items = (hasNext ? filtered.slice(0, limit) : filtered).map(clone);
		nextCursor = hasNext ? items[items.length - 1].id : null;

		return { items, nextCursor };
	}

	async	countUnread(userId: string): Promise<number>
	{
		let	count;
		let	row;

		count = 0;
		for (row of this.rows.values())
		{
			if (row.userId === userId && row.readAt === null && row.deletedAt === null)
				count += 1;
		}
		return count;
	}

	async	markRead(userId: string, notificationId: string): Promise<Notification | null>
	{
		let	row;

		row = this.rows.get(notificationId);
		if (!row)
			return null;
		if (row.userId !== userId)
			return null;
		if (row.deletedAt !== null)
			return null;

		if (row.readAt === null)
			row.readAt = new Date();
		return clone(row);
	}

	async	markAllRead(userId: string): Promise<number>
	{
		let	now;
		let	count;
		let	row;

		now = new Date();
		count = 0;
		for (row of this.rows.values())
		{
			if (row.userId === userId && row.readAt === null && row.deletedAt === null)
			{
				row.readAt = now;
				count += 1;
			}
		}
		return count;
	}

	async	softDelete(userId: string, notificationId: string): Promise<boolean>
	{
		let	row;

		row = this.rows.get(notificationId);
		if (!row)
			return false;
		if (row.userId !== userId)
			return false;
		if (row.deletedAt !== null)
			return false;
		row.deletedAt = new Date();
		return true;
	}

	_reset(): void
	{
		this.rows.clear();
	}

	_all(): Notification[]
	{
		return [...this.rows.values()].map(clone);
	}
}

function	clone(row: Notification): Notification
{
	return {
		...row,
		payload: { ...row.payload },
	};
}
