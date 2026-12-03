'use client';

import Link from 'next/link';
import type { AppNotification } from './notifications.types';
import {
  formatNotificationTime,
  getNotificationTypeLabel,
} from './notifications.utils';

type NotificationListItemProps = {
  notification: AppNotification;
  onActivate: (notification: AppNotification) => void;
};

/**
 * Fila de notificación: click marca leída y navega si hay `href`.
 */
export function NotificationListItem({
  notification,
  onActivate,
}: NotificationListItemProps) {
  const isUnread = !notification.readAt;
  const meta = getNotificationTypeLabel(notification.type);
  const time = formatNotificationTime(notification.createdAt);

  const content = (
    <>
      <span className="mt-1.5 flex h-2 w-2 shrink-0">
        {isUnread && (
          <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
        )}
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="block truncate text-sm font-medium text-on-surface">
          {notification.title}
        </span>
        {notification.body && (
          <span className="block line-clamp-2 text-xs text-on-surface-variant">
            {notification.body}
          </span>
        )}
        <span className="block text-[11px] text-on-surface-variant">
          {meta}
          {time ? ` · ${time}` : ''}
        </span>
      </span>
    </>
  );

  const className = `flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-container ${
    isUnread ? 'bg-primary/5' : ''
  }`;

  if (notification.href) {
    return (
      <Link
        href={notification.href}
        className={className}
        onClick={() => onActivate(notification)}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={className}
      onClick={() => onActivate(notification)}
    >
      {content}
    </button>
  );
}
