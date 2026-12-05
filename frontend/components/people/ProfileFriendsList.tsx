'use client';

import Link from 'next/link';
import { EmptyState, Icon, buttonClassName, uiStyles } from '@/components/ui';
import type { PublicUser } from './people.types';
import { UserAvatar } from './UserAvatar';
import { getPublicDisplayName } from './people.utils';
import { useFriendPresence } from './FriendPresenceProvider';

type ProfileFriendsListProps = {
  friends: PublicUser[];
  isLoading?: boolean;
  error?: string | null;
  /** Título de la sección. */
  title?: string;
};

/**
 * Lista de amigos de un perfil (público o propio).
 *
 * Presencia solo si el API la envía; `online` omitted = sin permiso / oculto.
 */
export function ProfileFriendsList({
  friends,
  isLoading = false,
  error = null,
  title = 'Amigos',
}: ProfileFriendsListProps) {
  const { resolveOnline, resolveUser } = useFriendPresence();

  return (
    <section className={`space-y-4 ${uiStyles.surfaceCard}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-on-surface">{title}</h2>
        {!isLoading && !error && (
          <span className="text-xs text-on-surface-variant">
            {friends.length}
          </span>
        )}
      </div>

      {isLoading ? (
        <EmptyState
          icon="progress_activity"
          pulse
          description="Cargando amigos…"
        />
      ) : error ? (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      ) : friends.length === 0 ? (
        <EmptyState
          icon="group_off"
          title="Sin amigos"
          description="Esta persona aún no tiene amigos visibles."
        />
      ) : (
        <ul className="divide-y divide-outline-variant">
          {friends.map((restFriend) => {
            const friend = resolveUser(restFriend);
            const displayName = getPublicDisplayName(friend);
            const online = resolveOnline(friend.id, friend.online);
            return (
              <li
                key={friend.id}
                className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <UserAvatar user={friend} size="sm" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-on-surface">
                      {displayName}
                    </p>
                    {online !== undefined && (
                      <span className="text-xs text-on-surface-variant">
                        {online ? 'En línea' : 'Desconectado'}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-on-surface-variant">
                    @{friend.username}
                  </p>
                </div>
                <Link
                  href={`/people/${friend.id}`}
                  className={buttonClassName({ variant: 'ghost', size: 'sm' })}
                >
                  <Icon name="person" size="sm" />
                  Ver perfil
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
