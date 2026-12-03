import type {
  ApiNotification,
  AppNotification,
  NotificationResource,
} from './notifications.types';

/** Etiqueta corta por `type` (fallback genérico). */
export function getNotificationTypeLabel(type: string): string {
  const key = type.trim().toLowerCase();
  if (key.includes('assign')) return 'Asignación';
  if (key.includes('comment')) return 'Comentario';
  if (key.includes('member') || key.includes('org') || key.includes('board')) {
    return 'Miembros';
  }
  if (key.includes('friend')) return 'Amistad';
  return 'Notificación';
}

/**
 * Resuelve la ruta interna a partir de `resource` o `link`/`href` del API.
 * v1: navega a board/people/workspace; no abre modales de card.
 */
export function resolveNotificationHref(
  resource: NotificationResource | null,
  link?: string | null
): string | null {
  if (link?.startsWith('/')) return link;

  if (!resource?.id) return null;
  const kind = resource.kind.trim().toLowerCase();

  if (kind === 'board') return `/boards/${resource.id}`;
  if (kind === 'card') {
    const boardId = resource.boardId?.trim();
    return boardId ? `/boards/${boardId}` : null;
  }
  if (kind === 'user' || kind === 'profile' || kind === 'people') {
    return `/people/${resource.id}`;
  }
  if (kind === 'organization' || kind === 'org' || kind === 'workspace') {
    return '/workspace';
  }
  return null;
}

/** Mapea un ítem del API al modelo UI. */
export function mapApiNotification(raw: ApiNotification): AppNotification {
  const resourceKind =
    raw.resource?.kind?.trim() || raw.resource?.type?.trim() || '';
  const resourceId = raw.resource?.id?.trim() || '';
  const resource: NotificationResource | null =
    resourceKind && resourceId
      ? {
          kind: resourceKind,
          id: resourceId,
          boardId: raw.resource?.boardId ?? null,
        }
      : null;

  const title =
    raw.title?.trim() ||
    getNotificationTypeLabel(raw.type ?? '') ||
    'Notificación';
  const body = (raw.body ?? raw.message ?? null)?.trim() || null;
  const readAt =
    raw.readAt ?? (raw.isRead === true ? raw.createdAt : null) ?? null;

  return {
    id: raw.id,
    type: raw.type ?? 'unknown',
    title,
    body,
    createdAt: raw.createdAt,
    readAt,
    resource,
    href: resolveNotificationHref(resource, raw.link ?? raw.href ?? null),
  };
}

/** Fecha relativa corta en es-ES. */
export function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 7) return `Hace ${days} d`;

  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
}
