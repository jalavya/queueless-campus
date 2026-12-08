import { apiError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createTokenSchema } from "@/lib/validations";

export async function GET(request: Request) {
  try {
    const ctx = await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const departmentId = searchParams.get("departmentId");

    let query = ctx.supabase
      .from("tokens")
      .select(
        `
        *,
        department:departments(id, code, name, location, arrival_grace_minutes),
        service:services(id, code, name, avg_service_minutes),
        counter:counters!tokens_counter_id_fkey(id, name, counter_number, status)
      `
      )
      .order("created_at", { ascending: false })
      .limit(100);

    if (ctx.profile.role === "student") {
      query = query.eq("student_id", ctx.userId);
    } else if (ctx.profile.role === "staff") {
      if (departmentId) {
        query = query.eq("department_id", departmentId);
      }
    } else if (departmentId) {
      query = query.eq("department_id", departmentId);
    }

    if (status) {
      query = query.eq("status", status);
    }

    const { data, error } = await query;
    if (error) throw error;

    const tokens = data ?? [];
    const activeIds = tokens
      .filter((t) => t.status === "waiting")
      .map((t) => t.id as string);

    const positions: Record<string, { position: number | null; estimated_wait_minutes: number | null }> = {};
    await Promise.all(
      activeIds.map(async (id) => {
        const { data: pos } = await ctx.supabase.rpc("get_token_position_and_eta", {
          p_token_id: id,
        });
        if (pos) {
          positions[id] = pos as { position: number | null; estimated_wait_minutes: number | null };
        }
      })
    );

    return apiSuccess({ tokens, positions });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["student", "staff", "admin"]);

    const ip = getClientIp(request.headers);
    const rate = checkRateLimit(`token-create:${ctx.userId}:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Too many token generation attempts. Please wait a minute before trying again.",
        429,
        undefined,
        { "Retry-After": String(rate.retryAfterSeconds) }
      );
    }

    const body = await request.json();
    const parsed = createTokenSchema.parse(body);

    const targetStudentId =
      parsed.student_id && ctx.profile.role !== "student" ? parsed.student_id : ctx.userId;

    const { data, error } = await ctx.supabase.rpc("create_queue_token", {
      p_student_id: targetStudentId,
      p_department_id: parsed.department_id,
      p_service_id: parsed.service_id,
      p_mode: parsed.mode,
      p_qr_token: parsed.qr_token ?? null,
      p_priority_level: parsed.priority_level ?? 0,
      p_priority_reason: parsed.priority_reason ?? null,
      p_notes: parsed.notes ?? null,
    });

    if (error) throw error;
    return apiSuccess(data, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
