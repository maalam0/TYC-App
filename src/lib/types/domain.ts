// Tipos de domínio partilhados por toda a app.
// Espelham o modelo de dados descrito na especificação (secção 5).

export type Role = "admin" | "equipa" | "externo";

export const ROLES: Role[] = ["admin", "equipa", "externo"];

export type ProjectType =
  | "publicidade"
  | "cinema_fase1"
  | "cinema_fase2"
  | "series";

export const PROJECT_TYPES: ProjectType[] = [
  "publicidade",
  "cinema_fase1",
  "cinema_fase2",
  "series",
];

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  publicidade: "Publicidade",
  cinema_fase1: "Cinema — Fase 1 (sem clientes)",
  cinema_fase2: "Cinema — Fase 2 (com clientes)",
  series: "Séries",
};

export type Priority = "maxima" | "media";

// Prioridade é derivada do tipo (secção 3). Cinema fase 2 tem o mesmo
// comportamento que publicidade: datas fixas, nunca movidas automaticamente.
export const PRIORITY_BY_TYPE: Record<ProjectType, Priority> = {
  publicidade: "maxima",
  cinema_fase1: "media",
  cinema_fase2: "maxima",
  series: "media",
};

// Nº de blocos (meios-dias) sugerido por tipo — apenas um valor por defeito,
// editável por projeto.
export const DEFAULT_BLOCKS_BY_TYPE: Record<ProjectType, number> = {
  publicidade: 2,
  cinema_fase1: 10,
  cinema_fase2: 10,
  series: 10,
};

export type ProjectStatus =
  | "por_marcar"
  | "agendado"
  | "em_conflito"
  | "concluido";

export type Period = "manha" | "tarde";

export const PERIODS: Period[] = ["manha", "tarde"];

export const PERIOD_LABELS: Record<Period, string> = {
  manha: "Manhã",
  tarde: "Tarde",
};

export type BookingKind = "fixo" | "flexivel";

export type BookingStatus =
  | "confirmado"
  | "realocado"
  | "em_conflito"
  | "cancelado";

// Campos "de sistema" — não são dados soltos como os campos configuráveis
// (ver field-definitions.ts), estão estruturalmente ligados ao motor de
// calendarização ou a outra tabela, por isso o seu significado fica no
// código. A sua *visibilidade* continua configurável por projeto, tal como
// a dos campos dinâmicos, através do mesmo `visible_fields`.
export const SYSTEM_FIELDS = ["window", "fixed_blocks", "attachments"] as const;

export type SystemField = (typeof SYSTEM_FIELDS)[number];

export const SYSTEM_FIELD_LABELS: Record<SystemField, string> = {
  window: "Janela de tempo",
  fixed_blocks: "Datas/blocos",
  attachments: "Anexos",
};

export const DEFAULT_SYSTEM_FIELD_VISIBILITY: Record<SystemField, Role[]> = {
  window: ["admin", "equipa"],
  fixed_blocks: ["admin", "equipa", "externo"],
  attachments: ["admin", "equipa"],
};

// Mapa {chave do campo: roles que o veem} — as chaves são `SystemField` ou a
// `key` de uma linha em `field_definitions` (campos configuráveis, geridos
// pelo admin em /admin/campos, sem alterações de código). O admin vê sempre
// tudo, independentemente deste mapa (aplicado em `lib/visibility/fields.ts`).
export type VisibleFieldsMap = Record<string, Role[]>;

export type FieldType = "text" | "number" | "textarea" | "date" | "select" | "boolean";

export const FIELD_TYPES: FieldType[] = ["text", "number", "textarea", "date", "select", "boolean"];

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: "Texto curto",
  number: "Número",
  textarea: "Texto longo",
  date: "Data",
  select: "Lista de opções",
  boolean: "Sim/Não",
};

/**
 * Definição de um campo configurável de projeto — gerida pelo admin em
 * /admin/campos, sem precisar de alterar código. O valor de cada campo,
 * por projeto, vive em `Project.custom_fields[key]`.
 */
export interface FieldDefinition {
  id: string;
  key: string;
  label: string;
  field_type: FieldType;
  /** Só relevante quando field_type === "select". */
  options: string[];
  /** Tipos de projeto onde este campo aparece; array vazio = todos os tipos. */
  applicable_types: ProjectType[];
  default_visible_roles: Role[];
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type CustomFieldValue = string | number | boolean | null;

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: Role;
  created_at: string;
}

export interface Project {
  id: string;
  title: string;
  type: ProjectType;
  priority: Priority;
  status: ProjectStatus;
  window_start: string | null;
  window_end: string | null;
  blocks_needed: number;
  /** Valores dos campos configuráveis deste projeto, indexados por `FieldDefinition.key`. */
  custom_fields: Record<string, CustomFieldValue>;
  visible_fields: VisibleFieldsMap;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Booking {
  id: string;
  project_id: string;
  date: string;
  period: Period;
  kind: BookingKind;
  status: BookingStatus;
  created_at: string;
  updated_at: string;
}

export interface CalendarSync {
  id: string;
  booking_id: string;
  google_event_id: string;
  google_calendar_id: string;
  last_synced_at: string;
}

export interface Conflict {
  id: string;
  project_id: string;
  booking_id: string | null;
  reason: string;
  status: "aberto" | "resolvido";
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}
