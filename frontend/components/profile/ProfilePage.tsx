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
import { useProfileForm } from './useProfileForm';
import { AvatarEditor } from './AvatarEditor';

const ROLE_LABELS: Record<string, string> = {
  user: 'Usuario',
  moderator: 'Moderador',
  admin: 'Administrador',
};

function ProfileHeader() {
  return (
    <section className="space-y-2">
      <p className={uiStyles.pageKicker}>Cuenta</p>
      <h1 className={uiStyles.pageTitle}>Mi perfil</h1>
      <p className={`max-w-2xl ${uiStyles.pageLead}`}>
        Actualiza tu nombre visible, biografía y correo.
      </p>
      <Link
        href="/settings"
        className={buttonClassName({ variant: 'ghost', size: 'sm' })}
      >
        <Icon name="security" size="sm" />
        Ir a ajustes de seguridad
      </Link>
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
      <UserAvatar username={user.username} displayName={displayName} avatarUrl={avatarUrl} className="h-16 w-16 text-xl" />
      <div className="min-w-0 space-y-1">
        <p className="truncate text-lg font-semibold text-on-surface">
          {displayName}
        </p>
        <p className="truncate text-sm text-on-surface-variant">
          @{user.username}
        </p>
        {roleLabel && (
          <p className="text-xs font-medium uppercase tracking-wide text-on-surface-variant">
            Rol: {roleLabel}
          </p>
        )}
      </div>
    </div>
  );
}

interface ProfileFormProps {
  form: ReturnType<typeof useProfileForm>;
}

/**
 * Formulario de perfil del usuario autenticado.
 */
export function ProfileForm({ form }: ProfileFormProps) {
  if (!form.user || !form.profile) {
    return form.error ? <FormErrorBanner error={form.error} /> : (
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
        <label htmlFor="profile-bio" className={uiStyles.formLabel}>Biografía</label>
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
      </div>
    </form>
  );
}

/**
 * Página de perfil del usuario autenticado (`/profile`).
 */
export function ProfilePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const form = useProfileForm();

  return (
    <ProtectedRoute>
      <AppShell searchQuery={searchQuery} onSearchChange={setSearchQuery}>
        <div className={`${uiStyles.pageContent} space-y-8`}>
          <ProfileHeader />
          <ProfileForm form={form} />
          {form.profile && (
            <AvatarEditor avatarUrl={form.profile.avatarUrl} onChange={form.handleAvatarChange} />
          )}
          {form.needsReauthentication && (
            <ReauthSection onSuccess={form.handleReauthenticated} />
          )}
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
