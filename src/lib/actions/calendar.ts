"use server";

import { getCurrentProfile, UnauthorizedError } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasFieldAccess } from "@/lib/visibility/fields";
import type { Booking, Period, Priority, ProjectStatus, ProjectType } from "@/lib/types/domain";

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
 * (secção 7.2), já filtradas por role e com o campo `client` ocultado se
 * o admin não o tiver marcado como visível para essa role nesse projeto.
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
      "id, date, period, status, kind, project:projects(id, title, client, type, priority, status, visible_fields)"
    )
    .gte("date", startISO)
    .lte("date", endISO)
    .neq("status", "cancelado")
    .order("date", { ascending: true });

  if (projectIds) query = query.in("project_id", projectIds);

  const { data, error } = await query;
  if (error) throw error;

  type Row = {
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
      visible_fields: Record<string, string[]>;
    } | null;
  };

  return (data as unknown as Row[])
    .filter((row): row is Row & { project: NonNullable<Row["project"]> } => row.project !== null)
    .map((row) => ({
      id: row.id,
      date: row.date,
      period: row.period,
      status: row.status,
      kind: row.kind,
      project: {
        id: row.project.id,
        title: row.project.title,
        client: hasFieldAccess(
          { visible_fields: row.project.visible_fields },
          "client",
          profile.role
        )
          ? row.project.client
          : null,
        type: row.project.type,
        priority: row.project.priority,
        status: row.project.status,
      },
    }));
}
