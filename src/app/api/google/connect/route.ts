import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { createOAuthClient, GOOGLE_CALENDAR_SCOPES } from "@/lib/google-calendar/client";

// Inicia o fluxo OAuth2 que liga a conta Google Calendar da empresa
// (secção 6). Só o admin pode ligar/desligar a integração.
export async function GET() {
  await requireAdmin();

  const oauth2Client = createOAuthClient();
  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_CALENDAR_SCOPES,
  });

  return NextResponse.redirect(url);
}
