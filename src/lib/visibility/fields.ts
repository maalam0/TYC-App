// Filtro de visibilidade de campos por role — secção 4 da especificação:
// "A visibilidade dos campos é definida por campo e por trabalho".
//
// O admin vê sempre tudo. Para as outras roles, cada campo (de sistema ou
// configurável) usa `project.visible_fields[chave]` se o admin o tiver
// definido nesse projeto, senão cai para o valor por defeito do campo
// (`DEFAULT_SYSTEM_FIELD_VISIBILITY` para campos de sistema,
// `FieldDefinition.default_visible_roles` para campos configuráveis).
// Aplicado sempre no servidor (nunca confiar em filtrar só na interface).

import {
  DEFAULT_SYSTEM_FIELD_VISIBILITY,
  type CustomFieldValue,
  type FieldDefinition,
  type Project,
  type Role,
  type SystemField,
} from "@/lib/types/domain";

export function hasSystemFieldAccess(
  project: Pick<Project, "visible_fields">,
  field: SystemField,
  role: Role
): boolean {
  if (role === "admin") return true;
  const allowed = project.visible_fields?.[field] ?? DEFAULT_SYSTEM_FIELD_VISIBILITY[field];
  return allowed.includes(role);
}

export function hasCustomFieldAccess(
  project: Pick<Project, "visible_fields">,
  field: Pick<FieldDefinition, "key" | "default_visible_roles">,
  role: Role
): boolean {
  if (role === "admin") return true;
  const allowed = project.visible_fields?.[field.key] ?? field.default_visible_roles;
  return allowed.includes(role);
}

export interface VisibleCustomField {
  key: string;
  label: string;
  field_type: FieldDefinition["field_type"];
  options: string[];
  value: CustomFieldValue;
  /** Roles que veem este campo quando o projeto não define um override — usado pela UI de edição. */
  default_visible_roles: Role[];
}

export interface VisibleProject extends Omit<Project, "custom_fields"> {
  customFields: VisibleCustomField[];
  hiddenSystemFields: SystemField[];
}

/**
 * Filtra os campos configuráveis (dinâmicos) e de sistema de um projeto
 * conforme a role de quem está a ver. `fieldDefinitions` deve incluir todas
 * as definições ativas (aplicáveis ou não a este tipo de projeto — os que
 * não se aplicam já não têm valor em `custom_fields`, por isso não
 * aparecem no resultado).
 */
export function applyFieldVisibility(
  project: Project,
  role: Role,
  fieldDefinitions: FieldDefinition[]
): VisibleProject {
  const { custom_fields, ...rest } = project;

  const customFields: VisibleCustomField[] = [];
  for (const def of [...fieldDefinitions].sort((a, b) => a.sort_order - b.sort_order)) {
    if (!(def.key in custom_fields)) continue;
    if (!hasCustomFieldAccess(project, def, role)) continue;
    customFields.push({
      key: def.key,
      label: def.label,
      field_type: def.field_type,
      options: def.options,
      value: custom_fields[def.key],
      default_visible_roles: def.default_visible_roles,
    });
  }

  const hiddenSystemFields: SystemField[] = (["window", "fixed_blocks", "attachments"] as const).filter(
    (f) => !hasSystemFieldAccess(project, f, role)
  );

  return { ...rest, customFields, hiddenSystemFields };
}

/**
 * Campos configuráveis que `role` pode EDITAR neste projeto: todos os
 * aplicáveis ao tipo do projeto e visíveis para a role, com valor `null`
 * quando ainda não foram preenchidos (ao contrário de `applyFieldVisibility`,
 * que omite campos vazios porque é só para leitura). Usado para construir o
 * formulário de edição da ficha de projeto.
 */
export function getEditableCustomFields(
  project: Pick<Project, "type" | "visible_fields" | "custom_fields">,
  role: Role,
  fieldDefinitions: FieldDefinition[]
): VisibleCustomField[] {
  return [...fieldDefinitions]
    .filter((def) => def.applicable_types.length === 0 || def.applicable_types.includes(project.type))
    .filter((def) => hasCustomFieldAccess(project, def, role))
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((def) => ({
      key: def.key,
      label: def.label,
      field_type: def.field_type,
      options: def.options,
      value: project.custom_fields[def.key] ?? null,
      default_visible_roles: def.default_visible_roles,
    }));
}

/** Valor de um único campo configurável, respeitando a visibilidade — usado no calendário. */
export function getVisibleCustomFieldValue(
  project: Pick<Project, "visible_fields" | "custom_fields">,
  fieldDef: Pick<FieldDefinition, "key" | "default_visible_roles"> | undefined,
  role: Role
): CustomFieldValue | null {
  if (!fieldDef) return null;
  if (!(fieldDef.key in project.custom_fields)) return null;
  if (!hasCustomFieldAccess(project, fieldDef, role)) return null;
  return project.custom_fields[fieldDef.key];
}
