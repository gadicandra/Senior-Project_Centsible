import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin, safeNext } from "@/server/auth/origin";
import { createClient } from "@/server/supabase/server";

// Tautan dari email (konfirmasi pendaftaran & atur ulang kata sandi).
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  // Origin dari X-Forwarded-Host/Proto: di balik reverse proxy (Caddy di VM) URL request berisi alamat bind server (0.0.0.0:3000).
  const origin = await requestOrigin();
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(searchParams.get("next"));

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }
  return NextResponse.redirect(new URL("/login?error=link", origin));
}
