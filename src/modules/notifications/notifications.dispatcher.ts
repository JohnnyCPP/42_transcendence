import type { Notification } from "./notifications.types.js";

export	interface	NotificationDispatcher {
	dispatch(notification: Notification): void;
}

export	const	noopDispatcher: NotificationDispatcher = {
	dispatch: () => {}
};
