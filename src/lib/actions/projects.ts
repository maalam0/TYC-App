"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "crypto";
import { requireRole, getCurrentProfile, UnauthorizedError } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { applyFieldVisibility, getEditableCustomFields, type VisibleCustomField, type VisibleProject } from "@/lib/visibility/fields";
import { PRIORITY_BY_TYPE } from "@/lib/types/domain";
import type { Booking, FieldDefinition, Project } from "@/lib/types/domain";
import { coerceCustomFieldValues, createProjectSchema, updateProjectDetailsSchema } from "@/lib/validation/project";
import {
  cancelProjectBookings,
  scheduleFixedProject,
  scheduleFlexibleProject,
} from "@/lib/actions/scheduling-service";

export interface ActionResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

async function fetchFieldDefinitions(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<FieldDefinition[]> {
  const { data, error } = await admin.from("field_definitions").select("*").order("sort_order");
  if (error) throw error;
  return data as FieldDefinition[];
}

export async function createProject(rawInput: unknown): Promise<ActionResult<{ id: string }>> {
  const profile = await requireRole(["admin", "equipa"]);
  const parsed = createProjectSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }
  const input = parsed.data;
  const priority = PRIORITY_BY_TYPE[input.type];
  const admin = createSupabaseAdminClient();
  const id = randomUUID();
  const blocksNeeded = "blocks" in input ? input.blocks.length : input.blocks_needed;

  const fieldDefinitions = await fetchFieldDefinitions(admin);
  const { values: customFields, error: customFieldsError } = coerceCustomFieldValues(
    fieldDefinitions,
    input.custom_fields
  );
  if (customFieldsError) return { ok: false, error: customFieldsError };

  const basePayload = {
    id,
    title: input.title,
    type: input.type,
    priority,
    blocks_needed: blocksNeeded,
    visible_fields: input.visible_fields ?? {},
    custom_fields: customFields,
    created_by: profile.id,
    window_start: "window_start" in input ? input.window_start : null,
    window_end: "window_end" in input ? input.window_end : null,
  };

  const { error: insertError } = await admin.from("projects").insert(basePayload);
  if (insertError) return { ok: false, error: insertError.message };

  try {
    if (priority === "media" && "window_start" in input) {
      await scheduleFlexibleProject(
        admin,
        { id, window_start: input.window_start, window_end: input.window_end, blocks_needed: input.blocks_needed },
        input.strategy
      );
    } else if ("blocks" in input) {
      const blocks = input.blocks;
      const result = await scheduleFixedProject(admin, id, blocks);
      if (result.hardConflictBlocks.length > 0) {
        // Reverte: o pedido não pode avançar sem uma escolha manual de outra data.
        await admin.from("projects").delete().eq("id", id);
        return {
          ok: false,
          error: `Os blocos ${result.hardConflictBlocks
            .map((b) => `${b.date} (${b.period})`)
            .join(", ")} já estão ocupados por outro trabalho de prioridade máxima. Escolhe outra data.`,
        };
      }
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Erro ao agendar o projeto." };
  }

  revalidatePath("/calendario");
  revalidatePath("/projetos");
  revalidatePath("/conflitos");
  return { ok: true, data: { id } };
}

export async function updateProjectDetails(rawInput: unknown): Promise<ActionResult<null>> {
  await requireRole(["admin", "equipa"]);
  const parsed = updateProjectDetailsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }
  const { id, custom_fields, ...patch } = parsed.data;
  const admin = createSupabaseAdminClient();

  const updatePayload: Record<string, unknown> = { ...patch };

  if (custom_fields) {
    const fieldDefinitions = await fetchFieldDefinitions(admin);
    const { values: newValues, error: customFieldsError } = coerceCustomFieldValues(fieldDefinitions, custom_fields);
    if (customFieldsError) return { ok: false, error: customFieldsError };

    const { data: existing } = await admin.from("projects").select("custom_fields").eq("id", id).single();
    updatePayload.custom_fields = { ...(existing?.custom_fields ?? {}), ...newValues };
  }

  const { error } = await admin.from("projects").update(updatePayload).eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/calendario");
  revalidatePath("/projetos");
  revalidatePath(`/projetos/${id}`);
  return { ok: true, data: null };
}

/**
 * Reagenda um projeto: cancela as reservas ativas atuais e volta a correr o
 * motor de calendarização com uma nova janela (média) ou novos blocos
 * fixos (máxima).
 */
