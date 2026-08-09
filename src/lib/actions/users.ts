"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Profile, Role } from "@/lib/types/domain";
import type { ActionResult } from "@/lib/actions/projects";

export async function listUsers(): Promise<Profile[]> {
  await requireRole(["admin", "equipa"]);
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("profiles").select("*").order("name");
  if (error) throw error;
  return data as Profile[];
}

/**
 * Cria um novo utilizador (Gestão de utilizadores, secção 7). Usa a Admin
 * API do Supabase Auth para criar a conta; o trigger `handle_new_user`
 * cria automaticamente a linha em `profiles` com a role escolhida.
 */
export async function createUser(input: {
  name: string;
  email: string;
  role: Role;
  password: string;
}): Promise<ActionResult<{ id: string }>> {
  await requireAdmin();
  const admin = createSupabaseAdminClient();

  const { data, error } = await admin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { name: input.name, role: input.role },
  });
  if (error || !data.user) return { ok: false, error: error?.message ?? "Erro ao criar utilizador." };

  revalidatePath("/admin/utilizadores");
  return { ok: true, data: { id: data.user.id } };
}

export async function updateUserRole(userId: string, role: Role): Promise<ActionResult<null>> {
  await requireAdmin();
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("profiles").update({ role }).eq("id", userId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin/utilizadores");
  return { ok: true, data: null };
}

export async function deleteUser(userId: string): Promise<ActionResult<null>> {
  const profile = await requireAdmin();
  if (profile.id === userId) {
    return { ok: false, error: "Não podes remover a tua própria conta." };
  }
  const admin = createSupabaseAdminClient();
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/admin/utilizadores");
  return { ok: true, data: null };
}

export async function isGoogleCalendarConnected(): Promise<boolean> {
  await requireAdmin();
  const admin = createSupabaseAdminClient();
  const { count } = await admin
    .from("google_credentials")
    .select("id", { count: "exact", head: true });
  return (count ?? 0) > 0;
}

export async function disconnectGoogleCalendar(): Promise<ActionResult<null>> {
  await requireAdmin();
  const admin = createSupabaseAdminClient();
  await admin.from("google_credentials").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  revalidatePath("/admin/utilizadores");
  return { ok: true, data: null };
}
