'use client';

import Link from 'next/link';
import { buttonClassName } from '@/components/ui';
import type { AppNotification } from './notifications.types';
import { NotificationListItem } from './NotificationListItem';

type NotificationsPanelProps = {
  items: AppNotification[];
  unreadCount: number;
  isLoading: boolean;
  isBusy: boolean;
  error: string | null;
  onMarkAllRead: () => void;
  onActivate: (notification: AppNotification) => void;
  onClose: () => void;
};

/**
 * Bocadillo del header: recientes + marcar todas + link a la página completa.
 */
export function NotificationsPanel({
  items,
  unreadCount,
  isLoading,
  isBusy,
  error,
  onMarkAllRead,
  onActivate,
  onClose,
}: NotificationsPanelProps) {
  const preview = items.slice(0, 8);

  return (
    <div
      role="dialog"
      aria-label="Notificaciones"
      className="absolute right-0 top-full z-50 mt-2 flex w-[min(100vw-2rem,22rem)] flex-col overflow-hidden rounded-xl border border-outline-variant bg-white shadow-lg"
    >
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-on-surface">
            Notificaciones
          </p>
          <p className="text-xs text-on-surface-variant">
            {unreadCount > 0
              ? `${unreadCount} sin leer`
              : 'Todo al día'}
          </p>
        </div>
        <button
          type="button"
          disabled={isBusy || unreadCount === 0}
          onClick={onMarkAllRead}
          className="text-xs font-medium text-primary transition-colors hover:text-primary-container disabled:cursor-not-allowed disabled:opacity-40"
        >
          Marcar todas
        </button>
      </div>

      <div className="max-h-80 overflow-y-auto">
        {isLoading ? (
          <p className="px-4 py-6 text-center text-sm text-on-surface-variant">
            Cargando…
          </p>
        ) : error ? (
          <p className="px-4 py-6 text-center text-sm text-error">{error}</p>
        ) : preview.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-on-surface-variant">
            No tienes notificaciones.
          </p>
        ) : (
          <ul className="divide-y divide-outline-variant">
            {preview.map((item) => (
              <li key={item.id}>
                <NotificationListItem
                  notification={item}
                  onActivate={onActivate}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-outline-variant p-2">
        <Link
          href="/notifications"
          onClick={onClose}
          className={buttonClassName({
            variant: 'ghost',
            size: 'sm',
            fullWidth: true,
          })}
        >
          Todas las notificaciones
        </Link>
      </div>
    </div>
  );
}
