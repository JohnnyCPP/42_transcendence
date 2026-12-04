'use client';

import React, { useState } from 'react';
import { Icon, uiStyles } from '@/components/ui';

interface ColumnHeaderProps {
  canWrite?: boolean;
  title: string;
  taskCount: number;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  /** Desactiva chevrons mientras hay un reorder en vuelo. */
  movesDisabled?: boolean;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  onRename: () => void;
  onDelete: () => void;
}

/**
 * Encabezado de la columna Kanban
 * Muestra el título, la cantidad de tareas y acciones rápidas (incl. reorder).
 */
export default function ColumnHeader({
  canWrite = true,
  title,
  taskCount,
  canMoveLeft = false,
  canMoveRight = false,
  movesDisabled = false,
  onMoveLeft,
  onMoveRight,
  onRename,
  onDelete,
}: ColumnHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <div className="kanban-column-header relative">
      <div className="flex items-center gap-2">
        <span className="text-[16px] font-semibold text-on-surface">{title}</span>
        <span className="text-on-surface-variant text-xs font-semibold bg-surface-container-lowest px-2 py-0.5 rounded-full">
          {taskCount}
        </span>
      </div>

      {canWrite && (
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={movesDisabled || !canMoveLeft}
            onClick={onMoveLeft}
            className="rounded-md p-1 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Mover columna a la izquierda"
            title={
              movesDisabled
                ? 'Guardando orden…'
                : 'Mover a la izquierda'
            }
          >
            <Icon name="chevron_left" size="md" />
          </button>
          <button
            type="button"
            disabled={movesDisabled || !canMoveRight}
            onClick={onMoveRight}
            className="rounded-md p-1 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Mover columna a la derecha"
            title={
              movesDisabled ? 'Guardando orden…' : 'Mover a la derecha'
            }
          >
            <Icon name="chevron_right" size="md" />
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={movesDisabled}
              onClick={() => setIsMenuOpen((prev) => !prev)}
              className="rounded-md p-1 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-30"
              aria-label="Acciones de la columna"
              title={movesDisabled ? 'Guardando orden…' : undefined}
            >
              <Icon name="more_horiz" size="md" />
            </button>

            {isMenuOpen && !movesDisabled && (
              <div className="absolute right-0 top-10 z-20 min-w-40 rounded-xl border border-outline-variant bg-white p-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onRename();
                  }}
                  className={uiStyles.dropdownItem}
                >
                  <Icon name="edit" size="md" />
                  Editar nombre
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onDelete();
                  }}
                  className={uiStyles.dropdownItemDanger}
                >
                  <Icon name="delete" size="md" />
                  Eliminar columna
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
