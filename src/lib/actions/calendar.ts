"use server";

import { getCurrentProfile, UnauthorizedError } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getVisibleCustomFieldValue } from "@/lib/visibility/fields";
import type { Booking, FieldDefinition, Period, Priority, ProjectStatus, ProjectType, VisibleFieldsMap } from "@/lib/types/domain";

export interface CalendarBooking {
  id: string;
  date: string;
  period: Period;
  status: Booking["status"];
  kind: Booking["kind"];
  project: {
    id: string;
    title: string;
    client: string | null;
    type: ProjectType;
    priority: Priority;
    status: ProjectStatus;
  };
}

/**
 * Reservas ativas num intervalo de datas, para a Vista de calendário
 * (secção 7.2), já filtradas por role. O subtítulo "cliente" no chip usa o
 * campo configurável de chave "client" (semeado por defeito, ver migração
 * 0003) se ele ainda existir e a role tiver acesso — se o admin o apagar ou
 * renomear, o chip simplesmente deixa de mostrar subtítulo.
 */
export async function listBookingsInRange(startISO: string, endISO: string): Promise<CalendarBooking[]> {
  const profile = await getCurrentProfile();
  if (!profile) throw new UnauthorizedError();

  const admin = createSupabaseAdminClient();

  let projectIds: string[] | null = null;
  if (profile.role === "externo") {
    const { data: collabRows } = await admin
      .from("project_collaborators")
      .select("project_id")
      .eq("user_id", profile.id);
    projectIds = (collabRows ?? []).map((r) => r.project_id);
    if (projectIds.length === 0) return [];
  }

  let query = admin
    .from("bookings")
    .select(
      "id, date, period, status, kind, project:projects(id, title, type, priority, status, visible_fields, custom_fields)"
    )
    .gte("date", startISO)
    .lte("date", endISO)
    .neq("status", "cancelado")
    .order("date", { ascending: true });

  if (projectIds) query = query.in("project_id", projectIds);

  const [{ data, error }, { data: fieldDefs }] = await Promise.all([
    query,
    admin.from("field_definitions").select("*").eq("key", "client").maybeSingle(),
  ]);
  if (error) throw error;

  const clientFieldDef = fieldDefs as FieldDefinition | null;

  type Row = {
    id: string;
    date: string;
    period: Period;
    status: Booking["status"];
    kind: Booking["kind"];
    project: {
      id: string;
      title: string;
      type: ProjectType;
      priority: Priority;
      status: ProjectStatus;
      visible_fields: VisibleFieldsMap;
      custom_fields: Record<string, string | number | boolean | null>;
    } | null;
  };

  return (data as unknown as Row[])
    .filter((row): row is Row & { project: NonNullable<Row["project"]> } => row.project !== null)
    .map((row) => {
      const clientValue = clientFieldDef
        ? getVisibleCustomFieldValue(row.project, clientFieldDef, profile.role)
        : null;
      return {
        id: row.id,
        date: row.date,
        period: row.period,
        status: row.status,
        kind: row.kind,
        project: {
          id: row.project.id,
          title: row.project.title,
          client: typeof clientValue === "string" ? clientValue : null,
          type: row.project.type,
          priority: row.project.priority,
          status: row.project.status,
        },
      };
    });
}
