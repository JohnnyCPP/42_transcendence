import {
  NOTIFICATION_TYPES,
  type ApiNotification,
  type AppNotification,
  type NotificationResource,
} from './notifications.types';

function asString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function payloadString(
  payload: Record<string, unknown>,
  key: string
): string | null {
  return asString(payload[key]);
}

/** Etiqueta corta por `type` (meta bajo el título). */
export function getNotificationTypeLabel(type: string): string {
  switch (type) {
    case NOTIFICATION_TYPES.CARD_ASSIGNED:
    case NOTIFICATION_TYPES.CARD_UNASSIGNED:
      return 'Asignación';
    case NOTIFICATION_TYPES.COMMENT_ADDED:
      return 'Comentario';
    case NOTIFICATION_TYPES.CARD_MOVED:
    case NOTIFICATION_TYPES.CARD_DUE_DATE_CHANGED:
    case NOTIFICATION_TYPES.CARD_DELETED:
      return 'Tarjeta';
    case NOTIFICATION_TYPES.BOARD_MEMBER_ADDED:
    case NOTIFICATION_TYPES.BOARD_MEMBER_REMOVED:
    case NOTIFICATION_TYPES.BOARD_INVITATION:
      return 'Tablero';
    case NOTIFICATION_TYPES.ORG_MEMBER_ADDED:
    case NOTIFICATION_TYPES.ORG_MEMBER_REMOVED:
    case NOTIFICATION_TYPES.ORG_ROLE_CHANGED:
    case NOTIFICATION_TYPES.ORG_INVITATION:
      return 'Workspace';
    default:
      return 'Notificación';
  }
}

function buildCopy(
  type: string,
  payload: Record<string, unknown>
): { title: string; body: string | null } {
  const cardTitle = payloadString(payload, 'cardTitle');
  const boardName = payloadString(payload, 'boardName');
  const organizationName = payloadString(payload, 'organizationName');
  const fromListName = payloadString(payload, 'fromListName');
  const toListName = payloadString(payload, 'toListName');
  const commentPreview = payloadString(payload, 'commentPreview');
  const actorDisplayName = payloadString(payload, 'actorDisplayName');
  const actorUsername = payloadString(payload, 'actorUsername');
  const actorName = actorDisplayName ?? actorUsername;
  const role = payloadString(payload, 'role');
  const dueDate = payloadString(payload, 'dueDate');

  switch (type) {
    case NOTIFICATION_TYPES.CARD_ASSIGNED:
      return {
        title: cardTitle
          ? `Te asignaron «${cardTitle}»`
          : 'Te asignaron una tarjeta',
        body: null,
      };
    case NOTIFICATION_TYPES.CARD_UNASSIGNED:
      return {
        title: cardTitle
          ? `Te quitaron de «${cardTitle}»`
          : 'Te quitaron de una tarjeta',
        body: null,
      };
    case NOTIFICATION_TYPES.COMMENT_ADDED:
      return {
        title: actorName
          ? `${actorName} comentó${cardTitle ? ` en «${cardTitle}»` : ''}`
          : cardTitle
            ? `Nuevo comentario en «${cardTitle}»`
            : 'Nuevo comentario',
        body: commentPreview,
      };
    case NOTIFICATION_TYPES.CARD_MOVED:
      return {
        title: cardTitle
          ? `«${cardTitle}» se movió de lista`
          : 'Una tarjeta se movió de lista',
        body:
          fromListName && toListName
            ? `${fromListName} → ${toListName}`
            : toListName
              ? `Nueva lista: ${toListName}`
              : null,
      };
    case NOTIFICATION_TYPES.CARD_DUE_DATE_CHANGED:
      return {
        title: cardTitle
          ? `Cambió la fecha de «${cardTitle}»`
          : 'Cambió la fecha de una tarjeta',
        body: dueDate
          ? `Nueva fecha: ${new Date(dueDate).toLocaleDateString('es-ES')}`
          : 'Se quitó la fecha límite',
      };
    case NOTIFICATION_TYPES.CARD_DELETED:
      return {
        title: cardTitle
          ? `Se archivó «${cardTitle}»`
          : 'Se archivó una tarjeta',
        body: null,
      };
    case NOTIFICATION_TYPES.BOARD_MEMBER_ADDED:
      return {
        title: boardName
          ? `Te añadieron a «${boardName}»`
          : 'Te añadieron a un tablero',
        body: role ? `Rol: ${role}` : null,
      };
    case NOTIFICATION_TYPES.BOARD_MEMBER_REMOVED:
      return {
        title: boardName
          ? `Te quitaron de «${boardName}»`
          : 'Te quitaron de un tablero',
        body: null,
      };
    case NOTIFICATION_TYPES.ORG_MEMBER_ADDED:
      return {
        title: organizationName
          ? `Te añadieron a «${organizationName}»`
          : 'Te añadieron a un workspace',
        body: role ? `Rol: ${role}` : null,
      };
    case NOTIFICATION_TYPES.ORG_MEMBER_REMOVED:
      return {
        title: organizationName
          ? `Te quitaron de «${organizationName}»`
          : 'Te quitaron de un workspace',
        body: null,
      };
    case NOTIFICATION_TYPES.ORG_ROLE_CHANGED:
      return {
        title: organizationName
          ? `Cambió tu rol en «${organizationName}»`
          : 'Cambió tu rol en el workspace',
        body: role ? `Nuevo rol: ${role}` : null,
      };
    case NOTIFICATION_TYPES.BOARD_INVITATION:
      return {
        title: boardName
          ? `Invitación a «${boardName}»`
          : 'Invitación a un tablero',
        body: null,
      };
    case NOTIFICATION_TYPES.ORG_INVITATION:
      return {
        title: organizationName
          ? `Invitación a «${organizationName}»`
          : 'Invitación a un workspace',
        body: null,
      };
    default:
      return {
        title: getNotificationTypeLabel(type),
        body: cardTitle ?? boardName ?? organizationName,
      };
  }
}

