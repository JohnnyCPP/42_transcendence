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
 * Página `/notifications`: lista paginada + marcar leídas + soft-delete.
 */
export function NotificationsPage() {
  const [shellSearch, setShellSearch] = useState('');
  const {
    items,
    hasMore,
    unreadCount,
    isLoading,
    isLoadingMore,
    isBusy,
    error,
    markRead,
    markAllRead,
    loadMore,
    remove,
  } = useNotifications();

  const handleActivate = (notification: AppNotification) => {
    if (!notification.readAt) void markRead(notification.id);
  };

  const handleDelete = (notification: AppNotification) => {
    const confirmed = window.confirm(
      '¿Eliminar esta notificación? Dejará de aparecer en tu lista.'
    );
    if (!confirmed) return;
    void remove(notification.id);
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
            <section className="space-y-4">
              <div className={uiStyles.surfaceCard}>
                <ul className="divide-y divide-outline-variant">
                  {items.map((item) => (
                    <li key={item.id}>
                      <NotificationListItem
                        notification={item}
                        onActivate={handleActivate}
                        onDelete={handleDelete}
                      />
                    </li>
                  ))}
                </ul>
              </div>

              {hasMore && (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isLoadingMore}
                    onClick={() => {
                      void loadMore();
                    }}
                  >
                    {isLoadingMore ? 'Cargando…' : 'Cargar más'}
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
