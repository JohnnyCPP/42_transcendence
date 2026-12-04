'use client';

import React, { useState, useCallback } from 'react';
import { LoginCredentials } from '../auth.types';
import { Button, FormErrorBanner, Icon, uiStyles, cx } from '@/components/ui';

interface EmailLoginFormProps {
  onSubmit: (credentials: LoginCredentials) => Promise<void>;
  isLoading?: boolean;
  error?: string | null;
}

function ValidateLoginForm(email: string, password: string): string | null {
  if (!email.trim()) {
    return 'El correo es obligatorio';
  }

  if (!password) {
    return 'La contraseña es obligatoria';
  }
  return null;
}

/**
 * Formulario controlado de acceso por correo y contraseña.
 *
 * La pantalla padre decide qué pasa cuando el usuario envía el formulario;
 * este componente solo gestiona inputs, validación básica y feedback visual.
 */
export default function EmailLoginForm({
  onSubmit,
  isLoading = false,
  error,
}: EmailLoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setLocalError(null);

      const validationError = ValidateLoginForm(email, password);
      if (validationError) {
        setLocalError(validationError);
        return;
      }

      try {
        await onSubmit({ email: email.trim(), password });
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'No se pudo iniciar sesión');
      }
    },
    [email, password, onSubmit]
  );

  const displayError = error || localError;
  const inputClassName = cx(
    uiStyles.input,
    'placeholder-on-surface-variant transition-all disabled:cursor-not-allowed disabled:opacity-50'
  );

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4">
      <div className="space-y-2">
        <label htmlFor="email" className={uiStyles.formLabel}>
          Correo electrónico
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="tu@empresa.com"
          autoComplete="username"
          disabled={isLoading}
          className={inputClassName}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="password" className={uiStyles.formLabel}>
          Contraseña
        </label>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            disabled={isLoading}
            className={cx(inputClassName, 'pr-12')}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-pressed={showPassword}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant transition-colors hover:text-on-surface disabled:opacity-50"
            disabled={isLoading}
          >
            <Icon name={showPassword ? 'visibility_off' : 'visibility'} size="lg" />
          </button>
        </div>
      </div>

      <FormErrorBanner error={displayError} />

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        disabled={isLoading}
        className="gap-2 disabled:opacity-50"
      >
        {isLoading && (
          <Icon name="hourglass_empty" size="lg" className="animate-spin" />
        )}
        <span>{isLoading ? 'Iniciando sesión...' : 'Entrar'}</span>
      </Button>
    </form>
  );
}
