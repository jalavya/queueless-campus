import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppError } from "@/lib/api-response";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/types/database";

export interface AuthContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string;
  profile: Profile;
}

type AuthLookupResult =
  | { status: "unauthenticated" }
  | { status: "profile_error"; message: string }
  | { status: "inactive" }
  | { status: "ok"; ctx: AuthContext };

async function lookupAuthContext(): Promise<AuthLookupResult> {
  if (!isSupabaseConfigured()) {
    return { status: "unauthenticated" };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { status: "unauthenticated" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (profileError || !profile) {
    return {
      status: "profile_error",
      message: profileError?.message ?? "Profile record not found for authenticated user.",
    };
  }

  if (!profile.is_active) {
    return { status: "inactive" };
  }

  return {
    status: "ok",
    ctx: {
      supabase,
      userId: user.id,
      email: user.email ?? profile.email,
      profile,
    },
  };
}

export async function getOptionalAuthContext(): Promise<AuthContext | null> {
  const result = await lookupAuthContext();
  return result.status === "ok" ? result.ctx : null;
}

export async function requirePageAuth(allowedRoles?: UserRole[]): Promise<AuthContext> {
  await connection();
  if (!isSupabaseConfigured()) {
    redirect("/setup");
  }

  const result = await lookupAuthContext();
  if (result.status === "unauthenticated") {
    redirect("/login");
  }
  if (result.status === "inactive") {
    redirect("/login?error=inactive");
  }
  if (result.status === "profile_error") {
    redirect(`/setup?issue=profile&detail=${encodeURIComponent(result.message)}`);
  }

  const { ctx } = result;
  if (allowedRoles && !allowedRoles.includes(ctx.profile.role)) {
    redirect(getHomePathForRole(ctx.profile.role));
  }

  return ctx;
}

export async function requireApiAuth(allowedRoles?: UserRole[]): Promise<AuthContext> {
  if (!isSupabaseConfigured()) {
    throw new AppError("SUPABASE_UNCONFIGURED", "Supabase backend is not configured.", 503);
  }

  const ctx = await getOptionalAuthContext();
  if (!ctx) {
    throw new AppError("UNAUTHORIZED", "Authentication required.", 401);
  }

  if (allowedRoles && !allowedRoles.includes(ctx.profile.role)) {
    throw new AppError("FORBIDDEN", "You do not have permission to perform this action.", 403);
  }

  return ctx;
}

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "staff":
      return "/staff";
    default:
      return "/student";
  }
}

export async function verifyStaffCounterAccess(
  ctx: AuthContext,
  counterId: string
): Promise<void> {
  if (ctx.profile.role === "admin") return;

  const { data } = await ctx.supabase
    .from("counter_staff")
    .select("id")
    .eq("counter_id", counterId)
    .eq("staff_id", ctx.userId)
    .maybeSingle();

  if (!data) {
    throw new AppError("FORBIDDEN", "You are not assigned to this counter.", 403);
  }
}

export async function verifyStaffDepartmentAccess(
  ctx: AuthContext,
  departmentId: string
): Promise<void> {
  if (ctx.profile.role === "admin") return;
  if (ctx.profile.role === "staff" && ctx.profile.department_id === departmentId) return;

  const { data } = await ctx.supabase
    .from("counter_staff")
    .select("id, counters!inner(department_id)")
    .eq("staff_id", ctx.userId)
    .eq("counters.department_id", departmentId)
    .limit(1);

  if (!data || data.length === 0) {
    throw new AppError("FORBIDDEN", "You are not assigned to this department.", 403);
  }
}
