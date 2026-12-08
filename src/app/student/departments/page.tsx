import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import {
  DepartmentsDirectory,
  type DirectoryDepartment,
} from "@/components/student/departments-directory";
import type { Department, QueueMetrics, Service } from "@/types/database";

async function DepartmentsDirectoryData() {
  const ctx = await requirePageAuth(["student", "admin"]);

  const [{ data: departments }, { data: services }] = await Promise.all([
    ctx.supabase
      .from("departments")
      .select("*")
      .eq("is_active", true)
      .order("name")
      .returns<Department[]>(),
    ctx.supabase
      .from("services")
      .select("*")
      .eq("is_active", true)
      .order("name")
      .returns<Service[]>(),
  ]);

  const enriched: DirectoryDepartment[] = await Promise.all(
    (departments ?? []).map(async (dept) => {
      const { data: metrics } = await ctx.supabase.rpc("get_department_queue_metrics", {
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

  return <DepartmentsDirectory departments={enriched} />;
}

export default function StudentDepartmentsPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white" />}>
      <DepartmentsDirectoryData />
    </Suspense>
  );
}
