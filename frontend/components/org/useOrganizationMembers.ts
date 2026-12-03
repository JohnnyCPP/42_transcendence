'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/apiClient';
import { useRoles } from '@/lib/useRoles';
import { searchUsers } from '@/components/people/peopleApi';
import type { PublicUser } from '@/components/people/people.types';
import { useOrg } from './useOrg';
import type {
  AssignableOrganizationRole,
  OrganizationRole,
} from './org.types';

export type OrganizationMemberRow = {
  userId: string;
  role: OrganizationRole;
  user: { username: string; displayName: string | null } | null;
};

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Estado y handlers de miembros del workspace activo.
 *
 * - GET/PUT/DELETE `/organizations/:id/members[/:userId]`
 * - POST `/organizations/:id/members` body `{ username, role }`
 * - Sugerencias de alta: `GET /users/search?q=` (debounce)
 */
export function useOrganizationMembers() {
  const { activeOrganization } = useOrg();
  const { canManageOrganization, canManageOrgAdmins } = useRoles();

  const [members, setMembers] = useState<OrganizationMemberRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] =
    useState<OrganizationMemberRow | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const [addUsername, setAddUsername] = useState('');
  const [addRole, setAddRole] =
    useState<AssignableOrganizationRole>('member');
  const [suggestions, setSuggestions] = useState<PublicUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const organizationId = activeOrganization?.id;
  const canAddMember = canManageOrganization;

  const loadMembers = useCallback(async () => {
    if (!organizationId) {
      setMembers([]);
      return;
    }

    try {
      const result = await apiFetch<{ members: OrganizationMemberRow[] }>(
        `/organizations/${organizationId}/members`
      );
      setMembers(result.members);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los miembros'
      );
    }
  }, [organizationId]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  useEffect(() => {
    if (!canManageOrgAdmins && addRole === 'admin') {
      setAddRole('member');
    }
  }, [canManageOrgAdmins, addRole]);

  /** Busca candidatos al escribir; excluye miembros ya en el workspace. */
  useEffect(() => {
    if (!canAddMember) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const q = addUsername.trim();
    if (!q) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const memberIds = new Set(members.map((member) => member.userId));
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsSearching(true);
      void searchUsers(q)
        .then((users) => {
          if (cancelled) return;
          setSuggestions(users.filter((user) => !memberIds.has(user.id)));
        })
        .catch(() => {
          if (cancelled) return;
          setSuggestions([]);
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addUsername, canAddMember, members]);

  const canChangeRole = useCallback(
    (member: OrganizationMemberRow) =>
      canManageOrgAdmins && member.role !== 'owner',
    [canManageOrgAdmins]
  );

  const canRemoveMember = useCallback(
    (member: OrganizationMemberRow) => {
      if (member.role === 'owner') return false;
      if (canManageOrgAdmins) return true;
      return canManageOrganization && member.role === 'member';
    },
    [canManageOrganization, canManageOrgAdmins]
  );

  const handleToggleRole = useCallback(
    async (member: OrganizationMemberRow) => {
      if (!organizationId || !canChangeRole(member) || isBusy) return;

      const nextRole = member.role === 'admin' ? 'member' : 'admin';
      setIsBusy(true);
      setError(null);
      try {
        await apiFetch(
          `/organizations/${organizationId}/members/${member.userId}`,
          {
            method: 'PUT',
            body: JSON.stringify({ role: nextRole }),
          }
        );
        await loadMembers();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'No se pudo cambiar el rol'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [organizationId, canChangeRole, isBusy, loadMembers]
  );

  const handleConfirmRemove = useCallback(async () => {
    if (!organizationId || !memberToRemove || isBusy) return;

    setIsBusy(true);
    setError(null);
    try {
      await apiFetch(
        `/organizations/${organizationId}/members/${memberToRemove.userId}`,
        { method: 'DELETE' }
      );
      setMemberToRemove(null);
      await loadMembers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo retirar al miembro'
      );
    } finally {
      setIsBusy(false);
    }
  }, [organizationId, memberToRemove, isBusy, loadMembers]);

  /** Rellena el input con el username elegido y cierra sugerencias. */
  const selectSuggestion = useCallback((user: PublicUser) => {
    setAddUsername(user.username);
    setSuggestions([]);
  }, []);

  const handleAddMember = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!organizationId || !canAddMember || isBusy) return;

      const username = addUsername.trim();
      if (!username) {
        setError('Introduce un username para añadir al miembro.');
        return;
      }

      const role: AssignableOrganizationRole =
        canManageOrgAdmins && addRole === 'admin' ? 'admin' : 'member';

      setIsBusy(true);
      setError(null);
      try {
        await apiFetch(`/organizations/${organizationId}/members`, {
          method: 'POST',
          body: JSON.stringify({
            username,
            role,
          }),
        });
        setAddUsername('');
        setAddRole('member');
        setSuggestions([]);
        await loadMembers();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'No se pudo añadir al miembro'
        );
      } finally {
        setIsBusy(false);
      }
    },
    [
      organizationId,
      canAddMember,
      isBusy,
      addUsername,
      addRole,
      canManageOrgAdmins,
      loadMembers,
    ]
  );

  const requestRemove = useCallback((member: OrganizationMemberRow) => {
    setMemberToRemove(member);
  }, []);

  const closeRemove = useCallback(() => {
    if (!isBusy) setMemberToRemove(null);
  }, [isBusy]);

  const removeLabel =
    memberToRemove?.user?.displayName ||
    memberToRemove?.user?.username ||
    'este miembro';

  return {
    activeOrganization,
    members,
    error,
    isBusy,
    memberToRemove,
    removeLabel,
    canAddMember,
    canManageOrgAdmins,
    canChangeRole,
    canRemoveMember,
    handleToggleRole,
    handleConfirmRemove,
    requestRemove,
    closeRemove,
    addUsername,
    setAddUsername,
    addRole,
    setAddRole,
    suggestions,
    isSearching,
    selectSuggestion,
    handleAddMember,
  };
}
