import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

// Cliente com a service role key — ignora RLS. Nunca importar a partir de
// código que possa correr no browser (o import "server-only" garante isso
// em build). Usado pela camada em src/lib/actions/* para:
//  - correr o motor de calendarização (leituras/escritas cruzadas a vários
//    projetos que a RLS por linha não modela bem);
//  - gerir utilizadores (Admin API do Supabase Auth);
//  - ler o registo completo de um projeto antes de aplicar o filtro de
//    visibilidade de campos por role (secção 4 da especificação).
//
// A autorização (quem pode fazer o quê) é sempre verificada explicitamente
// no código do server action antes de usar este cliente — ver
// src/lib/auth/session.ts::requireRole.
export function createSupabaseAdminClient() {
  return createClient(env.supabaseUrl(), env.supabaseServiceRoleKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
