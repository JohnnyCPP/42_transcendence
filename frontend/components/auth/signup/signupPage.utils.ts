
import { passwordPolicyError } from '@/lib/passwordPolicy';

/**
 * Valida los datos mínimos del formulario de registro.
 *
 * Devuelve:
 * - `string` con mensaje de error cuando alguna regla falla
 * - `null` cuando el formulario es válido
 */
export function validateSignupForm(username: string, password: string, email: string): string | null {
    // Username y contraseña son obligatorios para continuar.
    if (!username || !password.trim() || !email) {
      return 'Debes completar username, correo y contraseña para continuar.';
    }

    // Regla de longitud mínima del username.
    if (username.length < 3) {
      return 'El username debe tener al menos 3 caracteres.';
    }

    const passwordError = passwordPolicyError(password);
    if (passwordError) return passwordError;

    // Validamos el formato del correo obligatorio.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'El email no tiene un formato válido.';
    }

    // Sin errores de validación.
    return null;
}
