import "server-only";
import { google } from "googleapis";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

export function createOAuthClient() {
  return new google.auth.OAuth2(
    env.googleClientId(),
    env.googleClientSecret(),
    env.googleRedirectUri()
  );
}

export const GOOGLE_CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.events"];

interface GoogleCredentialsRow {
  id: string;
  access_token: string;
  refresh_token: string | null;
  scope: string | null;
  token_type: string | null;
  expiry_date: number | null;
}

/**
 * Devolve um cliente da Calendar API autenticado com as credenciais da
 * empresa guardadas em `google_credentials`, ou `null` se ninguém ligou
 * ainda a conta Google (a integração é opcional — ver secção 6).
 * Atualiza o access_token na base de dados sempre que o SDK o refresca.
 */
export async function getCalendarClient(admin: SupabaseClient) {
  const { data, error } = await admin
    .from("google_credentials")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;

  const creds = data as GoogleCredentialsRow;
  const oauth2Client = createOAuthClient();
  oauth2Client.setCredentials({
    access_token: creds.access_token,
    refresh_token: creds.refresh_token ?? undefined,
    scope: creds.scope ?? undefined,
    token_type: creds.token_type ?? undefined,
    expiry_date: creds.expiry_date ?? undefined,
  });

  oauth2Client.on("tokens", (tokens) => {
    void admin
      .from("google_credentials")
      .update({
        access_token: tokens.access_token ?? creds.access_token,
        refresh_token: tokens.refresh_token ?? creds.refresh_token,
        expiry_date: tokens.expiry_date ?? creds.expiry_date,
      })
      .eq("id", creds.id)
      .then(() => {});
  });

  return google.calendar({ version: "v3", auth: oauth2Client });
}
