'use client';

import {
  createContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { AuthState, AuthUser, LoginResponses } from './auth.types';
import { apiFetch, ApiError } from '@/lib/apiClient';

/** Rutas donde no hace falta (ni conviene) probear `GET /me`. */
const PUBLIC_AUTH_PATHS = new Set([
  '/login',
  '/signup',
  '/privacy',
  '/terms',
]);

function isPublicAuthPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return PUBLIC_AUTH_PATHS.has(pathname);
}

/**
 * Forma del usuario tal y como llega desde el backend.
 *
 * Se mantiene separada de `AuthUser` para desacoplar la UI
 * de posibles cambios de naming en la API.
 */
type BackendUser = {
  id: string;
  username: string;
  email: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  role?: string;
};

/**
 * Respuestas posibles de login/register:
 * - autenticado: sesión creada correctamente
 * - requires_2fa: hace falta un segundo factor para completar el acceso
 */
type LoginApiResponse =
  | { status: 'authenticated'; user: BackendUser; sessionExpiresAt?: string }
  | { status: 'requires_2fa'; challengeToken: string; expiresAt: string };

/**
 * Adaptador backend → frontend.
 *
 * Convierte la forma de la API (`BackendUser`) al modelo
 * que consumen los componentes (`AuthUser`).
 */
function mapBackendUser(user: BackendUser): AuthUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email ?? undefined,
    name: user.displayName ?? user.username,
    avatar: user.avatarUrl ?? undefined,
    role: user.role,
  };
}

/**
 * Datos y acciones de autenticación que el provider reparte a la app.
 *
 * Combina el estado de sesión (`AuthState`) con los métodos
 * que la UI usa para login, registro y cierre de sesión.
 */
type AuthContextValue = AuthState & {
  login: (email: string, password: string) => Promise<LoginResponses>;
  logout: () => Promise<void>;
  signup: (username: string, password: string, email: string) => Promise<void>;
  refreshToken: () => Promise<void>;
  complete2fa: (challengeToken: string, code: string, method: 'totp' | 'recovery_code') => Promise<LoginResponses>;
  clearError: () => void;
};

/**
 * Context de autenticación.
 *
 * Empieza en `null` para detectar usos fuera de `AuthProvider`.
 * Los consumidores deben pasar por el hook `useAuth`.
 */
