'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { BoardCard, DashboardHero } from '@/components/dashboard';
import { EmptyState, Icon, buttonClassName, uiStyles } from '@/components/ui';
import { BoardCardMenu, mapBoardToCard, useBoards } from '@/components/boards';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { RequireActiveOrg, useOrg } from '@/components/org';
import { useAuth } from '@/components/auth';

/**
 * Dashboard de resumen dentro del workspace (org) activo.
 *
 * - Auth: `ProtectedRoute`
 * - Workspace: `RequireActiveOrg`
 * - Boards: `useBoards` (BoardsProvider)
 * - UI card: `mapBoardToCard` adapta cada Board al `BoardCard`
 */
export default function DashboardPage() {
  const { user } = useAuth();
  const { activeOrganization } = useOrg();
  const { boards, isLoading, error } = useBoards();
  const [searchQuery, setSearchQuery] = useState('');

  const boardCards = useMemo(
    () => boards.map(mapBoardToCard),
    [boards]
  );

  const filteredBoards = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    if (!normalizedQuery) {
      return boardCards;
    }

    return boardCards.filter((board) =>
      board.title.toLowerCase().includes(normalizedQuery)
    );
  }, [boardCards, searchQuery]);

  return (
    <ProtectedRoute>
      <RequireActiveOrg>
        <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
          <div className={uiStyles.pageContent}>
            <DashboardHero
              title={`Buenos días, ${user?.name}`}
              subtitle={
                activeOrganization
                  ? `Estado de ${activeOrganization.name}: proyectos y tareas de este espacio.`
                  : 'Este es el estado actual de tus proyectos y tareas para hoy.'
              }
            />

            <section>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-[18px] font-semibold text-on-surface">
                  <Icon name="view_cozy" className="text-outline" />
                  Tableros activos
                </h3>
                <Link
                  href="/boards"
                  className="cursor-pointer text-[13px] font-medium text-primary hover:underline"
                >
                  Ver todos
                </Link>
              </div>

              {isLoading ? (
                <EmptyState
                  icon="progress_activity"
                  pulse
                  description="Cargando tableros…"
                />
              ) : error ? (
                <EmptyState
                  icon="error"
                  title="No se pudieron cargar los tableros"
                  description={error}
                  titleClassName="mt-3 text-base font-semibold text-on-surface"
                />
              ) : filteredBoards.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredBoards.map(({ id, ...board }) => (
                    <div key={id} className="relative">
                      <div className="absolute right-2 top-2 z-10">
                        <BoardCardMenu boardId={id} boardName={board.title} />
                      </div>
                      <BoardCard {...board} />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={searchQuery.trim() ? 'search_off' : 'view_kanban'}
                  title={
                    searchQuery.trim()
                      ? 'No hay tableros para esta búsqueda'
                      : 'Aún no hay tableros en este workspace'
                  }
                  description={
                    searchQuery.trim()
                      ? 'Ajusta el texto de búsqueda o crea un nuevo proyecto.'
                      : 'Crea el primer tablero para empezar a organizar el trabajo.'
                  }
                  titleClassName="mt-3 text-base font-semibold text-on-surface"
                >
                  {(activeOrganization?.role === 'owner' ||
                    activeOrganization?.role === 'admin') && (
                    <Link
                      href="/projects/new"
                      className={`mt-4 ${buttonClassName({ variant: 'primary', size: 'sm' })}`}
                    >
                      Crear proyecto
                    </Link>
                  )}
                </EmptyState>
              )}
            </section>
          </div>
        </AppShell>
      </RequireActiveOrg>
    </ProtectedRoute>
  );
}
