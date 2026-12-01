'use client';

import type { PublicUser } from './people.types';
import { getPublicDisplayName, getPublicInitial } from './people.utils';

type UserAvatarProps = {
  user: PublicUser;
  size?: 'sm' | 'md' | 'lg';
};

const SIZE_CLASS = {
  sm: 'h-9 w-9 text-sm',
  md: 'h-12 w-12 text-base',
  lg: 'h-16 w-16 text-xl',
} as const;

/**
 * Avatar circular con imagen o inicial (default del subject).
 */
export function UserAvatar({ user, size = 'md' }: UserAvatarProps) {
  const label = getPublicDisplayName(user);

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-outline-variant bg-primary/10 font-semibold text-primary ${SIZE_CLASS[size]}`}
      aria-hidden={!user.avatarUrl}
    >
      {user.avatarUrl ? (
        <img
          src={user.avatarUrl}
          alt={`Avatar de ${label}`}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{getPublicInitial(user)}</span>
      )}
    </div>
  );
}
