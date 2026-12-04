import { useCallback, useState } from 'react';
import { changePassword } from '@/lib/securityApi';
import { passwordPolicyError } from '@/lib/passwordPolicy';

/**
 * Estado y submit de cambio de contraseña (`POST /change-password`).
 */
export function usePasswordForm() {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      setError(null);
      setSuccess(null);

      const passwordError = passwordPolicyError(newPassword);
      if (passwordError) {
        setError(passwordError);
        return;
      }
      if (newPassword !== confirmPassword) {
        setError('Las contraseñas no coinciden');
        return;
      }

      setIsLoading(true);
      try {
        await changePassword({ newPassword });
        setSuccess('Contraseña actualizada.');
        setNewPassword('');
        setConfirmPassword('');
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'No se pudo cambiar la contraseña'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [newPassword, confirmPassword]
  );

  return {
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    isLoading,
    error,
    success,
    handleSubmit,
  };
}
