'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/auth';
import { listIncomingRequests } from '@/components/people/peopleApi';

/**
 * Icono de solicitudes de amistad en el header (REST, sin WS).
 *
 * Cuenta `GET /friends/requests` al montar, al cambiar de ruta y al
 * recuperar el foco. El live `friends:request` queda fuera de este cableado.
 */
export function FriendRequestsButton() {
  const { user } = useAuth();
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (!user?.id) {
      setCount(0);
      return;
    }
    try {
      const incoming = await listIncomingRequests(user.id);
      setCount(incoming.length);
    } catch {
      // Badge stale OK; no spamear errores en el header.
    }
  }, [user?.id]);

  useEffect(() => {
    void refresh();
  }, [refresh, pathname]);

  useEffect(() => {
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);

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
