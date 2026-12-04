'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import {
  Button,
  EmptyState,
  FormErrorBanner,
  Icon,
  TextInput,
  buttonClassName,
  uiStyles,
} from '@/components/ui';
import { PeopleTabs } from './PeopleTabs';
import { UserListItem } from './UserListItem';
import { UserAvatar } from './UserAvatar';
import { usePeopleDirectory } from './usePeopleDirectory';
import { getPublicDisplayName } from './people.utils';
import type { PeopleTab } from './people.types';

function initialTabFromSearch(tab: string | null): PeopleTab {
  if (tab === 'pending' || tab === 'friends' || tab === 'search') return tab;
  return 'search';
}

/** Cabecera de la página Personas. */
function PeopleHeader() {
  return (
    <section className="space-y-2">
      <p className={uiStyles.pageKicker}>Social</p>
      <h1 className={uiStyles.pageTitle}>Personas</h1>
      <p className={`max-w-2xl ${uiStyles.pageLead}`}>
        Busca usuarios, gestiona tu lista de amigos y responde solicitudes.
      </p>
      <Link
        href="/profile"
        className={buttonClassName({ variant: 'ghost', size: 'sm' })}
      >
        <Icon name="person" size="sm" />
        Ir a mi perfil
      </Link>
    </section>
  );
}

/**
 * Página `/people`: buscar usuarios, lista de amigos y solicitudes
 * (recibidas + enviadas desde el API).
 */
export function PeoplePage() {
  const [shellSearch, setShellSearch] = useState('');
  const searchParams = useSearchParams();
  const directory = usePeopleDirectory(
    initialTabFromSearch(searchParams.get('tab'))
  );

  const listUsers =
    directory.tab === 'friends' ? directory.friends : directory.results;

  return (
    <ProtectedRoute>
      <AppShell searchQuery={shellSearch} onSearchChange={setShellSearch}>
        <div className={`${uiStyles.pageContent} space-y-8`}>
          <PeopleHeader />

          <PeopleTabs
            active={directory.tab}
            pendingCount={directory.pendingCount}
            onChange={directory.setTab}
          />

          <FormErrorBanner error={directory.error} />

          {directory.tab === 'search' && (
            <form
              onSubmit={directory.handleSearchSubmit}
              className={`max-w-xl space-y-3 ${uiStyles.surfaceCard}`}
            >
              <TextInput
                id="people-search"
                name="q"
                label="Buscar por nombre o username"
                value={directory.query}
                onChange={directory.setQuery}
                placeholder="Ej. ana"
              />
              <Button type="submit" variant="primary" size="sm">
                Buscar
              </Button>
            </form>
          )}

          {directory.tab === 'pending' ? (
            directory.isLoading ? (
              <EmptyState
                icon="progress_activity"
                pulse
                description="Cargando solicitudes…"
              />
            ) : (
              <div className="space-y-6">
                <section className={uiStyles.surfaceCard}>
                  <h2 className="mb-3 text-lg font-semibold text-on-surface">
                    Recibidas
                  </h2>
                  {directory.incoming.length === 0 ? (
                    <p className="text-sm text-on-surface-variant">
                      No tienes solicitudes pendientes.
                    </p>
                  ) : (
                    <ul className="divide-y divide-outline-variant">
                      {directory.incoming.map((request) => (
                        <li
                          key={request.id}
                          className="flex flex-wrap items-center gap-3 py-3"
                        >
                          <UserAvatar user={request.fromUser} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-on-surface">
                              {getPublicDisplayName(request.fromUser)}
                            </p>
                            <p className="text-xs text-on-surface-variant">
                              @{request.fromUser.username}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              disabled={directory.isBusy}
                              onClick={() =>
                                directory.handleAcceptRequest(
                                  request.id,
                                  request.fromUser.id
                                )
                              }
                            >
                              Aceptar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={directory.isBusy}
                              onClick={() =>
                                directory.handleRejectRequest(
                                  request.id,
                                  request.fromUser.id
                                )
                              }
                            >
                              Rechazar
                            </Button>
                            <Link
                              href={`/people/${request.fromUser.id}`}
                              className={buttonClassName({
                                variant: 'ghost',
                                size: 'sm',
                              })}
                            >
                              Ver perfil
                            </Link>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className={uiStyles.surfaceCard}>
                  <h2 className="mb-3 text-lg font-semibold text-on-surface">
                    Enviadas
                  </h2>
                  {directory.outgoing.length === 0 ? (
                    <p className="text-sm text-on-surface-variant">
                      No tienes solicitudes enviadas pendientes.
                    </p>
                  ) : (
                    <ul className="divide-y divide-outline-variant">
                      {directory.outgoing.map((request) => (
                        <li
                          key={request.id}
                          className="flex flex-wrap items-center gap-3 py-3"
                        >
                          <UserAvatar user={request.toUser} size="sm" />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-on-surface">
                              {getPublicDisplayName(request.toUser)}
                            </p>
                            <p className="text-xs text-on-surface-variant">
                              @{request.toUser.username} · pendiente
                            </p>
                          </div>
                          <Link
                            href={`/people/${request.toUser.id}`}
                            className={buttonClassName({
                              variant: 'ghost',
                              size: 'sm',
                            })}
                          >
                            Ver perfil
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )
          ) : directory.isLoading ? (
            <EmptyState
              icon="progress_activity"
              pulse
              description={
                directory.tab === 'friends'
                  ? 'Cargando amigos…'
                  : 'Buscando usuarios…'
              }
            />
          ) : listUsers.length === 0 ? (
            <EmptyState
              icon="group_off"
              title={
                directory.tab === 'friends'
                  ? 'Aún no tienes amigos'
                  : 'Sin resultados'
              }
              description={
                directory.tab === 'friends'
                  ? 'Busca personas y envía una solicitud de amistad.'
                  : 'Prueba con otro nombre o username.'
              }
            />
          ) : (
            <section className={uiStyles.surfaceCard}>
              <ul className="divide-y divide-outline-variant">
                {listUsers.map((person) => (
                  <UserListItem
                    key={person.id}
                    user={person}
                    status={directory.statusByUserId[person.id] ?? 'none'}
                    isBusy={
                      directory.isBusy && directory.busyUserId === person.id
                    }
                    onAdd={() => directory.handleAdd(person.id)}
                    onRemove={() => directory.handleRemove(person.id)}
                    onAccept={() => directory.handleAccept(person.id)}
                    onReject={() => directory.handleReject(person.id)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
