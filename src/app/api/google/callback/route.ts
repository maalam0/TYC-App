import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { createOAuthClient } from "@/lib/google-calendar/client";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";

export async function GET(request: NextRequest) {
  const profile = await requireAdmin();

  const code = request.nextUrl.searchParams.get("code");
  if (!code) {
    return NextResponse.redirect(new URL("/admin/utilizadores?google=erro", env.appUrl()));
  }

  const oauth2Client = createOAuthClient();
  const { tokens } = await oauth2Client.getToken(code);

  const admin = createSupabaseAdminClient();
  await admin.from("google_credentials").insert({
    connected_by: profile.id,
    access_token: tokens.access_token ?? "",
    refresh_token: tokens.refresh_token,
    scope: tokens.scope,
    token_type: tokens.token_type,
    expiry_date: tokens.expiry_date,
  });

  return NextResponse.redirect(new URL("/admin/utilizadores?google=ligado", env.appUrl()));
}
