import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  allocateFreeBlocks,
  resolveFixedPlacement,
  occupiedBlockSet,
  type AllocationStrategy,
  type ExistingBooking,
  type ProjectWindow,
} from "@/lib/scheduling/engine";
import type { Block } from "@/lib/scheduling/blocks";
import type { Project } from "@/lib/types/domain";
import { syncBookingToGoogleCalendar, deleteBookingFromGoogleCalendar } from "@/lib/google-calendar/sync";

interface BookingRow {
  id: string;
  project_id: string;
  date: string;
  period: "manha" | "tarde";
  kind: "fixo" | "flexivel";
  status: "confirmado" | "realocado" | "em_conflito" | "cancelado";
}

async function fetchActiveBookings(
  admin: SupabaseClient,
  excludeProjectId?: string
): Promise<ExistingBooking[]> {
  let query = admin
    .from("bookings")
    .select("id, project_id, date, period, kind, status")
    .in("status", ["confirmado", "realocado"]);
  if (excludeProjectId) query = query.neq("project_id", excludeProjectId);
  const { data, error } = await query;
  if (error) throw error;
  return (data as BookingRow[]).map((b) => ({
    id: b.id,
    projectId: b.project_id,
    date: b.date,
    period: b.period,
    kind: b.kind,
    status: b.status,
  }));
}

async function fetchMediaProjectWindows(
  admin: SupabaseClient
): Promise<Record<string, ProjectWindow>> {
  const { data, error } = await admin
    .from("projects")
    .select("id, window_start, window_end, blocks_needed")
    .eq("priority", "media");
  if (error) throw error;

  const map: Record<string, ProjectWindow> = {};
  for (const p of data as Pick<Project, "id" | "window_start" | "window_end" | "blocks_needed">[]) {
    if (!p.window_start || !p.window_end) continue;
    map[p.id] = {
      windowStart: p.window_start,
      windowEnd: p.window_end,
      blocksNeeded: p.blocks_needed,
    };
  }
  return map;
}

export interface ScheduleResult {
  status: "agendado" | "em_conflito";
  createdBookingIds: string[];
  conflictsCreated: number;
}

/**
 * Coloca um trabalho de prioridade MÉDIA (flexível): escolhe blocos livres
 * dentro da janela do projeto. Se não houver blocos suficientes, cria as
 * reservas possíveis e assinala o resto como conflito (nunca falha em
 * silêncio — secção 3.4).
 */
export async function scheduleFlexibleProject(
  admin: SupabaseClient,
  project: Pick<Project, "id" | "window_start" | "window_end" | "blocks_needed">,
  strategy: AllocationStrategy = "earliest"
): Promise<ScheduleResult> {
  if (!project.window_start || !project.window_end) {
    throw new Error("Projeto flexível sem janela de tempo definida.");
  }

  const activeBookings = await fetchActiveBookings(admin, project.id);
  const occupied = occupiedBlockSet(activeBookings);
  const result = allocateFreeBlocks(
    project.window_start,
    project.window_end,
    project.blocks_needed,
    occupied,
    strategy
  );

  const createdBookingIds: string[] = [];

  if (result.blocks.length > 0) {
    const { data, error } = await admin
      .from("bookings")
      .insert(
        result.blocks.map((b: Block) => ({
          project_id: project.id,
          date: b.date,
          period: b.period,
          kind: "flexivel" as const,
          status: "confirmado" as const,
        }))
      )
      .select("id, project_id, date, period, kind, status");
    if (error) throw error;
    for (const row of data as BookingRow[]) {
      createdBookingIds.push(row.id);
      await syncBookingToGoogleCalendar(admin, row);
    }
  }

  let conflictsCreated = 0;
  if (result.shortfall > 0) {
    await admin.from("conflicts").insert({
      project_id: project.id,
      booking_id: null,
      reason: `Não há blocos livres suficientes na janela para agendar ${result.shortfall} bloco(s) em falta.`,
    });
    conflictsCreated = 1;
  }

  const status = result.shortfall > 0 ? "em_conflito" : "agendado";
  await admin.from("projects").update({ status }).eq("id", project.id);

  return { status, createdBookingIds, conflictsCreated };
}

export interface FixedPlacementApplyResult extends ScheduleResult {
  hardConflictBlocks: Block[];
}

/**
 * Coloca um trabalho de prioridade MÁXIMA (fixo) nos blocos escolhidos
 * manualmente, e aplica a realocação automática de trabalhos MÉDIA que
 * estejam nesses blocos (secção 3.4).
 */
