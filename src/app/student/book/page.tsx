import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import { BookTokenFlow, type BookableDepartment } from "@/components/student/book-token-flow";
import type {
  Department,
  QRValidationResult,
  QueueMetrics,
  Service,
  TokenMode,
} from "@/types/database";

async function BookTokenData({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    departmentId?: string;
    serviceId?: string;
    mode?: string;
    qrToken?: string;
  }>;
}) {
  const searchParams = await searchParamsPromise;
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

  const enriched: BookableDepartment[] = await Promise.all(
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

  let initialQrValidation: QRValidationResult | null = null;
  if (searchParams.qrToken) {
    const { data } = await ctx.supabase.rpc("validate_qr_token", {
      p_qr_token: searchParams.qrToken,
    });
    if (data && (data as QRValidationResult).valid) {
      initialQrValidation = data as QRValidationResult;
    }
  }

  const initialMode: TokenMode = searchParams.mode === "onsite" ? "onsite" : "remote";

  return (
    <BookTokenFlow
      departments={enriched}
      initialDepartmentId={initialQrValidation?.department_id ?? searchParams.departmentId}
      initialServiceId={initialQrValidation?.service_id ?? searchParams.serviceId}
      initialMode={initialMode}
      initialQrToken={searchParams.qrToken ?? ""}
      initialQrValidation={initialQrValidation}
    />
  );
}

export default function StudentBookPage({
  searchParams,
}: {
  searchParams: Promise<{
    departmentId?: string;
    serviceId?: string;
    mode?: string;
    qrToken?: string;
  }>;
}) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-white" />}>
      <BookTokenData searchParamsPromise={searchParams} />
    </Suspense>
  );
}
