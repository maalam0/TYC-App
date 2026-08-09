"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { retryProjectReallocation } from "@/lib/actions/scheduling-service";
import type { Conflict, Project } from "@/lib/types/domain";
import type { ActionResult } from "@/lib/actions/projects";

export interface ConflictWithProject extends Conflict {
  project: Pick<Project, "id" | "title" | "type" | "priority" | "window_start" | "window_end" | "status">;
}

/**
 * Ecrã de conflitos (secção 7): realocações que precisam de decisão do
 * admin. Visível a admin e equipa, mas só o admin pode agir.
 */
export async function listOpenConflicts(): Promise<ConflictWithProject[]> {
  await requireRole(["admin", "equipa"]);
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("conflicts")
    .select("*, project:projects(id, title, type, priority, window_start, window_end, status)")
    .eq("status", "aberto")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data as unknown as ConflictWithProject[];
}

/**
 * Alarga a janela de um projeto médio e tenta imediatamente realocar as
 * reservas em conflito dentro da nova janela.
 */
export async function extendWindowAndRetry(
  conflictId: string,
  newWindowEnd: string
): Promise<ActionResult<null>> {
  await requireRole(["admin"]);
  const admin = createSupabaseAdminClient();

  const { data: conflict, error } = await admin
    .from("conflicts")
    .select("project_id")
    .eq("id", conflictId)
    .single();
  if (error || !conflict) return { ok: false, error: "Conflito não encontrado." };

  await admin.from("projects").update({ window_end: newWindowEnd }).eq("id", conflict.project_id);
  const result = await retryProjectReallocation(admin, conflict.project_id);

  revalidatePath("/conflitos");
  revalidatePath("/calendario");
  revalidatePath(`/projetos/${conflict.project_id}`);

  if (result.status === "em_conflito") {
    return { ok: false, error: "Ainda não há blocos livres suficientes mesmo com a janela alargada." };
  }
  return { ok: true, data: null };
}

/** Tenta realocar de novo sem alterar a janela (ex.: outro trabalho libertou espaço entretanto). */
export async function retryConflict(conflictId: string): Promise<ActionResult<null>> {
  await requireRole(["admin"]);
  const admin = createSupabaseAdminClient();

  const { data: conflict, error } = await admin
    .from("conflicts")
    .select("project_id")
    .eq("id", conflictId)
    .single();
  if (error || !conflict) return { ok: false, error: "Conflito não encontrado." };

  const result = await retryProjectReallocation(admin, conflict.project_id);

  revalidatePath("/conflitos");
  revalidatePath("/calendario");

  if (result.status === "em_conflito") {
    return { ok: false, error: "Continua sem blocos livres suficientes na janela." };
  }
  return { ok: true, data: null };
}

/**
 * Marca o conflito como resolvido manualmente (ex.: decidiu-se trabalhar um
 * dia extra fora do sistema, ou o cliente aceitou adiar). Não move reservas.
 */
export async function dismissConflict(conflictId: string, note?: string): Promise<ActionResult<null>> {
  const profile = await requireRole(["admin"]);
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("conflicts")
    .update({
      status: "resolvido",
      resolved_at: new Date().toISOString(),
      resolved_by: profile.id,
      ...(note ? { reason: note } : {}),
    })
    .eq("id", conflictId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/conflitos");
  return { ok: true, data: null };
}
