import Link from 'next/link';
import { SignupPageFormProps } from './';
import TextInput from '@/components/ui/TextInput';
import { Button, FormErrorBanner, buttonClassName, uiStyles } from '@/components/ui';

/**
 * Formulario presentacional de registro.
 *
 * No contiene lógica de negocio: recibe todo por props desde el contenedor.
 */
export function SignupPageForm({
  username,
  setUsername,
  email,
  setEmail,
  password,
  setPassword,
  formMessage,
  error,
  isLoading,
  handleSubmit,
}: SignupPageFormProps) {
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <TextInput
        id="username"
        name="username"
        type="text"
        value={username}
        placeholder="Username"
        onChange={setUsername}
      />

      <TextInput
        id="email"
        name="email"
        type="email"
        value={email}
        placeholder="tu@empresa.com"
        onChange={setEmail}
      />

      <TextInput
        id="password"
        name="password"
        type="password"
        value={password}
        placeholder="Contraseña: 8–128 caracteres, una mayúscula y un número"
        onChange={setPassword}
      />

      {formMessage && <div className={uiStyles.infoCallout}>{formMessage}</div>}

      <FormErrorBanner error={error} />

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="submit" variant="primary" size="lg" disabled={isLoading}>
          {isLoading ? 'Creando cuenta...' : 'Continuar'}
        </Button>
        <Link
          href="/login"
          className={buttonClassName({ variant: 'secondary', size: 'lg' })}
        >
          Volver al login
        </Link>
      </div>
    </form>
  );
}
