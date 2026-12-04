import { apiFetch } from '@/lib/apiClient';

/**
 * Cliente tipado de seguridad de cuenta: reauth, cambio de contraseña y 2FA.
 *
 * Usa `apiFetch` (cookies de sesión, JSON, `ApiError` en fallos HTTP).
 * Paths relativos al `API_BASE` (`/api/v1`). Consumidor principal: `/settings`
 * (`useTwoFactorForm`, reauth, password). Los errores se propagan a esos hooks.
 *
 * Mutaciones sensibles (todo excepto `reauthenticate`) exigen un
 * `POST /reauthenticate` reciente en la misma sesión. Si no, el
 * backend responde con `REAUTHENTICATION_REQUIRED`.
 */

/** Segundo factor admitido en reauth / login. */
export type SecondFactorMethod = 'totp' | 'recovery_code';

/** Body de `POST /reauthenticate`. */
export type ReauthenticateInput = {
  password: string;
  secondFactorCode?: string;
  secondFactorMethod?: SecondFactorMethod;
};

/** Body de `POST /change-password` (8–128 caracteres, mayúscula y número). */
export type ChangePasswordInput = {
  newPassword: string;
};

/** Body de `POST /two-factor/confirm`. */
export type Confirm2faInput = {
  /** Código TOTP de 6 dígitos. */
  code: string;
};

/** Respuesta de `POST /two-factor/begin`. */
export type Setup2faResult = {
  /** URI `otpauth://…` para escanear o copiar el secreto. */
  provisioningUri: string;
};

/** Respuesta al confirmar o regenerar códigos de recuperación. */
export type RecoveryCodesResult = {
  recoveryCodes: string[];
};

/** Respuesta de `GET /two-factor/status`. */
export type TwoFactorStatus = {
  enabled: boolean;
  /** Presente solo si el 2FA está confirmado/activo. */
  confirmedAt?: string;
};

/**
 * Extrae el secreto TOTP de un `otpauth://…` si está presente.
 * Útil para mostrar el secreto manual cuando no hay QR.
 */
export function parseTotpSecretFromUri(
  provisioningUri: string
): string | null {
  try {
    const url = new URL(provisioningUri);
    return url.searchParams.get('secret');
  } catch {
    const match = /[?&]secret=([^&]+)/i.exec(provisioningUri);
    return match?.[1] ? decodeURIComponent(match[1]) : null;
  }
}

/**
 * Confirma la identidad del usuario en la sesión actual.
 *
 * `POST /reauthenticate`
 * Body: `{ password, secondFactorCode?, secondFactorMethod? }`
 * Response: `{ ok: true }`
 *
 * Si el usuario ya tiene 2FA activo, conviene enviar también el segundo factor.
 */
export async function reauthenticate(
  input: ReauthenticateInput
): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>('/reauthenticate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/**
 * Cambia la contraseña del usuario autenticado.
 *
 * `POST /change-password`
 * Body: `{ newPassword }` (8–128 caracteres, mayúscula y número)
 * Response: `{ ok: true }`
 *
 * Requiere reauth reciente. Otras sesiones se revocan en backend.
 */
export async function changePassword(
  input: ChangePasswordInput
): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>('/change-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/**
 * Inicia el alta de TOTP y devuelve el URI de aprovisionamiento.
 *
 * `POST /two-factor/begin` → `{ provisioningUri }`
 *
 * Requiere reauth reciente. El 2FA no queda activo hasta `confirm2fa`.
 */
export async function setup2fa(): Promise<Setup2faResult> {
  return apiFetch<Setup2faResult>('/two-factor/begin', { method: 'POST' });
}

/**
 * Estado actual del 2FA del usuario autenticado.
 *
 * `GET /two-factor/status` → `{ enabled, confirmedAt? }`
 *
 * Usado al montar `/settings` para hidratar el badge tras F5.
 */
export async function getTwoFactorStatus(): Promise<TwoFactorStatus> {
  return apiFetch<TwoFactorStatus>('/two-factor/status');
}

/**
 * Confirma el setup TOTP con un código de 6 dígitos.
 *
 * `POST /two-factor/confirm` → `{ recoveryCodes }`
 *
 * Requiere reauth reciente. Guarda los códigos: se muestran una sola vez.
 */
export async function confirm2fa(
  input: Confirm2faInput
): Promise<RecoveryCodesResult> {
  return apiFetch<RecoveryCodesResult>('/two-factor/confirm', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/**
 * Invalida los códigos de recuperación actuales y genera unos nuevos.
 *
 * `POST /two-factor/regenerate` → `{ recoveryCodes }`
 *
 * Requiere reauth reciente y 2FA ya activado.
 */
export async function regenerateRecoveryCodes(): Promise<RecoveryCodesResult> {
  return apiFetch<RecoveryCodesResult>('/two-factor/regenerate', {
    method: 'POST',
  });
}

/**
 * Desactiva el 2FA del usuario.
 *
 * `DELETE /two-factor` → `{ ok: true }`
 *
 * Requiere reauth reciente. Otras sesiones se revocan en backend.
 */
export async function disable2fa(): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>('/two-factor', { method: 'DELETE' });
}
