import type { PublicUser } from './people.types';

/** Nombre visible o fallback a @username. */
export function getPublicDisplayName(user: PublicUser): string {
  const name = user.displayName?.trim();
  return name || user.username;
}

/** Inicial para avatar por defecto. */
export function getPublicInitial(user: PublicUser): string {
  return getPublicDisplayName(user).charAt(0).toUpperCase() || '?';
}
