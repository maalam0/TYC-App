"use client";

import { createBrowserClient } from "@supabase/ssr";
import { env } from "@/lib/env";

// Cliente para Client Components. Usa a sessão do utilizador (respeita RLS).
// Usar apenas para autenticação e, no futuro, subscrições Realtime — todas
// as leituras/escritas de dados de negócio devem passar pelo backend
// (Server Actions), ver src/lib/actions/*.
export function createSupabaseBrowserClient() {
  return createBrowserClient(env.supabaseUrl(), env.supabaseAnonKey());
}
