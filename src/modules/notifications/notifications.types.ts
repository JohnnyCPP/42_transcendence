export	type	NotificationType =
	| "card_assigned"
	| "comment_added"
	| "card_moved"
	| "card_due_date_changed"
	| "card_deleted"
	| "org_member_added"
	| "org_member_removed"
	| "org_role_changed"
	| "board_member_added"
	| "board_member_removed"
	| "board_invitation"
	| "org_invitation";

export	type	NotificationEntityType = "card" | "board" | "organization" | "user";

export	type	Notification = {
	id: string;
	userId: string;
	actorId: string | null;
	type: NotificationType;
	entityType: NotificationEntityType;
	entityId: string;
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
