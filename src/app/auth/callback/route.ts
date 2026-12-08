import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getHomePathForRole } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import type { UserRole } from "@/types/database";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL("/setup", origin));
  }

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user) {
      if (next && next.startsWith("/") && !next.startsWith("//")) {
        return NextResponse.redirect(new URL(next, origin));
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle<{ role: UserRole }>();

      const dest = getHomePathForRole(profile?.role ?? "student");
      return NextResponse.redirect(new URL(dest, origin));
    }
  }

  return NextResponse.redirect(new URL("/login?error=verification_failed", origin));
}
