'use client';

import { useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import type { AuthUser } from '@/components/auth';
import {
  Button,
  FormErrorBanner,
  Icon,
  TextInput,
  buttonClassName,
  uiStyles,
} from '@/components/ui';
import { useProfileForm } from './useProfileForm';

const ROLE_LABELS: Record<string, string> = {
  user: 'Usuario',
  moderator: 'Moderador',
  admin: 'Administrador',
};

function ProfileHeader({ isEditing }: { isEditing: boolean }) {
  return (
    <section className="space-y-2">
      <p className={uiStyles.pageKicker}>Cuenta</p>
      <h1 className={uiStyles.pageTitle}>Mi perfil</h1>
      <p className={`max-w-2xl ${uiStyles.pageLead}`}>
        {isEditing
          ? 'Actualiza el nombre visible o el correo. El username no se puede cambiar desde aquí.'
          : 'Consulta tus datos de cuenta. Puedes editarlos o gestionar amigos desde Personas.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          href="/people"
          className={buttonClassName({ variant: 'ghost', size: 'sm' })}
        >
          <Icon name="group" size="sm" />
          Personas
        </Link>
        <Link
          href="/settings"
          className={buttonClassName({ variant: 'ghost', size: 'sm' })}
        >
          <Icon name="security" size="sm" />
          Ir a ajustes de seguridad
        </Link>
      </div>
    </section>
  );
}

function ProfileAvatar({ user }: { user: AuthUser }) {
  const displayName = user.name || user.username || 'Usuario';
  const initial = displayName.charAt(0).toUpperCase();
  const roleLabel = user.role
    ? (ROLE_LABELS[user.role] ?? user.role)
    : null;

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div
        className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-outline-variant bg-primary/10 text-xl font-semibold text-primary"
        aria-hidden={!user.avatar}
      >
        {user.avatar ? (
          <img
            src={user.avatar}
            alt={`Avatar de ${displayName}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{initial}</span>
        )}
      </div>
      <div className="min-w-0 space-y-1">
        <p className="truncate text-lg font-semibold text-on-surface">
          {displayName}
        </p>
        <p className="truncate text-sm text-on-surface-variant">
          @{user.username}
        </p>
        {roleLabel && (
          <p className="text-xs text-on-surface-variant">Rol: {roleLabel}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Vista de solo lectura del perfil propio.
 */
function ProfileView({
  user,
  onEdit,
}: {
  user: AuthUser;
  onEdit: () => void;
}) {
  return (
    <section className={`max-w-xl space-y-5 ${uiStyles.surfaceCard}`}>
      <ProfileAvatar user={user} />

      <div className="space-y-3">
        <div>
          <p className={uiStyles.formLabel}>Username</p>
          <p className="text-sm text-on-surface">@{user.username}</p>
        </div>
        <div>
          <p className={uiStyles.formLabel}>Nombre visible</p>
          <p className="text-sm text-on-surface">{user.name?.trim() || '—'}</p>
        </div>
        <div>
          <p className={uiStyles.formLabel}>Correo</p>
          <p className="text-sm text-on-surface">{user.email?.trim() || '—'}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-2">
        <Button type="button" variant="primary" onClick={onEdit} className="gap-2">
          <Icon name="edit" size="sm" />
          Editar perfil
        </Button>
      </div>
    </section>
  );
}

type ProfileFormState = ReturnType<typeof useProfileForm>;

/**
 * Formulario de edición: username solo lectura, displayName / email.
 */
function ProfileForm({
  form,
  onCancel,
}: {
  form: ProfileFormState;
  onCancel: () => void;
}) {
  if (!form.user) {
    return (
      <p className="text-sm text-on-surface-variant">
        Cargando datos de la sesión…
      </p>
    );
  }

  return (
    <form
      onSubmit={form.handleSave}
      className={`max-w-xl space-y-5 ${uiStyles.surfaceCard}`}
    >
      <ProfileAvatar user={form.user} />

      <TextInput
        id="profile-username"
        name="username"
        label="Username"
        value={form.user.username}
        disabled
        onChange={() => undefined}
        placeholder="username"
      />

      <TextInput
        id="profile-display-name"
        name="displayName"
        label="Nombre visible"
        value={form.displayName}
        disabled={form.isSaving}
        onChange={form.setDisplayName}
        placeholder="Tu nombre"
      />

      <TextInput
        id="profile-email"
        name="email"
        type="email"
        label="Correo"
        value={form.email}
        disabled={form.isSaving}
        onChange={form.setEmail}
        placeholder="tu@correo.com"
      />

      <FormErrorBanner error={form.error} />

      {form.success && <p className={uiStyles.infoCallout}>{form.success}</p>}

      <div className="flex flex-wrap gap-2 pt-2">
        <Button
          type="submit"
          variant="primary"
          disabled={form.isSaving}
          className="gap-2"
        >
          {form.isSaving && (
            <Icon name="hourglass_empty" size="md" className="animate-spin" />
          )}
          {form.isSaving ? 'Guardando…' : 'Guardar cambios'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={form.isSaving}
          onClick={onCancel}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/**
 * Página de perfil del usuario autenticado (`/profile`).
 *
 * Modos: vista (default) y edición. Persistencia: `PATCH /me` (BE pendiente).
 */
export function ProfilePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const form = useProfileForm();

  return (
    <ProtectedRoute>
      <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
        <div className={`${uiStyles.pageContent} space-y-8`}>
          <ProfileHeader isEditing={isEditing} />
          {!form.user ? (
            <p className="text-sm text-on-surface-variant">
              Cargando datos de la sesión…
            </p>
          ) : isEditing ? (
            <ProfileForm form={form} onCancel={() => setIsEditing(false)} />
          ) : (
            <ProfileView user={form.user} onEdit={() => setIsEditing(true)} />
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
