"use client";

import { useCallback, useEffect, useState } from "react";
import { Download } from "lucide-react";
import type { Department } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  DailyTrendChart,
  DepartmentTrafficChart,
  PeakHoursChart,
  type DailyTrendDatum,
  type DepartmentTrafficDatum,
  type PeakHourDatum,
} from "@/components/admin/analytics-charts";

export default function AdminAnalyticsPage() {
  const [from, setFrom] = useState(() =>
    new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [departmentId, setDepartmentId] = useState("");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [analytics, setAnalytics] = useState<{
    summary: Record<string, number>;
    departmentTraffic: DepartmentTrafficDatum[];
    peakHours: PeakHourDatum[];
    dailyTrend: DailyTrendDatum[];
  } | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ from, to });
    if (departmentId) params.set("departmentId", departmentId);

    const [aRes, dRes] = await Promise.all([
      fetch(`/api/admin/analytics?${params.toString()}`),
      fetch("/api/admin/departments"),
    ]);
    const aJson = await aRes.json();
    const dJson = await dRes.json();
    if (aJson?.ok) setAnalytics(aJson.data);
    if (dJson?.ok) setDepartments(dJson.data.departments ?? []);
  }, [from, to, departmentId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  function exportCsv() {
    if (!analytics) return;
    const header = "Code,Department,Total,Completed,CancelledOrNoShow\n";
    const rows = analytics.departmentTraffic
      .map((d) => `${d.code},"${d.name}",${d.total},${d.completed},${d.cancelledOrNoShow}`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `queueless-analytics-${from}-to-${to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Analytics &amp; Reports</h1>
          <p className="text-sm text-slate-600">
            Filterable PostgreSQL metrics across modes, wait durations, and department loads.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full sm:w-36" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full sm:w-36" />
          <Select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="col-span-2 w-full sm:w-48"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!analytics} className="col-span-2 sm:col-span-1">
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Total Tokens in Range</CardDescription>
            <CardTitle className="text-2xl">{analytics?.summary.totalTokensInRange ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Remote: {analytics?.summary.remoteCount ?? 0} &bull; On-Site:{" "}
            {analytics?.summary.onsiteCount ?? 0}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Average Wait Time</CardDescription>
            <CardTitle className="text-2xl">{analytics?.summary.avgWaitMinutes ?? 0} min</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">From issued to called</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Average Service Duration</CardDescription>
            <CardTitle className="text-2xl">{analytics?.summary.avgServiceMinutes ?? 0} min</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">From serving start to complete</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1">
            <CardDescription>Cancellation &amp; No-Show</CardDescription>
            <CardTitle className="text-2xl">
              {analytics?.summary.cancellationRate ?? 0}% / {analytics?.summary.noShowRate ?? 0}%
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Skipped &amp; expired included</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daily Token Volume Trend</CardTitle>
          <CardDescription>Issued vs completed tokens per day</CardDescription>
        </CardHeader>
        <CardContent>
          <DailyTrendChart data={analytics?.dailyTrend ?? []} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Department Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <DepartmentTrafficChart data={analytics?.departmentTraffic ?? []} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Hourly Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <PeakHoursChart data={analytics?.peakHours ?? []} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
