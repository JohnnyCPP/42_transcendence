import { randomUUID } from "node:crypto";
import type { NotificationsRepository } from "./notifications.repository.js";
import type { NotificationDispatcher } from "../../ws/notifications.js";
import type { Notification, NotificationType, NotificationEntityType } from "./notifications.types.js";
import { AppError } from "../../shared/errors/AppError.js";

export	type	NotifyInput = {
	userId: string;
	actorId: string | null;
	type: NotificationType;
	entityType: NotificationEntityType;
	entityId: string;
	payload?: Record<string, unknown>;
};

export	class	NotificationsService
{
	constructor(private readonly repository: NotificationsRepository,
				private readonly dispatcher: NotificationDispatcher, 
			    private readonly logError: (error: unknown, context: string) => void = () => {})
	{}

	async	notify(input: NotifyInput): Promise<void>
	{
		let	notification;

		if (input.userId === input.actorId)
			return;
		try 
		{
			notification = await this.repository.create({
				id: randomUUID(),
				userId: input.userId,
				actorId: input.actorId,
				type: input.type,
				entityType: input.entityType,
				entityId: input.entityId,
				payload: input.payload ?? {}
			});
			this.dispatcher.dispatch(notification);
		}
		catch (error) 
		{
			this.logError(error, `notifications.notify:${input.type}`);
		}
	}

	async	notifyMany(inputs: NotifyInput[]): Promise<void>
	{
		let	uniqueInputs;
		let	input;

		uniqueInputs = Array.from(
						new Map(
								inputs.filter((i) => i.userId !== i.actorId)
									  .map((i) => [i.userId, i])
								).values()
		);
		for (input of uniqueInputs)
		{
			await this.notify(input);
		}
	}

	async	listForUser(userId: string, options: { unreadOnly?: boolean; limit?: number; cursor?: string })
	{
		return this.repository.listForUser(userId, {
			unreadOnly: options.unreadOnly ?? false,
			limit: options.limit ?? 20,
			cursor: options.cursor
		});
	}

	async	countUnread(userId: string): Promise<number>
	{
		return this.repository.countUnread(userId);
	}

	async	markRead(userId: string, notificationId: string): Promise<void>
	{
		let	updated;

		updated = await this.repository.markRead(userId, notificationId);
		if (!updated)
		{
			throw new AppError("Notification not found", 404, "NOTIFICATION_NOT_FOUND");
		}
	}

	async	markAllRead(userId: string): Promise<{ count: number }>
	{
		let	count;

		count = await this.repository.markAllRead(userId);
		return { count };
	}

	async	softDelete(userId: string, notificationId: string): Promise<void>
	{
		let	deleted;

		deleted = await this.repository.softDelete(userId, notificationId);
		if (!deleted)
		{
			throw new AppError("Notification not found", 404, "NOTIFICATION_NOT_FOUND");
		}
	}
}
