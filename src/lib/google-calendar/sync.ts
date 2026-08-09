import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getCalendarClient } from "./client";
import { PROJECT_TYPE_LABELS, type ProjectType, type Priority } from "@/lib/types/domain";

// Horário de referência para cada meio-dia — sugestão razoável, sem
// indicação em contrário na especificação (ver README "Por decidir").
const BLOCK_TIMES: Record<"manha" | "tarde", { start: string; end: string }> = {
  manha: { start: "09:00:00", end: "13:00:00" },
  tarde: { start: "14:00:00", end: "18:00:00" },
};

// Cores fixas da paleta do Google Calendar (secção 6: "eventos de
// prioridade máxima e média podem ter cores diferentes").
const COLOR_BY_PRIORITY: Record<Priority, string> = {
  maxima: "11", // Tomato (vermelho)
  media: "7", // Peacock (azul)
};

interface BookingRow {
  id: string;
  project_id: string;
  date: string;
  period: "manha" | "tarde";
  kind: "fixo" | "flexivel";
  status: "confirmado" | "realocado" | "em_conflito" | "cancelado";
}

interface ProjectRow {
  title: string;
  type: ProjectType;
  priority: Priority;
  // Campos configuráveis (ver field-definitions.ts) — "client" e
  // "location" existem por defeito (semeados na migração 0003), mas o
  // admin pode renomear/apagar/adicionar outros sem que isto precise de
  // mudar: só usamos estas duas chaves, best-effort, se existirem.
  custom_fields: Record<string, string | number | boolean | null>;
}

function eventPayload(booking: BookingRow, project: ProjectRow) {
  const times = BLOCK_TIMES[booking.period];
  const client = project.custom_fields.client;
  const location = project.custom_fields.location;
  return {
    summary: `${project.title}${typeof client === "string" && client ? ` — ${client}` : ""}`,
    description: `${PROJECT_TYPE_LABELS[project.type]} (${booking.period === "manha" ? "Manhã" : "Tarde"})`,
    location: typeof location === "string" && location ? location : undefined,
    start: { dateTime: `${booking.date}T${times.start}`, timeZone: "Europe/Lisbon" },
    end: { dateTime: `${booking.date}T${times.end}`, timeZone: "Europe/Lisbon" },
    colorId: COLOR_BY_PRIORITY[project.priority],
  };
}

/**
 * Cria ou atualiza o evento no Google Calendar correspondente a uma
 * reserva confirmada/realocada. Best-effort: se a empresa ainda não ligou o
 * Google Calendar, ou a chamada falhar, regista o erro e continua — a
 * agenda interna é sempre a fonte de verdade, a sincronização não pode
 * bloquear o motor de calendarização.
 */
export async function syncBookingToGoogleCalendar(
  admin: SupabaseClient,
  booking: BookingRow
): Promise<void> {
  try {
    if (booking.status !== "confirmado" && booking.status !== "realocado") {
      await deleteBookingFromGoogleCalendar(admin, booking);
      return;
    }

    const calendar = await getCalendarClient(admin);
    if (!calendar) return;

    const { data: project, error: projectError } = await admin
      .from("projects")
      .select("title, type, priority, custom_fields")
      .eq("id", booking.project_id)
      .single();
    if (projectError || !project) return;

    const payload = eventPayload(booking, project as ProjectRow);

    const { data: existingSync } = await admin
      .from("calendar_sync")
      .select("*")
      .eq("booking_id", booking.id)
      .maybeSingle();

    if (existingSync) {
      await calendar.events.update({
        calendarId: existingSync.google_calendar_id,
        eventId: existingSync.google_event_id,
        requestBody: payload,
      });
      await admin
        .from("calendar_sync")
        .update({ last_synced_at: new Date().toISOString() })
        .eq("id", existingSync.id);
    } else {
      const { data: created } = await calendar.events.insert({
        calendarId: "primary",
        requestBody: payload,
      });
      if (created?.id) {
        await admin.from("calendar_sync").insert({
          booking_id: booking.id,
          google_event_id: created.id,
          google_calendar_id: "primary",
        });
      }
    }
  } catch (err) {
    console.error("[google-calendar] falha ao sincronizar reserva", booking.id, err);
  }
}

/**
 * Remove o evento do Google Calendar associado a uma reserva (quando é
 * cancelada, perde o bloco por conflito, ou o projeto é apagado).
 */
export async function deleteBookingFromGoogleCalendar(
  admin: SupabaseClient,
  booking: Pick<BookingRow, "id">
): Promise<void> {
  try {
    const { data: existingSync } = await admin
      .from("calendar_sync")
      .select("*")
      .eq("booking_id", booking.id)
      .maybeSingle();
    if (!existingSync) return;

    const calendar = await getCalendarClient(admin);
    if (calendar) {
      await calendar.events
        .delete({
          calendarId: existingSync.google_calendar_id,
          eventId: existingSync.google_event_id,
        })
        .catch((err) => {
          // Evento já pode ter sido apagado manualmente no Google Calendar.
          console.warn("[google-calendar] evento já não existia", existingSync.google_event_id, err);
        });
    }

    await admin.from("calendar_sync").delete().eq("id", existingSync.id);
  } catch (err) {
    console.error("[google-calendar] falha ao apagar evento da reserva", booking.id, err);
  }
}
