import { apiError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Department, QueueMetrics, Service } from "@/types/database";

export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return apiError("SUPABASE_UNCONFIGURED", "Supabase is not configured.", 503);
    }

    const supabase = await createClient();
    const { data: departments, error: deptErr } = await supabase
      .from("departments")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .returns<Department[]>();

    if (deptErr) throw deptErr;

    const { data: services, error: svcErr } = await supabase
      .from("services")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true })
      .returns<Service[]>();

    if (svcErr) throw svcErr;

    const enriched = await Promise.all(
      (departments ?? []).map(async (dept) => {
        const { data: metrics } = await supabase.rpc("get_department_queue_metrics", {
          p_department_id: dept.id,
        });
        return {
          ...dept,
          services: (services ?? []).filter((s) => s.department_id === dept.id),
          metrics: (metrics as QueueMetrics | null) ?? {
            waiting_count: 0,
            called_count: 0,
            serving_count: 0,
            active_counters: 0,
            avg_service_minutes: 8,
            estimated_wait_minutes: 0,
          },
        };
      })
    );

    return apiSuccess({ departments: enriched });
  } catch (err) {
    return handleRouteError(err);
  }
}
