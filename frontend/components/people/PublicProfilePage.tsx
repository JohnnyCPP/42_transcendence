'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import {
  EmptyState,
  FormErrorBanner,
  Icon,
  buttonClassName,
  uiStyles,
} from '@/components/ui';
import { FriendActionButtons } from './FriendActionButtons';
import { ProfileFriendsList } from './ProfileFriendsList';
import { UserAvatar } from './UserAvatar';
import { useProfileFriends } from './useProfileFriends';
import { usePublicProfile } from './usePublicProfile';
import { getPublicDisplayName } from './people.utils';
import { useFriendPresence } from './FriendPresenceProvider';
import type { PublicProfile } from './people.types';

/** Etiquetas de UI para el rol del perfil público. */
const ROLE_LABELS: Record<PublicProfile['role'], string> = {
  user: 'Usuario',
  moderator: 'Moderador',
  admin: 'Administrador',
};

/** Formatea `createdAt` ISO a fecha larga en es-ES, o `—` si es inválida. */
function formatJoinedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Perfil público de otro usuario (o el propio si el id coincide).
 * Misma familia visual que `/profile`, sin edición aquí.
 * Datos: `GET /users/:id/profile`, amigos `GET /users/:id/friends`, acciones.
 */
export function PublicProfilePage() {
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const [shellSearch, setShellSearch] = useState('');
  const profile = usePublicProfile(userId);
  const friends = useProfileFriends(userId);
  const { resolveOnline, resolveUser } = useFriendPresence();
  const user = profile.profile ? resolveUser(profile.profile) : null;
  const online = user ? resolveOnline(user.id, user.online) : undefined;

  return (
    <ProtectedRoute>
      <AppShell searchQuery={shellSearch} onSearchChange={setShellSearch}>
        <div className={`${uiStyles.pageContent} space-y-8`}>
          <section className="space-y-2">
            <p className={uiStyles.pageKicker}>Social</p>
            <h1 className={uiStyles.pageTitle}>Perfil</h1>
            <p className={`max-w-2xl ${uiStyles.pageLead}`}>
              Información pública del usuario. Desde aquí puedes gestionar la
              amistad.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/people"
                className={buttonClassName({ variant: 'ghost', size: 'sm' })}
              >
                <Icon name="arrow_back" size="sm" />
                Volver a personas
              </Link>
              {profile.isSelf && (
                <Link
                  href="/profile"
                  className={buttonClassName({
                    variant: 'secondary',
                    size: 'sm',
                  })}
                >
                  Editar mi perfil
                </Link>
              )}
            </div>
          </section>

          <FormErrorBanner error={profile.error} />

          {profile.isLoading ? (
            <EmptyState
              icon="progress_activity"
              pulse
              description="Cargando perfil…"
            />
          ) : !user ? (
            <EmptyState
              icon="person_off"
              title="Usuario no encontrado"
              description="El perfil no existe o no está disponible."
            />
          ) : (
            <div className="grid max-w-4xl gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <section className={`space-y-5 ${uiStyles.surfaceCard}`}>
                <div className="flex flex-wrap items-center gap-4">
                  <UserAvatar user={user} size="lg" />
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-lg font-semibold text-on-surface">
                      {getPublicDisplayName(user)}
                    </p>
                    <p className="truncate text-sm text-on-surface-variant">
                      @{user.username}
                    </p>
                    {online !== undefined && (
                      <p className="text-xs text-on-surface-variant">
                        {online ? 'En línea' : 'Desconectado'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <p className={uiStyles.formLabel}>Username</p>
                    <p className="text-sm text-on-surface">@{user.username}</p>
                  </div>
                  <div>
                    <p className={uiStyles.formLabel}>Nombre visible</p>
                    <p className="text-sm text-on-surface">
                      {user.displayName?.trim() || '—'}
                    </p>
                  </div>
                  <div>
                    <p className={uiStyles.formLabel}>Biografía</p>
                    <p className="whitespace-pre-wrap text-sm text-on-surface">
                      {user.bio?.trim() || '—'}
                    </p>
                  </div>
                  <div>
                    <p className={uiStyles.formLabel}>Miembro desde</p>
                    <p className="text-sm text-on-surface">
                      {formatJoinedAt(user.createdAt)}
                    </p>
                  </div>
                  <div>
                    <p className={uiStyles.formLabel}>Rol</p>
                    <p className="text-sm text-on-surface">
                      {ROLE_LABELS[user.role] ?? user.role}
                    </p>
                  </div>
                </div>

                <FriendActionButtons
                  status={profile.status}
                  isBusy={profile.isBusy}
                  onAdd={profile.handleAdd}
                  onRemove={profile.handleRemove}
                  onAccept={profile.handleAccept}
                  onReject={profile.handleReject}
                />
              </section>

              <ProfileFriendsList
                friends={friends.friends}
                isLoading={friends.isLoading}
                error={friends.error}
              />
            </div>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
