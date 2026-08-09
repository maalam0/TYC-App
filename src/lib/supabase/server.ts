import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

// Cliente para Server Components / Server Actions ligado à sessão do
// utilizador autenticado (respeita RLS). Usar para tudo o que só precisa de
// saber "quem está autenticado", incluindo o helper de sessão em
// src/lib/auth/session.ts.
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(env.supabaseUrl(), env.supabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // chamado a partir de um Server Component sem permissão de escrita
          // de cookies — o middleware trata do refresh da sessão.
        }
      },
    },
  });
}