export async function rescheduleProject(
  projectId: string,
  input:
    | { window_start: string; window_end: string; blocks_needed: number; strategy?: "earliest" | "balanced" }
    | { blocks: { date: string; period: "manha" | "tarde" }[] }
): Promise<ActionResult<null>> {
  await requireRole(["admin", "equipa"]);
  const admin = createSupabaseAdminClient();

  const { data: project, error } = await admin
    .from("projects")
    .select("id, priority")
    .eq("id", projectId)
    .single();
  if (error || !project) return { ok: false, error: "Projeto não encontrado." };

  await cancelProjectBookings(admin, projectId);

  try {
    if (project.priority === "media" && "window_start" in input) {
      await admin
        .from("projects")
        .update({
          window_start: input.window_start,
          window_end: input.window_end,
          blocks_needed: input.blocks_needed,
        })
        .eq("id", projectId);
      await scheduleFlexibleProject(
        admin,
        {
          id: projectId,
          window_start: input.window_start,
          window_end: input.window_end,
          blocks_needed: input.blocks_needed,
        },
        input.strategy ?? "earliest"
      );
    } else if (project.priority === "maxima" && "blocks" in input) {
      const result = await scheduleFixedProject(admin, projectId, input.blocks);
      if (result.hardConflictBlocks.length > 0) {
        return {
          ok: false,
          error: `Os blocos ${result.hardConflictBlocks
            .map((b) => `${b.date} (${b.period})`)
            .join(", ")} já estão ocupados por outro trabalho de prioridade máxima.`,
        };
      }
    } else {
      return { ok: false, error: "Dados de reagendamento incompatíveis com o tipo do projeto." };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Erro ao reagendar." };
  }

  revalidatePath("/calendario");
  revalidatePath("/projetos");
  revalidatePath(`/projetos/${projectId}`);
  revalidatePath("/conflitos");
  return { ok: true, data: null };
}

export async function deleteProject(projectId: string): Promise<ActionResult<null>> {
  await requireRole(["admin", "equipa"]);
  const admin = createSupabaseAdminClient();
  await cancelProjectBookings(admin, projectId);
  const { error } = await admin.from("projects").delete().eq("id", projectId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/calendario");
  revalidatePath("/projetos");
  revalidatePath("/conflitos");
  return { ok: true, data: null };
}

/**
 * Lista de projetos visível para o utilizador atual, já filtrada por role
 * (externo só vê os seus) e com os campos sensíveis ocultados.
 */
export async function listProjects(): Promise<VisibleProject[]> {
  const profile = await getCurrentProfile();
  if (!profile) throw new UnauthorizedError();

  const admin = createSupabaseAdminClient();
  let query = admin.from("projects").select("*").order("created_at", { ascending: false });

  if (profile.role === "externo") {
    const { data: collabRows } = await admin
      .from("project_collaborators")
      .select("project_id")
      .eq("user_id", profile.id);
    const ids = (collabRows ?? []).map((r) => r.project_id);
    if (ids.length === 0) return [];
    query = query.in("id", ids);
  }

  const [{ data, error }, fieldDefinitions] = await Promise.all([query, fetchFieldDefinitions(admin)]);
  if (error) throw error;

  return (data as Project[]).map((p) => applyFieldVisibility(p, profile.role, fieldDefinitions));
}

export interface ProjectDetail {
  project: VisibleProject;
  bookings: Booking[];
  attachmentsVisible: boolean;
  collaboratorIds: string[];
  /** Campos configuráveis que o utilizador atual pode editar (inclui os ainda por preencher). */
  editableCustomFields: VisibleCustomField[];
}

export async function getProjectDetail(projectId: string): Promise<ProjectDetail | null> {
  const profile = await getCurrentProfile();
  if (!profile) throw new UnauthorizedError();

  const admin = createSupabaseAdminClient();
  const { data: project, error } = await admin
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .single();
  if (error || !project) return null;

  if (profile.role === "externo") {
    const { data: collab } = await admin
      .from("project_collaborators")
      .select("project_id")
      .eq("project_id", projectId)
      .eq("user_id", profile.id)
      .maybeSingle();
    if (!collab) return null;
  }

  const { data: bookings } = await admin
    .from("bookings")
    .select("*")
    .eq("project_id", projectId)
    .neq("status", "cancelado")
    .order("date", { ascending: true });

  const { data: collaborators } = await admin
    .from("project_collaborators")
    .select("user_id")
    .eq("project_id", projectId);

  const fieldDefinitions = await fetchFieldDefinitions(admin);
  const visible = applyFieldVisibility(project as Project, profile.role, fieldDefinitions);
  const editableCustomFields = getEditableCustomFields(project as Project, profile.role, fieldDefinitions);

  return {
    project: visible,
    bookings: (bookings as Booking[]) ?? [],
    attachmentsVisible: !visible.hiddenSystemFields.includes("attachments"),
    collaboratorIds: (collaborators ?? []).map((c) => c.user_id),
    editableCustomFields,
  };
}

export async function setProjectCollaborators(
  projectId: string,
  userIds: string[]
): Promise<ActionResult<null>> {
  await requireRole(["admin", "equipa"]);
  const admin = createSupabaseAdminClient();
  await admin.from("project_collaborators").delete().eq("project_id", projectId);
  if (userIds.length > 0) {
    await admin
      .from("project_collaborators")
      .insert(userIds.map((user_id) => ({ project_id: projectId, user_id })));
  }
  revalidatePath(`/projetos/${projectId}`);
  return { ok: true, data: null };
}
