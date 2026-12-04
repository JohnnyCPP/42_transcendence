'use client';

import { UserAvatar } from '@/components/ui/UserAvatar';
import type { CardEditor } from '@/lib/useBoardSocket';

/** Texto para los editores: "Ana está editando", "Ana y Luis están editando"... */
export function editingLabel(editors: CardEditor[]): string {
  const names = editors.map((editor) => editor.displayName);

  if (names.length === 1) return `${names[0]} está editando`;
  return `${names.slice(0, -1).join(', ')} y ${names.at(-1)} están editando`;
}

/**
 * Indicador de que otras personas tienen la tarjeta abierta en su modal
 * (Story 9.4): sus avatares y quién es. No pinta nada si no hay nadie.
 */
export default function CardEditors({ editors }: { editors?: CardEditor[] }) {
  if (!editors?.length) return null;
  const label = editingLabel(editors);

  return (
    <div className="mt-2 flex items-center gap-2" role="status" title={label}>
      <ul className="flex -space-x-1.5" aria-hidden>
        {editors.map((editor) => (
          <li key={editor.userId} className="rounded-full ring-2 ring-primary">
            <UserAvatar
              username={editor.username}
              displayName={editor.displayName}
              avatarUrl={editor.avatarUrl}
              className="h-5 w-5 text-[9px]"
            />
          </li>
        ))}
      </ul>
      <span className="truncate text-[11px] font-medium text-primary">{label}</span>
    </div>
  );
}
