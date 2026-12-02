import { toNotificationMessage } from "./notifications.js";
import type { NotificationDispatcher } from "./notifications.js";
import type { Notification } from "../modules/notifications/notifications.types.js";
import type { PresenceService } from "./presenceService.js";

export	class	WebSocketNotificationDispatcher implements NotificationDispatcher {

	constructor(private readonly presence: PresenceService)
	{}

	dispatch(notification: Notification): void {
		this.presence.sendToUser(notification.userId, toNotificationMessage(notification));
	}
}
