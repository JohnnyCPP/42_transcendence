'use client';

import type { BoardLabelOption } from '../boardCollab.types';

/**
 * Barras de color de labels en la tarjeta (estilo compacto).
 *
 * Cada label es una franja con el color del board; el nombre va en `title`
 * / `sr-only` para no saturar la card.
 */
export default function TaskCardLabels({
  labels,
}: {
  labels?: BoardLabelOption[];
}) {
  if (!labels?.length) return null;

  return (
    <ul className="mb-2 flex flex-wrap gap-1" aria-label="Etiquetas">
      {labels.map((label) => (
        <li
          key={label.id}
          title={label.name}
          className="h-2 min-w-10 max-w-16 flex-1 rounded-full"
          style={{ backgroundColor: label.color }}
        >
          <span className="sr-only">{label.name}</span>
        </li>
      ))}
    </ul>
  );
}
