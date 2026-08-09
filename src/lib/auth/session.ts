import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { Profile, Role } from "@/lib/types/domain";

export class UnauthorizedError extends Error {
  constructor(message = "Não autenticado.") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(message = "Sem permissão para esta ação.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * Devolve o perfil (com role) do utilizador autenticado na sessão atual, ou
 * `null` se não houver sessão. Lê o perfil com o cliente admin porque a
 * própria policy de RLS de `profiles` depende de `auth.role()`, o que já é
 * verdade aqui — mas usamos admin para evitar uma segunda ida à base de
 * dados no caso comum (auth + perfil de uma vez).
 */
export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (error || !data) return null;
  return data as Profile;
}

/**
 * Garante que existe uma sessão e que o perfil tem uma das roles permitidas.
 * Lança um erro (nunca falha em silêncio) — é a verificação de autorização
 * "ao nível do backend" pedida na secção 8 da especificação, independente
 * do que a interface esconde ou mostra.
 */
export async function requireRole(allowed: Role[]): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) throw new UnauthorizedError();
  if (!allowed.includes(profile.role)) {
    throw new ForbiddenError(
      `Ação restrita a: ${allowed.join(", ")}. Role atual: ${profile.role}.`
    );
  }
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  return requireRole(["admin"]);
}
