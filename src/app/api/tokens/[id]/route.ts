import { apiError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth, verifyStaffDepartmentAccess } from "@/lib/auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiAuth();
    const { id } = await context.params;

    const { data: token, error } = await ctx.supabase
      .from("tokens")
      .select(
        `
        *,
        department:departments(id, code, name, location, arrival_grace_minutes),
        service:services(id, code, name, avg_service_minutes),
        counter:counters!tokens_counter_id_fkey(id, name, counter_number, status),
        student:profiles!tokens_student_id_fkey(id, full_name, email, student_roll_number)
      `
      )
      .eq("id", id)
      .single();

    if (error || !token) {
      return apiError("NOT_FOUND", "Token not found", 404);
    }

    if (ctx.profile.role === "student" && token.student_id !== ctx.userId) {
      return apiError("FORBIDDEN", "Access denied", 403);
    }
    if (ctx.profile.role === "staff") {
      await verifyStaffDepartmentAccess(ctx, token.department_id);
    }

    const [{ data: posEta }, { data: events }] = await Promise.all([
      ctx.supabase.rpc("get_token_position_and_eta", { p_token_id: id }),
      ctx.supabase
        .from("token_events")
        .select("*")
        .eq("token_id", id)
        .order("created_at", { ascending: true }),
    ]);

    return apiSuccess({
      token,
      positionEta: posEta ?? { position: null, estimated_wait_minutes: null },
      events: events ?? [],
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
