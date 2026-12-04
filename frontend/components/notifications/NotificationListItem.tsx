'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui';
import type { AppNotification } from './notifications.types';
import {
  formatNotificationTime,
  getNotificationTypeLabel,
} from './notifications.utils';

type NotificationListItemProps = {
  notification: AppNotification;
  onActivate: (notification: AppNotification) => void;
  /** Soft-delete; si falta, no se muestra el botón. */
  onDelete?: (notification: AppNotification) => void;
};

/**
 * Fila de notificación: click marca leída y navega si hay `href`.
 */
export function NotificationListItem({
  notification,
  onActivate,
  onDelete,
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

  const rowClassName = `flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-container ${
    isUnread ? 'bg-primary/5' : ''
  }`;

  const deleteButton = onDelete ? (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDelete(notification);
      }}
      className="mr-2 shrink-0 self-center rounded p-1.5 text-outline transition-colors hover:bg-surface-container-high hover:text-error"
      aria-label="Eliminar notificación"
      title="Eliminar"
    >
      <Icon name="delete" size="sm" />
    </button>
  ) : null;

  if (notification.href) {
    return (
      <div className="flex items-stretch">
        <Link
          href={notification.href}
          className={rowClassName}
          onClick={() => onActivate(notification)}
        >
          {content}
        </Link>
        {deleteButton}
      </div>
    );
  }

  return (
    <div className="flex items-stretch">
      <button
        type="button"
        className={rowClassName}
        onClick={() => onActivate(notification)}
      >
        {content}
      </button>
      {deleteButton}
    </div>
  );
}
