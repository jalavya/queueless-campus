import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import type { Department, QueueToken } from "@/types/database";

export async function GET(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);

    const today = new Date().toISOString().slice(0, 10);
    const defaultFrom = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const fromDate = searchParams.get("from") || defaultFrom;
    const toDate = searchParams.get("to") || today;
    const departmentId = searchParams.get("departmentId") || null;

    let tokenQuery = ctx.supabase
      .from("tokens")
      .select("*")
      .gte("token_date", fromDate)
      .lte("token_date", toDate)
      .order("created_at", { ascending: true });

    if (departmentId) {
      tokenQuery = tokenQuery.eq("department_id", departmentId);
    }

    const [
      { data: departments, error: deptErr },
      { data: counters, error: cntErr },
      { data: tokens, error: tokErr },
    ] = await Promise.all([
      ctx.supabase.from("departments").select("*").order("name").returns<Department[]>(),
      ctx.supabase.from("counters").select("id, department_id, status"),
      tokenQuery.returns<QueueToken[]>(),
    ]);

    if (deptErr) throw deptErr;
    if (cntErr) throw cntErr;
    if (tokErr) throw tokErr;

    const rows = tokens ?? [];
    const deptList = departments ?? [];
    const todayTokens = rows.filter((t) => t.token_date === today);

    const completedTokens = rows.filter((t) => t.status === "completed");
    const cancelledTokens = rows.filter((t) => t.status === "cancelled");
    const noShowTokens = rows.filter((t) => t.status === "skipped" || t.status === "expired");

    // Real average waiting time (from created_at to called_at or serving_started_at)
    const waitDurations = rows
      .filter((t) => t.called_at)
      .map((t) => (new Date(t.called_at!).getTime() - new Date(t.created_at).getTime()) / 60000)
      .filter((m) => m >= 0 && m <= 600);

    const avgWaitMinutes =
      waitDurations.length > 0
        ? Number((waitDurations.reduce((a, b) => a + b, 0) / waitDurations.length).toFixed(1))
        : 0;

    // Real average service duration
    const serviceDurations = completedTokens
      .filter((t) => t.serving_started_at && t.completed_at)
      .map(
        (t) =>
          (new Date(t.completed_at!).getTime() - new Date(t.serving_started_at!).getTime()) / 60000
      )
      .filter((m) => m > 0 && m <= 240);

    const avgServiceMinutes =
      serviceDurations.length > 0
        ? Number((serviceDurations.reduce((a, b) => a + b, 0) / serviceDurations.length).toFixed(1))
        : 0;

    // Department-wise traffic
    const departmentTraffic = deptList.map((dept) => {
      const deptTokens = rows.filter((t) => t.department_id === dept.id);
      return {
        departmentId: dept.id,
        code: dept.code,
        name: dept.name,
        total: deptTokens.length,
        completed: deptTokens.filter((t) => t.status === "completed").length,
        waiting: deptTokens.filter((t) => t.status === "waiting").length,
        cancelledOrNoShow: deptTokens.filter((t) =>
          ["cancelled", "skipped", "expired"].includes(t.status)
        ).length,
      };
    });

    // Peak hours breakdown (08:00 - 19:00 + all hours present)
    const hourBuckets = new Map<number, number>();
    for (let h = 8; h <= 19; h++) hourBuckets.set(h, 0);
    for (const token of rows) {
      const hour = new Date(token.created_at).getHours();
      hourBuckets.set(hour, (hourBuckets.get(hour) ?? 0) + 1);
    }
    const peakHours = Array.from(hourBuckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([hour, count]) => ({
        hour: `${String(hour).padStart(2, "0")}:00`,
        tokens: count,
      }));

    // Daily trend
    const dailyMap = new Map<string, { date: string; total: number; completed: number }>();
    for (const token of rows) {
      const entry = dailyMap.get(token.token_date) ?? {
        date: token.token_date,
        total: 0,
        completed: 0,
      };
      entry.total += 1;
      if (token.status === "completed") entry.completed += 1;
      dailyMap.set(token.token_date, entry);
    }

    const totalCount = rows.length;
    const cancellationRate =
      totalCount > 0 ? Number(((cancelledTokens.length / totalCount) * 100).toFixed(1)) : 0;
    const noShowRate =
      totalCount > 0 ? Number(((noShowTokens.length / totalCount) * 100).toFixed(1)) : 0;

    return apiSuccess({
      filters: { from: fromDate, to: toDate, departmentId },
      summary: {
        totalDepartments: deptList.filter((d) => d.is_active).length,
        activeCounters: (counters ?? []).filter((c) => c.status === "active").length,
        totalCounters: (counters ?? []).length,
        tokensToday: todayTokens.length,
        totalTokensInRange: totalCount,
        completedTokens: completedTokens.length,
        avgWaitMinutes,
        avgServiceMinutes,
        cancellationRate,
        noShowRate,
        remoteCount: rows.filter((t) => t.mode === "remote").length,
        onsiteCount: rows.filter((t) => t.mode === "onsite").length,
      },
      departmentTraffic,
      peakHours,
      dailyTrend: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
