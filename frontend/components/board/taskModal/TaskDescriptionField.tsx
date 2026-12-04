'use client';

import React from 'react';
import TaskField from './TaskField';

interface TaskDescriptionFieldProps {
  value: string;
  canWrite?: boolean;
  onChange: (value: string) => void;
}

export default function TaskDescriptionField({
  value,
  canWrite = true,
  onChange,
}: TaskDescriptionFieldProps) {
  return (
    <TaskField label="Descripción">
      <textarea
        rows={4}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Añade una descripción detallada para esta tarea..."
        disabled={!canWrite}
        readOnly={!canWrite}
        className="w-full resize-y rounded-lg border border-outline-variant p-3 text-[14px] text-on-surface transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
      />
    </TaskField>
  );
}
