export function passwordPolicyError(password: string): string | null {
  if (password.length < 8 || password.length > 128 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'La contraseña debe tener entre 8 y 128 caracteres, una mayúscula y un número.';
  }
  return null;
}
