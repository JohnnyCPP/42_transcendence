'use client';

import { Button, Icon } from '@/components/ui';
import type { FriendshipStatus } from './people.types';
import { FRIENDSHIP_STATUS_LABELS } from './people.types';

type FriendActionButtonsProps = {
  status: FriendshipStatus;
  isBusy?: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onAccept: () => void;
  onReject: () => void;
};

/**
 * Botones de amistad según estado (buscar, lista o perfil ajeno).
 */
export function FriendActionButtons({
  status,
  isBusy = false,
  onAdd,
  onRemove,
  onAccept,
  onReject,
}: FriendActionButtonsProps) {
  if (status === 'self') {
    return (
      <p className="text-sm text-on-surface-variant">
        {FRIENDSHIP_STATUS_LABELS.self}
      </p>
    );
  }

  if (status === 'friends') {
    return (
      <Button
        type="button"
        size="sm"
        variant="danger"
        disabled={isBusy}
        className="gap-1"
        onClick={onRemove}
      >
        <Icon name="person_remove" size="sm" />
        Eliminar amigo
      </Button>
    );
  }

  if (status === 'outgoing') {
    return (
      <p className="text-sm text-on-surface-variant">
        {FRIENDSHIP_STATUS_LABELS.outgoing}
      </p>
    );
  }

  if (status === 'incoming') {
    return (
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={isBusy}
          onClick={onAccept}
        >
          Aceptar
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isBusy}
          onClick={onReject}
        >
          Rechazar
        </Button>
      </div>
    );
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      disabled={isBusy}
      className="gap-1"
      onClick={onAdd}
    >
      <Icon name="person_add" size="sm" />
      Añadir amigo
    </Button>
  );
}
