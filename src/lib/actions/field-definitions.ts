"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireRole, UnauthorizedError, getCurrentProfile } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { FIELD_TYPES, PROJECT_TYPES, ROLES, type FieldDefinition } from "@/lib/types/domain";
import type { ActionResult } from "@/lib/actions/projects";

export async function listFieldDefinitions(): Promise<FieldDefinition[]> {
  const profile = await getCurrentProfile();
  if (!profile) throw new UnauthorizedError();
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("field_definitions").select("*").order("sort_order");
  if (error) throw error;
  return data as FieldDefinition[];
}

const DIACRITICS_REGEX = new RegExp("[\\u0300-\\u036f]", "g");

function slugify(label: string): string {
  const withoutAccents = label.normalize("NFD").replace(DIACRITICS_REGEX, "");
  const slug = withoutAccents
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug || "campo";
}

const fieldDefinitionSchema = z.object({
  label: z.string().trim().min(1, "O nome do campo é obrigatório."),
  field_type: z.enum(FIELD_TYPES),
  options: z.array(z.string().trim().min(1)).default([]),
  applicable_types: z.array(z.enum(PROJECT_TYPES)).default([]),
  default_visible_roles: z.array(z.enum(ROLES)).default(["admin"]),
});

export async function createFieldDefinition(rawInput: unknown): Promise<ActionResult<{ id: string }>> {
  await requireAdmin();
  const parsed = fieldDefinitionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }
  const input = parsed.data;
  if (input.field_type === "select" && input.options.length === 0) {
    return { ok: false, error: "Define pelo menos uma opção para um campo de lista." };
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin.from("field_definitions").select("key");
  const usedKeys = new Set((existing ?? []).map((r) => r.key as string));
  let key = slugify(input.label);
  let suffix = 2;
  while (usedKeys.has(key)) {
    key = `${slugify(input.label)}_${suffix}`;
    suffix += 1;
  }

  const { data: maxSort } = await admin
    .from("field_definitions")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await admin
    .from("field_definitions")
    .insert({
      key,
      label: input.label,
      field_type: input.field_type,
      options: input.field_type === "select" ? input.options : [],
      applicable_types: input.applicable_types,
      default_visible_roles: input.default_visible_roles,
      sort_order: (maxSort?.sort_order ?? 0) + 10,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin/campos");
  revalidatePath("/projetos");
  return { ok: true, data: { id: data.id } };
}

const updateFieldDefinitionSchema = fieldDefinitionSchema.extend({ id: z.string().uuid() });

export async function updateFieldDefinition(rawInput: unknown): Promise<ActionResult<null>> {
  await requireAdmin();
  const parsed = updateFieldDefinitionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join(" ") };
  }
  const { id, ...input } = parsed.data;
  if (input.field_type === "select" && input.options.length === 0) {
    return { ok: false, error: "Define pelo menos uma opção para um campo de lista." };
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("field_definitions")
    .update({
      label: input.label,
      field_type: input.field_type,
      options: input.field_type === "select" ? input.options : [],
      applicable_types: input.applicable_types,
      default_visible_roles: input.default_visible_roles,
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin/campos");
  revalidatePath("/projetos");
  return { ok: true, data: null };
}

export async function deleteFieldDefinition(id: string): Promise<ActionResult<null>> {
  await requireAdmin();
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("field_definitions").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin/campos");
  revalidatePath("/projetos");
  return { ok: true, data: null };
}

/** Troca a ordem entre um campo e o seu vizinho (usado pelos botões subir/descer). */
export async function moveFieldDefinition(id: string, direction: "up" | "down"): Promise<ActionResult<null>> {
  await requireRole(["admin"]);
  const admin = createSupabaseAdminClient();
  const { data: all, error } = await admin.from("field_definitions").select("id, sort_order").order("sort_order");
  if (error || !all) return { ok: false, error: error?.message ?? "Erro ao mover campo." };

  const index = all.findIndex((f) => f.id === id);
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || swapWith < 0 || swapWith >= all.length) return { ok: true, data: null };

  const a = all[index];
  const b = all[swapWith];
  await admin.from("field_definitions").update({ sort_order: b.sort_order }).eq("id", a.id);
  await admin.from("field_definitions").update({ sort_order: a.sort_order }).eq("id", b.id);

  revalidatePath("/admin/campos");
  return { ok: true, data: null };
}
