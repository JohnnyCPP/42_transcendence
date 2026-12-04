'use client';

import { Icon } from '@/components/ui';
import { UserAvatar } from '@/components/ui/UserAvatar';
import type { AssigneeOption } from '../boardCollab.types';
import TaskField from './TaskField';

function nameOf(user: AssigneeOption): string {
  return user.displayName?.trim() || user.username;
}

interface TaskAssigneesFieldProps {
  canWrite?: boolean;
  selectedIds: string[];
  options: AssigneeOption[];
  onChange: (assigneeIds: string[]) => void;
}

/**
 * Asignados del modal (CARD-4): lista compacta de personas + select para añadir.
 *
 * Controlado: el padre guarda `selectedIds` y persiste al guardar la tarea.
 */
export default function TaskAssigneesField({
  canWrite = true,
  selectedIds,
  options,
  onChange,
}: TaskAssigneesFieldProps) {
  const selected = new Set(selectedIds);
  const selectedUsers = options.filter((option) => selected.has(option.userId));
  const available = options.filter((option) => !selected.has(option.userId));

  const remove = (userId: string) => {
    onChange(selectedIds.filter((id) => id !== userId));
  };

  const add = (userId: string) => {
    if (selected.has(userId)) return;
    onChange([...selectedIds, userId]);
  };

  return (
    <TaskField label="Asignados">
      <div className="space-y-2">
        {selectedUsers.length > 0 ? (
          <ul className="divide-y divide-outline-variant/60 rounded-md border border-outline-variant bg-white">
            {selectedUsers.map((user) => (
              <li
                key={user.userId}
                className="flex items-center gap-2.5 px-2.5 py-2"
              >
                <UserAvatar
                  username={user.username}
                  displayName={user.displayName ?? undefined}
                  avatarUrl={user.avatarUrl}
                  className="h-7 w-7 text-[10px]"
                />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-on-surface">
                  {nameOf(user)}
                </span>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => remove(user.userId)}
                    className="rounded p-1 text-outline hover:bg-surface-container-high hover:text-error"
                    aria-label={`Quitar a ${nameOf(user)}`}
                  >
                    <Icon name="close" size="sm" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-md border border-dashed border-outline-variant px-3 py-2.5 text-[12px] text-on-surface-variant">
            Sin asignar
          </p>
        )}

        {canWrite && available.length > 0 && (
          <select
            value=""
            onChange={(event) => {
              const userId = event.target.value;
              if (userId) add(userId);
            }}
            className="w-full rounded-md border border-outline-variant bg-white px-3 py-1.5 text-[13px] font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label="Añadir asignado"
          >
            <option value="">Añadir persona…</option>
            {available.map((user) => (
              <option key={user.userId} value={user.userId}>
                {nameOf(user)}
              </option>
            ))}
          </select>
        )}
      </div>
    </TaskField>
  );
}
