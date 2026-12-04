'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui';
import type { BoardLabelOption } from '../boardCollab.types';
import TaskField from './TaskField';

const DEFAULT_COLORS = [
  '#2563eb',
  '#16a34a',
  '#ca8a04',
  '#dc2626',
  '#9333ea',
  '#0891b2',
  '#ea580c',
  '#4b5563',
] as const;

interface TaskLabelsFieldProps {
  canWrite?: boolean;
  selectedIds: string[];
  options: BoardLabelOption[];
  onChange: (labelIds: string[]) => void;
  /** Crear label del board (`POST`); si falta, no hay create. */
  onCreateLabel?: (input: {
    name: string;
    color: string;
  }) => Promise<BoardLabelOption>;
  /** Editar label del board (`PATCH`). */
  onUpdateLabel?: (
    labelId: string,
    input: { name?: string; color?: string }
  ) => Promise<BoardLabelOption>;
  /** Borrar label del board (`DELETE`). */
  onDeleteLabel?: (labelId: string) => Promise<void>;
}

type EditorMode =
  | { kind: 'create' }
  | { kind: 'edit'; label: BoardLabelOption }
  | null;

/**
 * Etiquetas del modal (CARD-4): filas con barra de color, check y gestión.
 *
 * Toggle de la card + create/edit/delete del catálogo del board (REST, sin WS).
 */
export default function TaskLabelsField({
  canWrite = true,
  selectedIds,
  options,
  onChange,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: TaskLabelsFieldProps) {
  const selected = new Set(selectedIds);
  const [editor, setEditor] = useState<EditorMode>(null);
  const [draftName, setDraftName] = useState('');
  const [draftColor, setDraftColor] = useState<string>(DEFAULT_COLORS[0]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const canManage = Boolean(onCreateLabel || onUpdateLabel || onDeleteLabel);

  const toggle = (labelId: string) => {
    if (!canWrite) return;
    onChange(
      selected.has(labelId)
        ? selectedIds.filter((id) => id !== labelId)
        : [...selectedIds, labelId]
    );
  };

  const openCreate = () => {
    setEditor({ kind: 'create' });
    setDraftName('');
    setDraftColor(DEFAULT_COLORS[0]);
    setFormError(null);
  };

  const openEdit = (label: BoardLabelOption) => {
    setEditor({ kind: 'edit', label });
    setDraftName(label.name);
    setDraftColor(label.color);
    setFormError(null);
  };

  const closeEditor = () => {
    setEditor(null);
    setFormError(null);
  };

  const handleSubmitEditor = async () => {
    if (!editor || isBusy) return;
    const name = draftName.trim();
    if (!name) {
      setFormError('El nombre es obligatorio.');
      return;
    }

    setFormError(null);
    setIsBusy(true);
    try {
      if (editor.kind === 'create') {
        if (!onCreateLabel) return;
        const created = await onCreateLabel({ name, color: draftColor });
        onChange([...selectedIds, created.id]);
      } else if (onUpdateLabel) {
        await onUpdateLabel(editor.label.id, { name, color: draftColor });
      }
      closeEditor();
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : editor.kind === 'create'
            ? 'No se pudo crear la etiqueta'
            : 'No se pudo actualizar la etiqueta'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (label: BoardLabelOption) => {
    if (!onDeleteLabel || isBusy) return;
    const confirmed = window.confirm(
      `¿Eliminar la etiqueta «${label.name}» del board? Se quitará de todas las tarjetas.`
    );
    if (!confirmed) return;

    setFormError(null);
    setIsBusy(true);
    try {
      await onDeleteLabel(label.id);
      onChange(selectedIds.filter((id) => id !== label.id));
      if (editor?.kind === 'edit' && editor.label.id === label.id) {
        closeEditor();
      }
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'No se pudo eliminar la etiqueta'
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <TaskField label="Etiquetas">
      <div className="space-y-2">
        {options.length > 0 ? (
          <ul className="overflow-hidden rounded-md border border-outline-variant bg-white">
            {options.map((label) => {
              const isOn = selected.has(label.id);
              return (
                <li
                  key={label.id}
                  className="flex items-center gap-1 border-b border-outline-variant/60 last:border-b-0"
                >
                  <button
                    type="button"
                    disabled={!canWrite}
                    onClick={() => toggle(label.id)}
                    className={`flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left transition-colors ${
                      canWrite
                        ? 'cursor-pointer hover:bg-surface-container-low'
                        : 'cursor-default'
                    } ${isOn ? 'bg-surface-container-low/80' : ''}`}
                    aria-pressed={isOn}
                  >
                    <span
                      className="h-7 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: label.color }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-on-surface">
                      {label.name}
                    </span>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                        isOn
                          ? 'border-primary bg-primary text-on-primary'
                          : 'border-outline-variant bg-white text-transparent'
                      }`}
                      aria-hidden
                    >
                      <Icon name="check" size="sm" className="text-[14px]" />
                    </span>
                  </button>

                  {canWrite && canManage && (
                    <div className="flex shrink-0 items-center gap-0.5 pr-1.5">
                      {onUpdateLabel && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEdit(label)}
                          className="rounded p-1 text-outline hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50"
                          aria-label={`Editar etiqueta ${label.name}`}
                        >
                          <Icon name="edit" size="sm" />
                        </button>
                      )}
                      {onDeleteLabel && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(label)}
                          className="rounded p-1 text-outline hover:bg-surface-container-high hover:text-error disabled:opacity-50"
                          aria-label={`Eliminar etiqueta ${label.name}`}
                        >
                          <Icon name="delete" size="sm" />
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-md border border-dashed border-outline-variant px-3 py-2.5 text-[12px] text-on-surface-variant">
            Aún no hay etiquetas en este board
          </p>
        )}

        {canWrite && onCreateLabel && editor?.kind !== 'create' && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
          >
            <Icon name="add" size="sm" />
            Nueva etiqueta
          </button>
        )}

        {canWrite && editor && (
          <div className="space-y-2 rounded-md border border-outline-variant bg-white p-3">
            <p className="text-[12px] font-semibold text-on-surface-variant">
              {editor.kind === 'create' ? 'Nueva etiqueta' : 'Editar etiqueta'}
            </p>
            <input
              type="text"
              value={draftName}
              onChange={(event) => {
                setDraftName(event.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Nombre de la etiqueta"
              className="w-full rounded-md border border-outline-variant px-3 py-1.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <div
              className="flex flex-wrap gap-1.5"
              role="listbox"
              aria-label="Color"
            >
              {DEFAULT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setDraftColor(color)}
                  className={`h-5 w-5 rounded-full ${
                    draftColor === color
                      ? 'ring-2 ring-on-surface ring-offset-1'
                      : ''
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Color ${color}`}
                  aria-selected={draftColor === color}
                />
              ))}
            </div>
            {formError && (
              <p role="alert" className="text-[12px] text-error">
                {formError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleSubmitEditor()}
                className="rounded-md bg-primary px-3 py-1.5 text-[12px] font-semibold text-on-primary disabled:opacity-60"
              >
                {isBusy
                  ? 'Guardando…'
                  : editor.kind === 'create'
                    ? 'Crear'
                    : 'Guardar'}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={closeEditor}
                className="rounded-md px-3 py-1.5 text-[12px] font-semibold text-on-surface-variant"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </TaskField>
  );
}
