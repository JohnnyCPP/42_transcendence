'use client';

import { useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import type { AuthUser } from '@/components/auth';
import { ReauthSection } from '@/components/settings/ReauthSection';
import { UserAvatar } from '@/components/ui/UserAvatar';
import {
  Button,
  FormErrorBanner,
  Icon,
  TextInput,
  buttonClassName,
  uiStyles,
} from '@/components/ui';
import { ProfileFriendsList } from '@/components/people/ProfileFriendsList';
import { useProfileFriends } from '@/components/people/useProfileFriends';
import { useProfileForm } from './useProfileForm';
import { AvatarEditor } from './AvatarEditor';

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
          ? 'Actualiza tu nombre visible, biografía y correo. El username no se puede cambiar desde aquí.'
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

function ProfileAvatar({ user, avatarUrl }: { user: AuthUser; avatarUrl: string | null }) {
  const displayName = user.name || user.username || 'Usuario';
  const roleLabel = user.role
    ? (ROLE_LABELS[user.role] ?? user.role)
    : null;

  return (
    <div className="flex flex-wrap items-center gap-4">
      <UserAvatar
        username={user.username}
        displayName={displayName}
        avatarUrl={avatarUrl}
        className="h-16 w-16 text-xl"
      />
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
  avatarUrl,
  bio,
  onEdit,
}: {
  user: AuthUser;
  avatarUrl: string | null;
  bio: string;
  onEdit: () => void;
}) {
  return (
    <section className={`space-y-5 ${uiStyles.surfaceCard}`}>
      <ProfileAvatar user={user} avatarUrl={avatarUrl} />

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
        <div>
          <p className={uiStyles.formLabel}>Biografía</p>
          <p className="whitespace-pre-wrap text-sm text-on-surface">
            {bio.trim() || '—'}
          </p>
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
 * Formulario de edición: username solo lectura, displayName / bio / email.
 */
function ProfileForm({
  form,
  onCancel,
}: {
  form: ProfileFormState;
  onCancel: () => void;
}) {
  if (!form.user || !form.profile) {
    return form.error ? (
      <FormErrorBanner error={form.error} />
    ) : (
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
      <ProfileAvatar user={form.user} avatarUrl={form.profile.avatarUrl} />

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

      <div className="space-y-1">
        <label htmlFor="profile-bio" className={uiStyles.formLabel}>
          Biografía
        </label>
        <textarea
          id="profile-bio"
          name="bio"
          rows={4}
          maxLength={500}
          value={form.bio}
          disabled={form.isSaving}
          onChange={(event) => form.setBio(event.target.value)}
          className={uiStyles.input}
        />
      </div>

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
 * Modos: vista (default) y edición. Persistencia: `PATCH /me`.
 */
export function ProfilePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const form = useProfileForm();
  const friends = useProfileFriends(form.user?.id);

  return (
    <ProtectedRoute>
      <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
        <div className={`${uiStyles.pageContent} space-y-8`}>
          <ProfileHeader isEditing={isEditing} />
          {!form.user || !form.profile ? (
            form.error ? (
              <FormErrorBanner error={form.error} />
            ) : (
              <p className="text-sm text-on-surface-variant">
                Cargando datos de la sesión…
              </p>
            )
          ) : isEditing ? (
            <>
              <ProfileForm form={form} onCancel={() => setIsEditing(false)} />
              <AvatarEditor
                avatarUrl={form.profile.avatarUrl}
                onChange={form.handleAvatarChange}
              />
              {form.needsReauthentication && (
                <ReauthSection onSuccess={form.handleReauthenticated} />
              )}
            </>
          ) : (
            <div className="grid max-w-4xl gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <ProfileView
                user={form.user}
                avatarUrl={form.profile.avatarUrl}
                bio={form.bio}
                onEdit={() => setIsEditing(true)}
              />
              <ProfileFriendsList
                friends={friends.friends}
                isLoading={friends.isLoading}
                error={friends.error}
                title="Mis amigos"
              />
            </div>
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