/**
 * Resuelve la ruta interna a partir de `entityType` / `entityId` / `payload`.
 * v1: navega a board/workspace; no abre modales de card.
 */
export function resolveNotificationHref(
  resource: NotificationResource | null
): string | null {
  if (!resource?.id) return null;
  const kind = resource.kind.trim().toLowerCase();

  if (kind === 'board') return `/boards/${resource.id}`;
  if (kind === 'card') {
    const boardId = resource.boardId?.trim();
    return boardId ? `/boards/${boardId}` : null;
  }
  if (kind === 'organization' || kind === 'org' || kind === 'workspace') {
    return '/workspace';
  }
  if (kind === 'user' || kind === 'profile' || kind === 'people') {
    return `/people/${resource.id}`;
  }
  return null;
}

function buildResource(raw: ApiNotification): NotificationResource | null {
  const payload = raw.payload ?? {};
  const entityType = asString(raw.entityType);
  const entityId = asString(raw.entityId);
  if (!entityType || !entityId) return null;

  const boardId =
    payloadString(payload, 'boardId') ??
    (entityType === 'board' ? entityId : null);

  return {
    kind: entityType,
    id: entityId,
    boardId,
  };
}

/** Normaliza fechas ISO (o deja pasar el string del API). */
function toIsoString(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString();
}

/** Mapea un ítem del API / WS al modelo UI. */
export function mapApiNotification(raw: ApiNotification): AppNotification {
  const payload =
    raw.payload && typeof raw.payload === 'object' && !Array.isArray(raw.payload)
      ? (raw.payload as Record<string, unknown>)
      : {};
  const { title, body } = buildCopy(raw.type, payload);
  const resource = buildResource(raw);
  const createdAt = toIsoString(raw.createdAt) ?? raw.createdAt;

  return {
    id: raw.id,
    type: raw.type,
    title,
    body,
    createdAt,
    readAt: toIsoString(raw.readAt ?? null),
    resource,
    href: resolveNotificationHref(resource),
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