export const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Provider de autenticación.
 *
 * Guarda el estado de sesión una sola vez y lo comparte con
 * todos los hijos mediante `AuthContext`.
 *
 * La sesión real vive en cookies HttpOnly del backend;
 * aquí solo mantenemos el estado de UI sincronizado.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  /**
   * Estado central de autenticación.
   *
   * Arranca en loading; en rutas públicas se resuelve sin llamar a `/me`
   * (evita el 401 ruidoso en consola al entrar la primera vez).
   */
  const [authState, setAuthState] = useState<AuthState>({
    user: null,
    isLoading: true,
    error: null,
    isAuthenticated: false,
  });
  const authStateRef = useRef(authState);
  useEffect(() => {
    authStateRef.current = authState;
  }, [authState]);

  /**
   * Rehidratación de sesión.
   *
   * - Rutas públicas (`/login`, `/signup`, …): anónimo sin `GET /me`.
   * - Resto: `GET /me` con cookie; 401 = sin sesión (esperado).
   */
  useEffect(() => {
    if (isPublicAuthPath(pathname)) {
      setAuthState((prev) =>
        prev.isAuthenticated
          ? { ...prev, isLoading: false }
          : {
              user: null,
              isLoading: false,
              error: null,
              isAuthenticated: false,
            }
      );
      return;
    }

    let cancelled = false;

    const checkAuth = async () => {
      // Ya tenemos usuario (p. ej. tras login): no repetir el probe.
      if (authStateRef.current.isAuthenticated && authStateRef.current.user) {
        setAuthState((prev) => ({ ...prev, isLoading: false }));
        return;
      }

      setAuthState((prev) => ({ ...prev, isLoading: true }));

      try {
        const data = await apiFetch<{ user: BackendUser }>('/me');
        if (cancelled) return;
        if (data?.user) {
          setAuthState({
            user: mapBackendUser(data.user),
            isLoading: false,
            error: null,
            isAuthenticated: true,
          });
          return;
        }
      } catch {
        // Sin cookie / sesión caducada: anónimo. El 401 lo registra el
        // navegador en Network; no añadimos otro log aquí.
      }

      if (!cancelled) {
        setAuthState({
          user: null,
          isLoading: false,
          error: null,
          isAuthenticated: false,
        });
      }
    };

    void checkAuth();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  /**
   * Acceso por correo y contraseña.
   *
   * En éxito, el backend crea la cookie HttpOnly y devolvemos
   * el usuario mapeado al estado de la UI.
   */
  const login = useCallback(
    async (email: string, password: string): Promise<LoginResponses> => {
      setAuthState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      const data = await apiFetch<LoginApiResponse>('/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      if (data.status === 'requires_2fa') {
		setAuthState((prev) => ({ ...prev, isLoading: false, error: null, isAuthenticated: false }));
		return {
			status: 'requires_2fa',
			challengeToken: data.challengeToken,
			expiresAt: data.expiresAt,
		};
      }

	  const user = mapBackendUser(data.user);
	  setAuthState({ user, isLoading: false, error: null, isAuthenticated: true });
	  return { status: 'authenticated', user, sessionExpiresAt: data.sessionExpiresAt };

    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'No se pudo iniciar sesión';
      setAuthState((prev) => ({
        ...prev,
        isLoading: false,
        error: errorMessage,
      }));
      throw err;
    }
  }, []);


  const complete2fa = useCallback(async (challengeToken: string, code: string, method: 'totp' | 'recovery_code'): Promise<LoginResponses> => {
	setAuthState((prev) => ({ ...prev, isLoading: true, error: null }));
	try {
		const data = await apiFetch<LoginApiResponse>('/two-factor/login',
			{
				method: 'POST',
				body: JSON.stringify({
					challengeToken,
					code: code.trim(),
					method,
				}),
			}
		);
		if (data.status === 'authenticated') {
			const user = mapBackendUser(data.user);
			setAuthState({ user, isLoading: false, error: null, isAuthenticated: true });
			return { status: 'authenticated', user, sessionExpiresAt: data.sessionExpiresAt };
		} else {
			throw new Error('Error al completar el 2FA');
		}
		
	} catch (err) {
		const errorMessage = err instanceof ApiError && err.error === 'CHALLENGE_EXPIRED'
			? 'La verificación ha caducado. Vuelve e introduce tu contraseña de nuevo.'
			: err instanceof ApiError && err.status === 401
				? 'Código incorrecto o verificación no válida. Si has agotado los intentos, vuelve a iniciar sesión.'
				: err instanceof Error ? err.message : 'No se pudo completar el 2FA';
		setAuthState((prev) => ({ ...prev, isLoading: false, error: errorMessage }));
		throw err;
	}
	}, []);


  /**
   * Cierre de sesión.
   *
   * Invalida la sesión en el backend y limpia el estado local de auth.
   */
  const logout = useCallback(async () => {
    setAuthState((prev) => ({ ...prev, isLoading: true }));

    try {
      await apiFetch<{ ok: boolean }>('/logout', {
        method: 'POST',
      });

      setAuthState({
        user: null,
        isLoading: false,
        error: null,
        isAuthenticated: false,
      });
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'No se pudo cerrar sesión';
      setAuthState((prev) => ({
        ...prev,
        isLoading: false,
        error: errorMessage,
      }));
      throw err;
    }
  }, []);

  /**
   * Registro de usuario.
   *
   * Crea la cuenta y, si el backend lo permite, deja la sesión autenticada.
   */
  const signup = useCallback(
    async (username: string, password: string, email: string) => {
      setAuthState((prev) => ({ ...prev, isLoading: true, error: null }));

      try {
        const data = await apiFetch<LoginApiResponse>('/register', {
          method: 'POST',
          body: JSON.stringify({
            username,
            email,
            password,
          }),
        });

        if (data.status === 'requires_2fa') {
          throw new Error(
            'Esta cuenta requiere 2FA para completar el acceso.'
          );
        }

        setAuthState({
          user: mapBackendUser(data.user),
          isLoading: false,
          error: null,
          isAuthenticated: true,
        });
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'No se pudo registrar la cuenta';
        setAuthState((prev) => ({
          ...prev,
          isLoading: false,
          error: errorMessage,
        }));
        throw err;
      }
    },
    []
  );

  /**
   * Refresco del estado de sesión.
   *
   * Revalida con `/me`; si falla, fuerza logout para evitar
   * estados inconsistentes en la UI.
   */
  const refreshToken = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: BackendUser }>('/me');
      setAuthState({
        user: mapBackendUser(data.user),
        isLoading: false,
        error: null,
        isAuthenticated: true,
      });
    } catch (err) {
      await logout();
      throw err;
    }
  }, [logout]);

  /** Limpia el mensaje de error actual sin tocar el resto del estado. */
  const clearError = useCallback(() => {
    setAuthState((prev) => ({ ...prev, error: null }));
  }, []);

  // Paquete que reciben los consumidores a través del context.
  const value: AuthContextValue = {
    ...authState,
    login,
    logout,
    signup,
    refreshToken,
    complete2fa,
    clearError,
  };

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}
