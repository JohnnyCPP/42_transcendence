'use client';

import { UserAvatar } from '@/components/ui/UserAvatar';
import type { AssigneeOption } from '../boardCollab.types';

const MAX_AVATARS = 3;

function nameOf(user: AssigneeOption): string {
  return user.displayName?.trim() || user.username;
}

/**
 * Stack de avatares de asignados en el pie de la tarjeta (solo presentación).
 *
 * Muestra hasta tres avatares y un `+N` si hay más.
 */
export default function TaskCardAssignees({
  assignees,
}: {
  assignees?: AssigneeOption[];
}) {
  if (!assignees?.length) return null;

  const visible = assignees.slice(0, MAX_AVATARS);
  const hidden = assignees.length - visible.length;

  return (
    <ul
      className="flex items-center -space-x-1.5"
      aria-label={`Asignados: ${assignees.map(nameOf).join(', ')}`}
    >
      {visible.map((user) => (
        <li
          key={user.userId}
          title={nameOf(user)}
          className="rounded-full ring-2 ring-surface-container"
        >
          <UserAvatar
            username={user.username}
            displayName={user.displayName ?? undefined}
            avatarUrl={user.avatarUrl}
            className="h-5 w-5 text-[9px]"
          />
        </li>
      ))}
      {hidden > 0 && (
        <li
          title={assignees.slice(MAX_AVATARS).map(nameOf).join(', ')}
          className="flex h-5 w-5 items-center justify-center rounded-full bg-surface-container-high text-[9px] font-semibold text-on-surface ring-2 ring-surface-container"
        >
          +{hidden}
        </li>
      )}
    </ul>
  );
}
