// Tipos compartidos por el tablero Kanban.
export type TaskPriority = 'Low' | 'Medium' | 'Urgent' | 'Enhancement' | 'Complete';

export interface BoardFilters {
  priorities: TaskPriority[];
}

// Modelo principal de una tarea del tablero (campos que vienen del API).
export interface TaskItem {
  id: string;
  title: string;
  description?: string;
  priority: TaskPriority;
  dueDate?: string;
  /** Versión del servidor (Story 9.3): se manda al guardar para no pisar cambios ajenos. */
  version?: number;
  /** Ids de usuarios asignados (CARD-4); cablear desde ApiCard.assigneeIds. */
  assigneeIds?: string[];
  /**
   * Ids de labels de la card (CARD-4).
   * Se cargan con `GET /cards/:cardId/labels` al montar el board; al guardar
   * se sincronizan por attach/detach REST (sin eventos WS de labels).
   */
  labelIds?: string[];
}

// Agrupa las tareas que pertenecen a una lista/columna.
export interface BoardColumn {
  id: string;
  title: string;
  tasks: TaskItem[];
  /** Posición en el board (`ApiList.position`); sirve para reorder + WS. */
  position?: number;
  /** Versión de la lista en el servidor (Story 9.3). */
  version?: number;
}
