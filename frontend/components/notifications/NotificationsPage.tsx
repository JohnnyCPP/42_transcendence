'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import {
  Button,
  EmptyState,
  FormErrorBanner,
  uiStyles,
} from '@/components/ui';
import type { AppNotification } from './notifications.types';
import { NotificationListItem } from './NotificationListItem';
import { useNotifications } from './useNotifications';

/**
 * Página `/notifications`: lista completa + marcar todas como leídas.
 */
export function NotificationsPage() {
  const [shellSearch, setShellSearch] = useState('');
  const {
    items,
    unreadCount,
    isLoading,
    isBusy,
    error,
    markRead,
    markAllRead,
  } = useNotifications();

  const handleActivate = (notification: AppNotification) => {
    if (!notification.readAt) void markRead(notification.id);
  };

  return (
    <ProtectedRoute>
      <AppShell searchQuery={shellSearch} onSearchChange={setShellSearch}>
        <div className={`${uiStyles.pageContent} space-y-8`}>
          <section className="space-y-2">
            <p className={uiStyles.pageKicker}>Actividad</p>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <h1 className={uiStyles.pageTitle}>Notificaciones</h1>
                <p className={`max-w-2xl ${uiStyles.pageLead}`}>
                  Asignaciones, comentarios y cambios de membresía relacionados
                  con tu trabajo.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy || unreadCount === 0}
                onClick={() => {
                  void markAllRead();
                }}
              >
                Marcar todas como leídas
              </Button>
            </div>
          </section>

          <FormErrorBanner error={error} />

          {isLoading ? (
            <EmptyState
              icon="progress_activity"
              pulse
              description="Cargando notificaciones…"
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon="notifications_off"
              title="Sin notificaciones"
              description="Cuando haya actividad en tus tableros o workspaces, aparecerá aquí."
            />
          ) : (
            <section className={uiStyles.surfaceCard}>
              <ul className="divide-y divide-outline-variant">
                {items.map((item) => (
                  <li key={item.id}>
                    <NotificationListItem
                      notification={item}
                      onActivate={handleActivate}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
