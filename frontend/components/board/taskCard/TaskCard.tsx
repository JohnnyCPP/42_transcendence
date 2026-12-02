'use client';

import React, { useState } from 'react';
import { ConfirmDialog, Icon, uiStyles } from '@/components/ui';
import { TaskItem, TaskPriority } from '@/types/board';
import type { CardEditor } from '@/lib/useBoardSocket';
import CardEditors from './CardEditors';

const priorityLabels: Record<TaskPriority, string> = {
  Low: 'Baja',
  Medium: 'Media',
  Urgent: 'Urgente',
  Enhancement: 'Mejora',
  Complete: 'Completada',
};

interface TaskCardProps {
  task: TaskItem;
  /** Otras personas con esta tarjeta abierta (Story 9.4). */
  editors?: CardEditor[];
  isDragging?: boolean;
  onClick?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
}

function getBadgeClass(priority: TaskPriority) {
  switch (priority) {
    case 'Urgent':
      return 'bg-error/10 text-error';
    case 'Medium':
      return 'bg-primary/10 text-primary';
    case 'Low':
      return 'bg-surface-container-low text-primary';
    case 'Enhancement':
      return 'bg-surface-container-high text-on-surface-variant';
    case 'Complete':
      return 'bg-secondary-container text-on-secondary-fixed';
    default:
      return 'bg-surface-container-high text-on-surface';
  }
}

function TaskCardHeader({
  priority,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  priority: TaskPriority;
  onEdit?: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <div className="flex justify-between items-start mb-2">
      <span
        className={`px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase ${getBadgeClass(
          priority
        )}`}
      >
        {priorityLabels[priority]}
      </span>

      {onEdit && (
        <div className="relative">
          <button
            onClick={(event) => {
              event.stopPropagation();
              setIsMenuOpen((prev) => !prev);
            }}
            className="text-outline hover:text-on-surface cursor-pointer"
            aria-label="Acciones de la tarjeta"
          >
            <Icon name="more_horiz" size="md" className="text-[16px]" />
          </button>

          {isMenuOpen && (
            <div className="absolute right-0 top-7 z-20 min-w-36 rounded-xl border border-outline-variant bg-white p-1 shadow-lg">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setIsMenuOpen(false);
                  onEdit?.();
                }}
                className={uiStyles.dropdownItem}
              >
                <Icon name="edit" size="md" />
                Editar tarea
              </button>

              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setIsMenuOpen(false);
                  onDuplicate?.();
                }}
                className={uiStyles.dropdownItem}
              >
                <Icon name="content_copy" size="md" />
                Duplicar
              </button>

              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setIsMenuOpen(false);
                  onDelete?.();
                }}
                className={uiStyles.dropdownItemDanger}
              >
                <Icon name="delete" size="md" />
                Eliminar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TaskCardMeta({ task }: { task: TaskItem }) {
  if (!task.dueDate) return null;

  const dueDateClass =
    task.priority === 'Urgent' ? 'text-error' : 'text-on-surface-variant';

  return (
    <div className="flex items-center text-on-surface-variant">
      <span className={`flex items-center gap-1 text-[12px] ${dueDateClass}`}>
        <Icon name="schedule" size="sm" />
        {task.dueDate}
      </span>
    </div>
  );
}

export default function TaskCard({
  task,
  editors,
  isDragging,
  onClick,
  onDuplicate,
  onDelete,
}: TaskCardProps) {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  return (
    <>
      <div
        onClick={onClick}
        className={`kanban-card bg-surface-container ${
          isDragging ? 'ring-2 ring-primary border-transparent' : ''
        }`}
      >
        <TaskCardHeader
          priority={task.priority}
          onEdit={onClick}
          onDuplicate={onDuplicate}
          onDelete={() => setIsDeleteDialogOpen(true)}
        />

        <h3 className="mb-3 text-[14px] font-medium leading-snug text-on-surface">
          {task.title}
        </h3>

        <TaskCardMeta task={task} />

        <CardEditors editors={editors} />
      </div>

      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        title="Eliminar tarea"
        description="Se eliminará esta tarea del board actual."
        confirmLabel="Eliminar"
        tone="danger"
        onConfirm={() => {
          onDelete?.();
          setIsDeleteDialogOpen(false);
        }}
        onClose={() => setIsDeleteDialogOpen(false)}
      />
    </>
  );
}
