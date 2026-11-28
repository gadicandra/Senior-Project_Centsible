import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin, safeNext } from "@/server/auth/origin";
import { createClient } from "@/server/supabase/server";

// Kembalian OAuth (Google): tukar `code` PKCE menjadi sesi.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  // Origin dari X-Forwarded-Host/Proto: di balik reverse proxy (Caddy di VM) URL request berisi alamat bind server (0.0.0.0:3000).
  const origin = await requestOrigin();
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  return NextResponse.redirect(new URL("/login?error=oauth", origin));
}
