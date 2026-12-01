/**
 * Cliente HTTP compartido del frontend.
 *
 * Prefijo por defecto: `/api/v1` (contrato actual del backend).
 * Override: `NEXT_PUBLIC_API_BASE`. El rewrite de `next.config.ts`
 * reenvía `/api/:path*` → Fastify `/api/:path*` (sin quitar el prefijo).
 */
export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? '/api/v1';

/**
 * Construye la URL final anteponiendo `API_BASE` si hace falta.
 *
 * - `/me` → `/api/v1/me`
 * - `/api/v1/me` → `/api/v1/me` (no duplica el prefijo)
 */
export function resolveApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }

  if (path.startsWith(API_BASE)) {
    return path;
  }

  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly error: string,
    public readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}


/**
 * 409: el recurso cambió mientras se editaba (Story 9.3: `CARD_VERSION_CONFLICT`,
 * `LIST_VERSION_CONFLICT`, `CARD_MOVED`). Hay que recargarlo antes de reintentar.
 */
export function isConflictError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 409;
}

/**
 * Id de la conexión WebSocket del tablero abierto (Story 9.2). Se manda en
 * `X-Socket-Id` para que el servidor no devuelva por WebSocket el cambio que
 * esta pestaña acaba de hacer: ya lo pinta con la respuesta REST.
 * Lo pone y lo quita `useBoardSocket`.
 */
let realtimeSocketId: string | null = null;

export function setRealtimeSocketId(socketId: string): void {
  realtimeSocketId = socketId;
}

/** Lo quita solo si sigue siendo ese: el cierre de un socket viejo no borra el de uno nuevo. */
export function clearRealtimeSocketId(socketId: string | null): void {
  if (socketId && realtimeSocketId === socketId) realtimeSocketId = null;
}

/**
 * Wrapper de `fetch` para las llamadas a la API.
 *
 * Reglas:
 * - Incluye cookies de sesión (`credentials: 'include'`)
 * - Fuerza JSON en cabeceras
 * - Unifica el manejo de errores HTTP
 * - Usa `API_BASE` como prefijo de rutas relativas
 * - Añade `X-Socket-Id` si hay un tablero conectado en tiempo real
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(resolveApiUrl(path), {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(realtimeSocketId ? { 'X-Socket-Id': realtimeSocketId } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `La petición falló con estado ${response.status}`;
    let error = 'REQUEST_FAILED';

    try {
      const payload = (await response.json()) as {
        error?: string;
        message?: string;
      };
      if (payload?.message) message = payload.message;
      if (payload?.error) error = payload.error;
    } catch {
      // Cuerpo no JSON: dejamos message/error por defecto.
    }

    throw new ApiError(message, error, response.status);
  }

  // 204 = sin cuerpo; devolvemos undefined tipado.
  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