export async function scheduleFixedProject(
  admin: SupabaseClient,
  projectId: string,
  blocks: Block[]
): Promise<FixedPlacementApplyResult> {
  const [activeBookings, projectWindows] = await Promise.all([
    fetchActiveBookings(admin, projectId),
    fetchMediaProjectWindows(admin),
  ]);

  const placement = resolveFixedPlacement({ projectId, blocks }, activeBookings, projectWindows);

  if (placement.hardConflicts.length > 0) {
    return {
      status: "em_conflito",
      createdBookingIds: [],
      conflictsCreated: 0,
      hardConflictBlocks: placement.hardConflicts.map((c) => c.block),
    };
  }

  const createdBookingIds: string[] = [];

  const { data: newRows, error: insertError } = await admin
    .from("bookings")
    .insert(
      blocks.map((b) => ({
        project_id: projectId,
        date: b.date,
        period: b.period,
        kind: "fixo" as const,
        status: "confirmado" as const,
      }))
    )
    .select("id, project_id, date, period, kind, status");
  if (insertError) throw insertError;
  for (const row of newRows as BookingRow[]) {
    createdBookingIds.push(row.id);
    await syncBookingToGoogleCalendar(admin, row);
  }

  let conflictsCreated = 0;

  for (const outcome of placement.reallocations) {
    for (const move of outcome.moved) {
      const { data: updated, error } = await admin
        .from("bookings")
        .update({ date: move.to.date, period: move.to.period, status: "realocado" })
        .eq("id", move.bookingId)
        .select("id, project_id, date, period, kind, status")
        .single();
      if (error) throw error;
      await syncBookingToGoogleCalendar(admin, updated as BookingRow);
    }

    for (const unresolved of outcome.unresolved) {
      const { data: updated, error } = await admin
        .from("bookings")
        .update({ status: "em_conflito" })
        .eq("id", unresolved.bookingId)
        .select("id, project_id, date, period, kind, status")
        .single();
      if (error) throw error;
      await deleteBookingFromGoogleCalendar(admin, updated as BookingRow);
    }

    if (outcome.unresolved.length > 0) {
      await admin.from("conflicts").insert({
        project_id: outcome.projectId,
        booking_id: outcome.unresolved[0].bookingId,
        reason: `Um novo trabalho de prioridade máxima ocupou ${outcome.moved.length + outcome.unresolved.length} bloco(s) deste projeto. ${outcome.moved.length} foram realocados automaticamente; ${outcome.unresolved.length} ficaram sem bloco livre na janela.`,
      });
      conflictsCreated += 1;
      await admin.from("projects").update({ status: "em_conflito" }).eq("id", outcome.projectId);
    } else if (outcome.moved.length > 0) {
      await admin.from("projects").update({ status: "agendado" }).eq("id", outcome.projectId);
    }
  }

  await admin.from("projects").update({ status: "agendado" }).eq("id", projectId);

  return {
    status: "agendado",
    createdBookingIds,
    conflictsCreated,
    hardConflictBlocks: [],
  };
}

/**
 * Cancela todas as reservas ativas de um projeto (usado antes de reagendar
 * ou ao apagar o projeto) e remove os eventos correspondentes do Google
 * Calendar.
 */
export async function cancelProjectBookings(admin: SupabaseClient, projectId: string): Promise<void> {
  const { data, error } = await admin
    .from("bookings")
    .select("id, project_id, date, period, kind, status")
    .eq("project_id", projectId)
    .in("status", ["confirmado", "realocado", "em_conflito"]);
  if (error) throw error;

  for (const row of (data as BookingRow[]) ?? []) {
    await deleteBookingFromGoogleCalendar(admin, row);
  }

  await admin
    .from("bookings")
    .update({ status: "cancelado" })
    .eq("project_id", projectId)
    .in("status", ["confirmado", "realocado", "em_conflito"]);
}

/**
 * Tenta realocar de novo as reservas em conflito de um projeto MÉDIO (por
 * exemplo depois do admin alargar a janela). Usado pelo Ecrã de Conflitos.
 */
export async function retryProjectReallocation(
  admin: SupabaseClient,
  projectId: string
): Promise<ScheduleResult> {
  const { data: project, error: projectError } = await admin
    .from("projects")
    .select("id, window_start, window_end, blocks_needed")
    .eq("id", projectId)
    .single();
  if (projectError) throw projectError;

  const { data: stuck, error: stuckError } = await admin
    .from("bookings")
    .select("id, project_id, date, period, kind, status")
    .eq("project_id", projectId)
    .eq("status", "em_conflito");
  if (stuckError) throw stuckError;

  const stuckRows = stuck as BookingRow[];
  if (stuckRows.length === 0) {
    return { status: "agendado", createdBookingIds: [], conflictsCreated: 0 };
  }

  const otherActive = await fetchActiveBookings(admin, projectId);
  const occupied = occupiedBlockSet(otherActive);
  const result = allocateFreeBlocks(
    project.window_start,
    project.window_end,
    stuckRows.length,
    occupied,
    "earliest"
  );

  for (let i = 0; i < result.blocks.length; i++) {
    const row = stuckRows[i];
    const block = result.blocks[i];
    const { data: updated, error } = await admin
      .from("bookings")
      .update({ date: block.date, period: block.period, status: "realocado" })
      .eq("id", row.id)
      .select("id, project_id, date, period, kind, status")
      .single();
    if (error) throw error;
    await syncBookingToGoogleCalendar(admin, updated as BookingRow);
  }

  const stillStuck = stuckRows.length - result.blocks.length;
  const status = stillStuck > 0 ? "em_conflito" : "agendado";

  if (stillStuck === 0) {
    await admin
      .from("conflicts")
      .update({ status: "resolvido", resolved_at: new Date().toISOString() })
      .eq("project_id", projectId)
      .eq("status", "aberto");
  }

  await admin.from("projects").update({ status }).eq("id", projectId);

  return { status, createdBookingIds: [], conflictsCreated: 0 };
}
