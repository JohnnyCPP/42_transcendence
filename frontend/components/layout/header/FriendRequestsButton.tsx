'use client';

import Link from 'next/link';
import { useAuth } from '@/components/auth';
import { useFriendsRealtime } from '@/components/auth/FriendsRealtimeProvider';

/**
 * Muestra el contador compartido, actualizado al recibir eventos y reconectar.
 */
export function FriendRequestsButton() {
  const { user } = useAuth();
  const { pendingCount: count } = useFriendsRealtime();

  if (!user) return null;

  return (
    <Link
      href="/people?tab=pending"
      className="relative flex cursor-pointer items-center justify-center text-on-surface-variant transition-colors hover:text-primary"
      title="Solicitudes de amistad"
      aria-label={
        count > 0
          ? `Solicitudes de amistad, ${count} pendientes`
          : 'Solicitudes de amistad'
      }
    >
      <span className="material-symbols-outlined">person_add</span>
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] font-semibold leading-none text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}
