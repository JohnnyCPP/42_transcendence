// Tipos compartidos por el tablero Kanban.
export type TaskPriority = 'Low' | 'Medium' | 'Urgent' | 'Enhancement' | 'Complete';

export interface BoardFilters {
  priorities: TaskPriority[];
  showCompletedOnly: boolean;
}

// Persona que puede asignarse a una tarea.
export interface User {
  id: string;
  name: string;
  avatar: string;
}


// Modelo principal de una tarea del tablero.
export interface TaskItem {
  id: string;
  title: string;
  description?: string;
  priority: TaskPriority;
  dueDate?: string;
  checklist?: {
    completed: number;
    total: number;
  };
  commentsCount?: number;
  hasAttachment?: boolean;
  assignees?: User[];
  completed?: boolean;
  hasWireframePreview?: boolean;
  /** Versión del servidor (Story 9.3): se manda al guardar para no pisar cambios ajenos. */
  version?: number;
}

// Agrupa las tareas que pertenecen a una lista/columna.
export interface BoardColumn {
  id: string;
  title: string;
  tasks: TaskItem[];
  /** Versión de la lista en el servidor (Story 9.3). */
  version?: number;
}
