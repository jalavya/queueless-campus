import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Clock, FileText, MapPin, ShieldCheck } from "lucide-react";
import { requirePageAuth } from "@/lib/auth";
import { formatWaitDuration } from "@/lib/queue-math";
import { formatTime } from "@/lib/utils";
import type { Counter, Department, QueueMetrics, Service } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CounterStatusBadge } from "@/components/shared/status-badge";

async function DepartmentDetailsInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requirePageAuth(["student", "admin"]);

  const [{ data: dept }, { data: services }, { data: counters }, { data: metrics }] =
    await Promise.all([
      ctx.supabase.from("departments").select("*").eq("id", id).single<Department>(),
      ctx.supabase
        .from("services")
        .select("*")
        .eq("department_id", id)
        .eq("is_active", true)
        .order("name")
        .returns<Service[]>(),
      ctx.supabase
        .from("counters")
        .select("*")
        .eq("department_id", id)
        .order("counter_number")
        .returns<Counter[]>(),
      ctx.supabase.rpc("get_department_queue_metrics", { p_department_id: id }),
    ]);

  if (!dept) {
    notFound();
  }

  const queueMetrics = (metrics as QueueMetrics | null) ?? {
    waiting_count: 0,
    called_count: 0,
    serving_count: 0,
    active_counters: 0,
    avg_service_minutes: 8,
    estimated_wait_minutes: 0,
  };

  return (
    <div className="space-y-6">
      <Link
        href="/student/departments"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Departments
      </Link>

      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default" className="font-mono">
                  {dept.code}
                </Badge>
                <Badge variant={dept.allow_remote_tokens ? "success" : "warning"}>
                  {dept.allow_remote_tokens ? "Remote + QR Enabled" : "On-Site QR Only"}
                </Badge>
              </div>
              <h1 className="text-2xl font-bold text-slate-900">{dept.name}</h1>
              <p className="text-sm text-slate-600">{dept.description}</p>
              <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {dept.location}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatTime(dept.opening_time)} – {formatTime(dept.closing_time)}
                </span>
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Arrival Grace: {dept.arrival_grace_minutes} min
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start gap-2 rounded-xl bg-slate-50 p-4 sm:min-w-[220px]">
              <div className="text-xs text-slate-500">Current Wait Estimate</div>
              <div className="text-2xl font-bold text-indigo-700">
                {formatWaitDuration(queueMetrics.estimated_wait_minutes)}
              </div>
              <div className="text-xs text-slate-600">
                {queueMetrics.waiting_count} waiting &bull; {queueMetrics.active_counters} active
                counters
              </div>
              <Button className="mt-2 w-full" asChild>
                <Link href={`/student/book?departmentId=${dept.id}`}>
                  Select Service
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Services */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Available Services</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {(services ?? []).map((svc) => (
            <Card key={svc.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {svc.code}
                  </Badge>
                  <span className="text-xs text-slate-500">
                    ~{svc.avg_service_minutes} min avg
                  </span>
                </div>
                <CardTitle className="pt-1">{svc.name}</CardTitle>
                <CardDescription>{svc.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  {svc.requires_documents ? (
                    <Badge variant="warning" className="gap-1">
                      <FileText className="h-3 w-3" />
                      Documents Required
                    </Badge>
                  ) : (
                    <span>No physical docs required</span>
                  )}
                </div>
                <Button size="sm" asChild>
                  <Link href={`/student/book?departmentId=${dept.id}&serviceId=${svc.id}`}>
                    Book Token
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Counters */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Service Counters</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(counters ?? []).map((cnt) => (
            <Card key={cnt.id}>
              <CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold text-slate-900 text-sm">{cnt.name}</p>
                  <p className="text-xs text-slate-500">
                    {cnt.is_priority_counter ? "Priority & General" : "General Counter"}
                  </p>
                </div>
                <CounterStatusBadge status={cnt.status} />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DepartmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-white" />}>
      <DepartmentDetailsInner params={params} />
    </Suspense>
  );
}
