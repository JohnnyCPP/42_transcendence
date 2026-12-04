import type { Notification } from "../modules/notifications/notifications.types.js";

export	interface	NotificationDispatcher
{
	dispatch(notification: Notification): void;
}

export	type	NotificationMessage = {
	type: "notification:new";
	notification: {
		id: string;
		userId: string;
		actorId: string | null;
		type: Notification["type"];
		entityType: Notification["entityType"];
		entityId: string;
		payload: Notification["payload"];
		readAt: string | null;
		createdAt: string;
	};
};

export	function	toNotificationMessage(n: Notification): NotificationMessage
{
	return {
		type: "notification:new",
		notification: {
			id: n.id,
			userId: n.userId,
			actorId: n.actorId,
			type: n.type,
			entityType: n.entityType,
			entityId: n.entityId,
			payload: n.payload,
			readAt: n.readAt ? n.readAt.toISOString() : null,
			createdAt: n.createdAt.toISOString()
		}
	};
}

export	const	noopNotifications: NotificationDispatcher = { dispatch: () => {} };
