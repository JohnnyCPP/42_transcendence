/**
 * Tipos presentacionales para assignees y labels (CARD-4).
 *
 * El board carga members (`AssigneeOption`) y labels del board
 * (`BoardLabelOption`); las cards solo guardan ids (`TaskItem.assigneeIds` /
 * `labelIds`) y el UI resuelve id → opción para pintar.
 */

/** Candidato o assignee listo para pintar (avatar + nombre). */
export type AssigneeOption = {
  userId: string;
  username: string;
  displayName: string | null;
  /** El listado de org members no trae avatar; suele ser `null`. */
  avatarUrl?: string | null;
};

/** Label de board (`#rrggbb`) listo para chips / barras de color. */
export type BoardLabelOption = {
  id: string;
  name: string;
  /** Color hex `#rrggbb`. */
  color: string;
};
