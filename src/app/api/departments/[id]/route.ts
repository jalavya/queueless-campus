import { apiError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Counter, Department, QueueMetrics, Service } from "@/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!isSupabaseConfigured()) {
      return apiError("SUPABASE_UNCONFIGURED", "Supabase is not configured.", 503);
    }

    const { id } = await context.params;
    const supabase = await createClient();

    const { data: dept, error } = await supabase
      .from("departments")
      .select("*")
      .eq("id", id)
      .single<Department>();

    if (error || !dept) {
      return apiError("NOT_FOUND", "Department not found", 404);
    }

    const [{ data: services }, { data: counters }, { data: metrics }] = await Promise.all([
      supabase
        .from("services")
        .select("*")
        .eq("department_id", id)
        .eq("is_active", true)
        .order("name", { ascending: true })
        .returns<Service[]>(),
      supabase
        .from("counters")
        .select("id, department_id, name, counter_number, status, is_priority_counter")
        .eq("department_id", id)
        .order("counter_number", { ascending: true })
        .returns<Partial<Counter>[]>(),
      supabase.rpc("get_department_queue_metrics", { p_department_id: id }),
    ]);

    return apiSuccess({
      department: dept,
      services: services ?? [],
      counters: counters ?? [],
      metrics: (metrics as QueueMetrics | null) ?? null,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
