import { securityConfig } from '../../config/security.js';
import { forbidden } from '../../shared/errors/httpErrors.js';

export function assertRecentReauthentication(reauthenticatedAt: Date | null): void {
  if (!reauthenticatedAt || Date.now() - reauthenticatedAt.getTime() > securityConfig.sensitiveActionTtlMs) {
    throw forbidden('Recent reauthentication required', 'REAUTHENTICATION_REQUIRED');
  }
}
