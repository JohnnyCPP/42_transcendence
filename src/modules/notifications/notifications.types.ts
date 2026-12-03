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
	entityType: string;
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
