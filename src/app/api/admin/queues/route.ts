import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { grantPrioritySchema } from "@/lib/validations";

export async function GET(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId");

    let query = ctx.supabase
      .from("tokens")
      .select(
        `
        *,
        department:departments(id, code, name),
        service:services(id, code, name, avg_service_minutes),
        counter:counters!tokens_counter_id_fkey(id, name, counter_number, status),
        student:profiles!tokens_student_id_fkey(id, full_name, email, student_roll_number)
      `
      )
      .in("status", ["waiting", "called", "serving"])
      .order("priority_level", { ascending: false })
      .order("created_at", { ascending: true });

    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }

    const [{ data: tokens, error: tokErr }, { data: counters, error: cntErr }] =
      await Promise.all([
        query,
        ctx.supabase
          .from("counters")
          .select("*, department:departments(id, code, name)")
          .order("counter_number", { ascending: true }),
      ]);

    if (tokErr) throw tokErr;
    if (cntErr) throw cntErr;

    return apiSuccess({
      tokens: tokens ?? [],
      counters: counters ?? [],
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();

    if (body?.action === "sweep_expired") {
      const { data: sweptCount, error } = await ctx.supabase.rpc("sweep_expired_tokens", {
        p_department_id: body.department_id ?? null,
      });
      if (error) throw error;
      return apiSuccess({ sweptCount });
    }

    const parsed = grantPrioritySchema.parse(body);
    const { data, error } = await ctx.supabase.rpc("grant_token_priority", {
      p_actor_id: ctx.userId,
      p_token_id: parsed.token_id,
      p_priority_level: parsed.priority_level,
      p_reason: parsed.reason,
    });

    if (error) throw error;
    return apiSuccess(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
