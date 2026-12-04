'use client';

import { useEffect, useRef, useState } from 'react';
import { NotificationsPanel } from '@/components/notifications/NotificationsPanel';
import { useNotifications } from '@/components/notifications/useNotifications';
import type { AppNotification } from '@/components/notifications/notifications.types';

/**
 * Campana del header: badge de unread + bocadillo con recientes.
 *
 * Al abrir refresca lista/contador (1ª página). Soft-delete en `/notifications`.
 */
export function NotificationButton() {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const {
    items,
    unreadCount,
    isLoading,
    isBusy,
    error,
    refresh,
    refreshUnreadCount,
    markRead,
    markAllRead,
  } = useNotifications({ autoLoad: false, pageSize: 8 });

  useEffect(() => {
    void refreshUnreadCount();
  }, [refreshUnreadCount]);

  useEffect(() => {
    if (isOpen) void refresh();
  }, [isOpen, refresh]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  const handleActivate = (notification: AppNotification) => {
    if (!notification.readAt) void markRead(notification.id);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        className="relative flex cursor-pointer items-center justify-center text-on-surface-variant transition-colors hover:text-primary"
        title="Notificaciones"
        aria-label="Notificaciones"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <span className="material-symbols-outlined">notifications</span>
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] font-semibold leading-none text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <NotificationsPanel
          items={items}
          unreadCount={unreadCount}
          isLoading={isLoading}
          isBusy={isBusy}
          error={error}
          onMarkAllRead={() => {
            void markAllRead();
          }}
          onActivate={handleActivate}
          onClose={() => setIsOpen(false)}
        />
      )}
    </div>
  );
}
