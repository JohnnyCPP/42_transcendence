'use client';

import { UserAvatar } from '@/components/ui/UserAvatar';
import type { PresenceUser, SocketStatus } from '@/lib/useBoardSocket';

/** Avatares visibles; el resto se resume en "+N". */
const MAX_AVATARS = 5;

export interface BoardPresenceState {
  users: PresenceUser[];
  status: SocketStatus;
}

/**
 * Pila de avatares de quién está viendo el tablero ahora mismo (Story 9.1),
 * según la presencia que manda el servidor por WebSocket. Va en la cabecera
 * del tablero. Mientras no hay conexión muestra el estado en su lugar.
 */
export default function BoardPresence({ users, status }: BoardPresenceState) {
  if (status === 'unauthorized') return null;
  if (status !== 'open') {
    return (
      <p className="text-sm text-on-surface-variant" role="status">
        {status === 'connecting' ? 'Conectando en tiempo real…' : 'Sin conexión en tiempo real, reconectando…'}
      </p>
    );
  }

  // Por orden de llegada: el primero que abrió el tablero va a la izquierda.
  const sorted = [...users].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
  const visible = sorted.slice(0, MAX_AVATARS);
  const hidden = sorted.slice(MAX_AVATARS);
  const nameOf = (user: PresenceUser) => user.displayName ?? user.username;

  return (
    <div className="flex items-center gap-2">
      <ul className="flex items-center -space-x-2" aria-label={`Viendo el tablero: ${sorted.map(nameOf).join(', ')}`}>
        {visible.map((user) => (
          <li key={user.id} title={nameOf(user)} className="rounded-full ring-2 ring-surface-container-lowest">
            <UserAvatar
              username={user.username}
              displayName={user.displayName ?? undefined}
              avatarUrl={user.avatarUrl}
              className="h-8 w-8 text-xs"
            />
          </li>
        ))}
        {hidden.length > 0 && (
          <li
            title={hidden.map(nameOf).join(', ')}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container-high text-xs font-semibold text-on-surface ring-2 ring-surface-container-lowest"
          >
            +{hidden.length}
          </li>
        )}
      </ul>
      <span className="text-sm text-on-surface-variant">
        {sorted.length === 1 ? 'Solo tú' : `${sorted.length} viendo`}
      </span>
    </div>
  );
}
