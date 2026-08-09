// Filtro de visibilidade de campos por role — secção 4 da especificação:
// "A visibilidade dos campos é definida por campo e por trabalho".
//
// O admin vê sempre tudo. Para as outras roles, cada campo configurável usa
// `project.visible_fields[campo]` se definido, senão cai para
// DEFAULT_FIELD_VISIBILITY. Aplicado sempre no servidor (nunca confiar em
// filtrar só na interface).

import {
  CONFIGURABLE_FIELDS,
  DEFAULT_FIELD_VISIBILITY,
  type ConfigurableField,
  type Project,
  type Role,
} from "@/lib/types/domain";

export type VisibleProject = Omit<
  Project,
  "client" | "budget" | "private_notes" | "location" | "window_start" | "window_end"
> & {
  client: Project["client"] | null;
  budget: Project["budget"] | null;
  private_notes: Project["private_notes"] | null;
  location: Project["location"] | null;
  window_start: Project["window_start"] | null;
  window_end: Project["window_end"] | null;
  /** Campos que existem no projeto mas foram ocultados para esta role. */
  hiddenFields: ConfigurableField[];
};

const FIELD_TO_PROJECT_KEYS: Record<ConfigurableField, (keyof Project)[]> = {
  client: ["client"],
  budget: ["budget"],
  private_notes: ["private_notes"],
  location: ["location"],
  attachments: [], // anexos vivem numa tabela à parte; ver hasFieldAccess()
  window: ["window_start", "window_end"],
  fixed_blocks: [], // reservas vêm de public.bookings; ver hasFieldAccess()
};

export function hasFieldAccess(
  project: Pick<Project, "visible_fields">,
  field: ConfigurableField,
  role: Role
): boolean {
  if (role === "admin") return true;
  const configured = project.visible_fields?.[field];
  const allowed = configured ?? DEFAULT_FIELD_VISIBILITY[field];
  return allowed.includes(role);
}

/**
 * Devolve uma cópia do projeto com os campos não permitidos para `role`
 * anulados (e listados em `hiddenFields`, para a UI poder mostrar
 * "campo oculto" em vez de simplesmente omitir).
 */
export function applyFieldVisibility(project: Project, role: Role): VisibleProject {
  const hidden: ConfigurableField[] = [];
  const result: VisibleProject = { ...project, hiddenFields: [] };

  for (const field of CONFIGURABLE_FIELDS) {
    if (hasFieldAccess(project, field, role)) continue;
    hidden.push(field);
    for (const key of FIELD_TO_PROJECT_KEYS[field]) {
      (result as unknown as Record<string, unknown>)[key] = null;
    }
  }

  result.hiddenFields = hidden;
  return result;
}
