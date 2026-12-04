// Componentes principales
export { default as TaskModal } from './TaskModal';
export { default as TaskModalForm } from './TaskModalForm';
export { default as TaskModalHeader } from './TaskModalHeader';
export { default as TaskModalFooter } from './TaskModalFooter';

// Componentes de campos (CARD-4: assignees + labels)
export { default as TaskField } from './TaskField';
export { default as TaskTitleField } from './TaskTitleField';
export { default as TaskDescriptionField } from './TaskDescriptionField';
export { default as TaskPropertiesPanel } from './TaskPropertiesPanel';
export { default as TaskAssigneesField } from './TaskAssigneesField';
export { default as TaskLabelsField } from './TaskLabelsField';
export { default as TaskComments } from './TaskComments';
/** Tipos presentacionales CARD-4 reexportados para consumidores del modal. */
export type { AssigneeOption, BoardLabelOption } from '../boardCollab.types';

// Hooks personalizados
export { useTaskModalState } from './useTaskModalState';
export { useTaskModalSubmit } from './useTaskModalSubmit';
export { useModalKeyboard } from './useModalKeyboard';
export { useTaskComments } from './useTaskComments';

// Utilidades y constantes
export { buildUpdatedTask } from './taskModal.utils';
export { taskPriorityOptions, taskPriorityBadgeClasses } from './taskModal.constants';
export type {
  TaskCommentItem,
  TaskCommentsProps,
  CommentRowProps,
} from './taskModal.types';

// Re-exportar TaskModal como default también para compatibilidad
export { default } from './TaskModal';
