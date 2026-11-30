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
import { UserAvatar } from './UserAvatar';
import { usePublicProfile } from './usePublicProfile';
import { getPublicDisplayName } from './people.utils';

/**
 * Perfil público de otro usuario (o el propio si el id coincide).
 * Misma familia visual que `/profile`, sin edición aquí.
 */
export function PublicProfilePage() {
  const params = useParams<{ userId: string }>();
  const userId = params.userId;
  const [shellSearch, setShellSearch] = useState('');
  const profile = usePublicProfile(userId);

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
                  className={buttonClassName({ variant: 'secondary', size: 'sm' })}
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
          ) : !profile.profile ? (
            <EmptyState
              icon="person_off"
              title="Usuario no encontrado"
              description="El perfil no existe o no está disponible."
            />
          ) : (
            <section className={`max-w-xl space-y-5 ${uiStyles.surfaceCard}`}>
              <div className="flex flex-wrap items-center gap-4">
                <UserAvatar user={profile.profile} size="lg" />
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-lg font-semibold text-on-surface">
                    {getPublicDisplayName(profile.profile)}
                  </p>
                  <p className="truncate text-sm text-on-surface-variant">
                    @{profile.profile.username}
                  </p>
                  {profile.profile.online !== undefined && (
                    <p className="text-xs text-on-surface-variant">
                      {profile.profile.online ? 'En línea' : 'Desconectado'}
                    </p>
                  )}
                </div>
              </div>

              {profile.profile.email && (
                <div>
                  <p className={uiStyles.formLabel}>Correo</p>
                  <p className="text-sm text-on-surface">{profile.profile.email}</p>
                </div>
              )}

              <FriendActionButtons
                status={profile.status}
                isBusy={profile.isBusy}
                onAdd={profile.handleAdd}
                onRemove={profile.handleRemove}
                onAccept={profile.handleAccept}
                onReject={profile.handleReject}
              />
            </section>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
