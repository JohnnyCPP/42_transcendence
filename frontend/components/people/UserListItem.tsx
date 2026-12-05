'use client';

import Link from 'next/link';
import { buttonClassName, Icon } from '@/components/ui';
import type { FriendshipStatus, PublicUser } from './people.types';
import { FriendActionButtons } from './FriendActionButtons';
import { UserAvatar } from './UserAvatar';
import { getPublicDisplayName } from './people.utils';
import { useFriendPresence } from './FriendPresenceProvider';

type UserListItemProps = {
  user: PublicUser;
  status: FriendshipStatus;
  isBusy?: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onAccept: () => void;
  onReject: () => void;
};

/**
 * Fila de directorio: avatar, nombre, online y acciones de amistad.
 */
export function UserListItem({
  user: restUser,
  status,
  isBusy = false,
  onAdd,
  onRemove,
  onAccept,
  onReject,
}: UserListItemProps) {
  const { resolveOnline, resolveUser } = useFriendPresence();
  const user = resolveUser(restUser);
  const displayName = getPublicDisplayName(user);
  const online = resolveOnline(user.id, user.online);

  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <UserAvatar user={user} size="sm" />

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium text-on-surface">{displayName}</p>
          {online !== undefined && (
            <span className="text-xs text-on-surface-variant">
              {online ? 'En línea' : 'Desconectado'}
            </span>
          )}
        </div>
        <p className="truncate text-xs text-on-surface-variant">
          @{user.username}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/people/${user.id}`}
          className={buttonClassName({ variant: 'ghost', size: 'sm' })}
        >
          <Icon name="person" size="sm" />
          Ver perfil
        </Link>
        <FriendActionButtons
          status={status}
          isBusy={isBusy}
          onAdd={onAdd}
          onRemove={onRemove}
          onAccept={onAccept}
          onReject={onReject}
        />
      </div>
    </li>
  );
}
