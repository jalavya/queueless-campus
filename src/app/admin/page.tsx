"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock,
  Layers,
  Ticket,
  TrendingDown,
} from "lucide-react";
import type { Department } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  DepartmentTrafficChart,
  PeakHoursChart,
  type DepartmentTrafficDatum,
  type PeakHourDatum,
} from "@/components/admin/analytics-charts";

interface AnalyticsResponse {
  summary: {
    totalDepartments: number;
    activeCounters: number;
    totalCounters: number;
    tokensToday: number;
    totalTokensInRange: number;
    completedTokens: number;
    avgWaitMinutes: number;
    avgServiceMinutes: number;
    cancellationRate: number;
    noShowRate: number;
  };
  departmentTraffic: DepartmentTrafficDatum[];
  peakHours: PeakHourDatum[];
}

export default function AdminOverviewPage() {
  const [from, setFrom] = useState(() =>
    new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [departmentId, setDepartmentId] = useState("");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ from, to });
    if (departmentId) params.set("departmentId", departmentId);
    Promise.all([
      fetch(`/api/admin/analytics?${params.toString()}`).then((r) => r.json()),
      fetch("/api/admin/departments").then((r) => r.json()),
    ])
      .then(([analyticsJson, deptsJson]) => {
        if (!active) return;
        if (analyticsJson?.ok) setData(analyticsJson.data);
        if (deptsJson?.ok) setDepartments(deptsJson.data.departments ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [from, to, departmentId]);

  const s = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Super Admin Overview</h1>
          <p className="text-sm text-slate-600">
            Live campus queue health and database-verified traffic metrics.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <Input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full sm:w-36"
            aria-label="From date"
          />
          <Input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full sm:w-36"
            aria-label="To date"
          />
          <Select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="col-span-2 w-full sm:w-44"
            aria-label="Filter by department"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Button variant="outline" size="sm" asChild className="col-span-2 sm:col-span-1">
            <Link href="/admin/queues">
              <Activity className="h-4 w-4" />
              Live Queues
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-indigo-600" />
              Departments
            </CardDescription>
            <CardTitle className="text-2xl">{s?.totalDepartments ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Active campus offices</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-emerald-600" />
              Active Counters
            </CardDescription>
            <CardTitle className="text-2xl">
              {s?.activeCounters ?? 0}
              <span className="text-sm font-normal text-slate-400">
                /{s?.totalCounters ?? 0}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Currently serving</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <Ticket className="h-3.5 w-3.5 text-blue-600" />
              Tokens Today
            </CardDescription>
            <CardTitle className="text-2xl">{s?.tokensToday ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {s?.totalTokensInRange ?? 0} in range
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Completed
            </CardDescription>
            <CardTitle className="text-2xl">{s?.completedTokens ?? 0}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Selected date range</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-indigo-600" />
              Avg Wait
            </CardDescription>
            <CardTitle className="text-2xl">{s?.avgWaitMinutes ?? 0}m</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Avg service: {s?.avgServiceMinutes ?? 0}m
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5">
              <TrendingDown className="h-3.5 w-3.5 text-rose-600" />
              Cancel / No-Show
            </CardDescription>
            <CardTitle className="text-xl">
              {s?.cancellationRate ?? 0}% / {s?.noShowRate ?? 0}%
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Of issued tokens</CardContent>
        </Card>
      </div>

      {/* Charts */}
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl bg-white" />
          <div className="h-80 animate-pulse rounded-xl bg-white" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Department-Wise Traffic</CardTitle>
              <CardDescription>Issued, completed, and cancelled/no-show breakdown</CardDescription>
            </CardHeader>
            <CardContent>
              <DepartmentTrafficChart data={data?.departmentTraffic ?? []} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Peak Queue Hours</CardTitle>
              <CardDescription>Hourly token volume across selected period</CardDescription>
            </CardHeader>
            <CardContent>
              <PeakHoursChart data={data?.peakHours ?? []} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
