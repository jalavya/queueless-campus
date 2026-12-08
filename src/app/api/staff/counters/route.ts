import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth, verifyStaffCounterAccess } from "@/lib/auth";
import { counterStatusSchema } from "@/lib/validations";

export async function GET() {
  try {
    const ctx = await requireApiAuth(["staff", "admin"]);

    let counterQuery = ctx.supabase
      .from("counters")
      .select(
        `
        *,
        department:departments(id, code, name, location, arrival_grace_minutes),
        current_token:tokens!fk_counters_current_token(
          *,
          service:services(id, code, name, avg_service_minutes),
          student:profiles!tokens_student_id_fkey(id, full_name, email, student_roll_number)
        )
      `
      )
      .order("counter_number", { ascending: true });

    let assignedCounterIds: string[] = [];
    if (ctx.profile.role === "staff") {
      const { data: assignments, error: assignErr } = await ctx.supabase
        .from("counter_staff")
        .select("counter_id")
        .eq("staff_id", ctx.userId);

      if (assignErr) throw assignErr;
      assignedCounterIds = (assignments ?? []).map((a) => a.counter_id as string);

      if (assignedCounterIds.length === 0) {
        return apiSuccess({
          counters: [],
          waitingQueue: [],
          calledTokens: [],
          completedTodayCount: 0,
          recentHistory: [],
        });
      }
      counterQuery = counterQuery.in("id", assignedCounterIds);
    }

    const { data: counters, error: counterErr } = await counterQuery;
    if (counterErr) throw counterErr;

    const deptIds = Array.from(
      new Set((counters ?? []).map((c) => c.department_id as string))
    );

    if (deptIds.length === 0) {
      return apiSuccess({
        counters: [],
        waitingQueue: [],
        calledTokens: [],
        completedTodayCount: 0,
        recentHistory: [],
      });
    }

    const todayIso = new Date().toISOString().slice(0, 10);

    const [{ data: activeTokens, error: activeErr }, { data: historyTokens, error: histErr }] =
      await Promise.all([
        ctx.supabase
          .from("tokens")
          .select(
            `
            *,
            department:departments(id, code, name),
            service:services(id, code, name, avg_service_minutes),
            student:profiles!tokens_student_id_fkey(id, full_name, email, student_roll_number),
            counter:counters!tokens_counter_id_fkey(id, name, counter_number)
          `
          )
          .in("department_id", deptIds)
          .in("status", ["waiting", "called", "serving"])
          .order("priority_level", { ascending: false })
          .order("created_at", { ascending: true })
          .order("sequence_number", { ascending: true }),
        ctx.supabase
          .from("tokens")
          .select(
            `
            *,
            department:departments(id, code, name),
            service:services(id, code, name),
            student:profiles!tokens_student_id_fkey(id, full_name, email, student_roll_number),
            counter:counters!tokens_counter_id_fkey(id, name, counter_number)
          `
          )
          .in("department_id", deptIds)
          .in("status", ["completed", "skipped", "cancelled", "expired"])
          .order("updated_at", { ascending: false })
          .limit(50),
      ]);

    if (activeErr) throw activeErr;
    if (histErr) throw histErr;

    const waitingQueue = (activeTokens ?? []).filter((t) => t.status === "waiting");
    const calledTokens = (activeTokens ?? []).filter((t) => t.status === "called");
    const completedTodayCount = (historyTokens ?? []).filter(
      (t) => t.status === "completed" && t.token_date === todayIso
    ).length;

    return apiSuccess({
      counters: counters ?? [],
      waitingQueue,
      calledTokens,
      completedTodayCount,
      recentHistory: historyTokens ?? [],
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth(["staff", "admin"]);
    const body = await request.json();
    const { counter_id, status } = counterStatusSchema.parse(body);

    await verifyStaffCounterAccess(ctx, counter_id);

    const { data, error } = await ctx.supabase.rpc("toggle_counter_status", {
      p_actor_id: ctx.userId,
      p_counter_id: counter_id,
      p_status: status,
    });

    if (error) throw error;
    return apiSuccess(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
