'use client';

import type { FormEvent } from 'react';
import { Button, TextInput, uiStyles } from '@/components/ui';
import { UserAvatar } from '@/components/people/UserAvatar';
import { getPublicDisplayName } from '@/components/people/people.utils';
import type { PublicUser } from '@/components/people/people.types';
import type { AssignableOrganizationRole } from './org.types';

type AddOrganizationMemberFormProps = {
  username: string;
  role: AssignableOrganizationRole;
  /** Owner puede asignar admin; admin de org solo member. */
  canAssignAdmin: boolean;
  isBusy: boolean;
  /** Resultados de `GET /users/search` filtrados (sin miembros actuales). */
  suggestions: PublicUser[];
  isSearching: boolean;
  onUsernameChange: (value: string) => void;
  onRoleChange: (role: AssignableOrganizationRole) => void;
  /** Rellena el username al elegir una sugerencia. */
  onSelectSuggestion: (user: PublicUser) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

/**
 * Formulario de alta de miembro con sugerencias al escribir.
 *
 * Contrato esperado:
 * `POST /organizations/:id/members`
 * Body: `{ username, role }`.
 * Sugerencias: `GET /users/search?q=` (debounce en el hook).
 */
export function AddOrganizationMemberForm({
  username,
  role,
  canAssignAdmin,
  isBusy,
  suggestions,
  isSearching,
  onUsernameChange,
  onRoleChange,
  onSelectSuggestion,
  onSubmit,
}: AddOrganizationMemberFormProps) {
  const showSuggestions = username.trim().length > 0;

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4 rounded-xl border border-outline-variant bg-white p-4"
    >
      <div className="space-y-1">
        <h3 className="text-base font-semibold text-on-surface">
          Añadir miembro
        </h3>
        <p className="text-sm text-on-surface-variant">
          Empieza a escribir un username o nombre; elige de la lista o
          confirma el username exacto.
        </p>
      </div>

      <div className="relative space-y-1">
        <TextInput
          id="add-member-username"
          name="username"
          label="Buscar usuario"
          value={username}
          disabled={isBusy}
          onChange={onUsernameChange}
          placeholder="Ej. ana"
        />

        {showSuggestions && (
          <div
            className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-outline-variant bg-white shadow-md"
            role="listbox"
            aria-label="Sugerencias de usuarios"
          >
            {isSearching ? (
              <p className="px-3 py-2 text-sm text-on-surface-variant">
                Buscando…
              </p>
            ) : suggestions.length === 0 ? (
              <p className="px-3 py-2 text-sm text-on-surface-variant">
                Sin coincidencias. Puedes añadir por username exacto.
              </p>
            ) : (
              <ul className="max-h-56 overflow-y-auto divide-y divide-outline-variant">
                {suggestions.map((user) => (
                  <li key={user.id}>
                    <button
                      type="button"
                      role="option"
                      className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-container-low"
                      onMouseDown={(event) => {
                        // Evita blur del input antes del click.
                        event.preventDefault();
                      }}
                      onClick={() => onSelectSuggestion(user)}
                      disabled={isBusy}
                    >
                      <UserAvatar user={user} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-on-surface">
                          {getPublicDisplayName(user)}
                        </span>
                        <span className="block truncate text-xs text-on-surface-variant">
                          @{user.username}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="add-member-role" className={uiStyles.formLabel}>
          Rol
        </label>
        <select
          id="add-member-role"
          className={uiStyles.input}
          value={role}
          disabled={isBusy}
          onChange={(event) =>
            onRoleChange(event.target.value as AssignableOrganizationRole)
          }
        >
          <option value="member">Miembro</option>
          {canAssignAdmin && <option value="admin">Admin</option>}
        </select>
      </div>

      <Button
        type="submit"
        variant="primary"
        disabled={isBusy || !username.trim()}
      >
        {isBusy ? 'Añadiendo…' : 'Añadir al workspace'}
      </Button>
    </form>
  );
}
