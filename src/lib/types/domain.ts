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

// Campos de Project que podem ter visibilidade configurada por role.
export const CONFIGURABLE_FIELDS = [
  "client",
  "budget",
  "private_notes",
  "location",
  "attachments",
  "window",
  "fixed_blocks",
] as const;

export type ConfigurableField = (typeof CONFIGURABLE_FIELDS)[number];

// Visibilidade por defeito quando o projeto não define `visible_fields`
// explicitamente para um campo. O admin vê sempre tudo, independentemente
// destas regras (aplicado no `lib/visibility/fields.ts`).
export const DEFAULT_FIELD_VISIBILITY: Record<ConfigurableField, Role[]> = {
  client: ["admin", "equipa"],
  budget: ["admin"],
  private_notes: ["admin"],
  location: ["admin", "equipa", "externo"],
  attachments: ["admin", "equipa"],
  window: ["admin", "equipa"],
  fixed_blocks: ["admin", "equipa", "externo"],
};

export type VisibleFieldsMap = Partial<Record<ConfigurableField, Role[]>>;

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
  client: string | null;
  type: ProjectType;
  priority: Priority;
  status: ProjectStatus;
  budget: number | null;
  private_notes: string | null;
  window_start: string | null;
  window_end: string | null;
  blocks_needed: number;
  location: string | null;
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
