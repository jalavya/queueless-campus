import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import { StudentDashboardClient } from "@/components/student/student-dashboard-client";
import type {
  Department,
  Notification,
  QueueMetrics,
  TokenWithRelations,
} from "@/types/database";

async function StudentDashboardData() {
  const ctx = await requirePageAuth(["student", "admin"]);

  const [{ data: tokens }, { data: departments }, { data: notifications }] = await Promise.all([
    ctx.supabase
      .from("tokens")
      .select(
        `
        *,
        department:departments(id, code, name, location, arrival_grace_minutes),
        service:services(id, code, name, avg_service_minutes),
        counter:counters!tokens_counter_id_fkey(id, name, counter_number, status)
      `
      )
      .eq("student_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(30)
      .returns<TokenWithRelations[]>(),
    ctx.supabase
      .from("departments")
      .select("*")
      .eq("is_active", true)
      .order("name")
      .returns<Department[]>(),
    ctx.supabase
      .from("notifications")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(5)
      .returns<Notification[]>(),
  ]);

  const allTokens = tokens ?? [];
  const activeTokens = allTokens.filter((t) =>
    ["waiting", "called", "serving"].includes(t.status)
  );
  const recentCompleted = allTokens.filter((t) => t.status === "completed").slice(0, 5);

  const positions: Record<
    string,
    { position: number | null; estimated_wait_minutes: number | null }
  > = {};
  await Promise.all(
    activeTokens
      .filter((t) => t.status === "waiting")
      .map(async (t) => {
        const { data } = await ctx.supabase.rpc("get_token_position_and_eta", {
          p_token_id: t.id,
        });
        if (data) {
          positions[t.id] = data as {
            position: number | null;
            estimated_wait_minutes: number | null;
          };
        }
      })
  );

  const enrichedDepartments = await Promise.all(
    (departments ?? []).map(async (dept) => {
      const { data: metrics } = await ctx.supabase.rpc("get_department_queue_metrics", {
        p_department_id: dept.id,
      });
      return {
        ...dept,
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

  return (
    <StudentDashboardClient
      studentName={ctx.profile.full_name || "Student"}
      userId={ctx.userId}
      initialActiveTokens={activeTokens}
      initialRecentCompleted={recentCompleted}
      initialPositions={positions}
      initialDepartments={enrichedDepartments}
      initialNotifications={notifications ?? []}
    />
  );
}

export default function StudentDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
          <div className="grid gap-4 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-white" />
            ))}
          </div>
        </div>
      }
    >
      <StudentDashboardData />
    </Suspense>
  );
}
