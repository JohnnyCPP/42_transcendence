'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth';
import { ApiError } from '@/lib/apiClient';
import { getMyProfile, updateMyProfile, type ProfileUser } from '@/lib/profileApi';

export function useProfileForm() {
  const { user, refreshToken } = useAuth();
  const userId = user?.id;
  const [profile, setProfile] = useState<ProfileUser | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [email, setEmail] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [needsReauthentication, setNeedsReauthentication] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    getMyProfile().then(({ user: loadedProfile }) => {
      if (cancelled) return;
      setProfile(loadedProfile);
      setDisplayName(loadedProfile.displayName ?? '');
      setBio(loadedProfile.bio ?? '');
      setEmail(loadedProfile.email ?? '');
    }).catch((err: unknown) => {
      if (!cancelled) {
        setError(err instanceof Error ? err.message : 'No se pudo cargar el perfil.');
      }
    });

    return () => { cancelled = true; };
  }, [userId]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || profile.id !== userId || isSaving) return;

    setError(null);
    setSuccess(null);
    const name = displayName.trim() || null;
    const biography = bio.trim() || null;
    const address = email.trim().toLowerCase() || null;
    if (profile.email && !address) {
      setError('El correo electrónico es obligatorio.');
      return;
    }
    const changes = {
      ...(name !== profile.displayName ? { displayName: name } : {}),
      ...(biography !== profile.bio ? { bio: biography } : {}),
      ...(address !== (profile.email?.toLowerCase() ?? null) ? { email: address } : {}),
    };

    if (Object.keys(changes).length === 0) {
      setSuccess('No hay cambios que guardar.');
      return;
    }

    setIsSaving(true);
    try {
      const { user: updatedProfile } = await updateMyProfile(changes);
      setProfile((current) => current && current.avatarUrl !== profile.avatarUrl
        ? { ...updatedProfile, avatarUrl: current.avatarUrl }
        : updatedProfile);
      setDisplayName(updatedProfile.displayName ?? '');
      setBio(updatedProfile.bio ?? '');
      setEmail(updatedProfile.email ?? '');
      setNeedsReauthentication(false);
      await refreshToken();
      setSuccess('Perfil actualizado.');
    } catch (err) {
      if (err instanceof ApiError && err.error === 'REAUTHENTICATION_REQUIRED') {
        setNeedsReauthentication(true);
        setError('Confirma tu identidad para cambiar el correo.');
      } else {
        setError(err instanceof Error ? err.message : 'No se pudo guardar el perfil.');
      }
    } finally {
      setIsSaving(false);
    }
  }

  function handleReauthenticated() {
    setNeedsReauthentication(false);
    setError(null);
    setSuccess('Identidad confirmada. Pulsa Guardar cambios para actualizar el perfil.');
  }

  async function handleAvatarChange(avatarUrl: string | null) {
    setProfile((current) => current ? { ...current, avatarUrl } : current);
    await refreshToken();
  }

  return {
    user,
    profile: profile?.id === userId ? profile : null,
    displayName,
    setDisplayName,
    bio,
    setBio,
    email,
    setEmail,
    isSaving,
    needsReauthentication,
    error,
    success,
    handleSave,
    handleReauthenticated,
    handleAvatarChange,
  };
}
