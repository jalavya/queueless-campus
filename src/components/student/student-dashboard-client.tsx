"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  QrCode,
  Radio,
  Ticket,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { formatWaitDuration } from "@/lib/queue-math";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";
import type {
  Department,
  Notification,
  QueueMetrics,
  TokenWithRelations,
} from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TokenModeBadge, TokenStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";

interface DepartmentWithMetrics extends Department {
  metrics: QueueMetrics;
}

interface StudentDashboardClientProps {
  studentName: string;
  userId: string;
  initialActiveTokens: TokenWithRelations[];
  initialRecentCompleted: TokenWithRelations[];
  initialPositions: Record<string, { position: number | null; estimated_wait_minutes: number | null }>;
  initialDepartments: DepartmentWithMetrics[];
  initialNotifications: Notification[];
}

export function StudentDashboardClient({
  studentName,
  userId,
  initialActiveTokens,
  initialRecentCompleted,
  initialPositions,
  initialDepartments,
  initialNotifications,
}: StudentDashboardClientProps) {
  const [activeTokens, setActiveTokens] = useState(initialActiveTokens);
  const [recentCompleted, setRecentCompleted] = useState(initialRecentCompleted);
  const [positions, setPositions] = useState(initialPositions);
  const [departments, setDepartments] = useState(initialDepartments);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [busyTokenId, setBusyTokenId] = useState<string | null>(null);

  const refreshDashboard = useCallback(async () => {
    try {
      const [tokensRes, deptRes, notifRes] = await Promise.all([
        fetch("/api/tokens"),
        fetch("/api/departments"),
        fetch("/api/notifications"),
      ]);
      const tokensJson = await tokensRes.json();
      const deptJson = await deptRes.json();
      const notifJson = await notifRes.json();

      if (tokensJson?.ok) {
        const all: TokenWithRelations[] = tokensJson.data.tokens ?? [];
        setActiveTokens(all.filter((t) => ["waiting", "called", "serving"].includes(t.status)));
        setRecentCompleted(all.filter((t) => t.status === "completed").slice(0, 5));
        setPositions(tokensJson.data.positions ?? {});
      }
      if (deptJson?.ok) {
        setDepartments(deptJson.data.departments ?? []);
      }
      if (notifJson?.ok) {
        setNotifications((notifJson.data.notifications ?? []).slice(0, 5));
      }
    } catch {
      // ignore transient network errors during background refresh
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`student-dashboard:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tokens",
          filter: `student_id=eq.${userId}`,
        },
        () => {
          refreshDashboard();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "counters" },
        () => {
          refreshDashboard();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          refreshDashboard();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, refreshDashboard]);

  async function handleCheckIn(tokenId: string) {
    setBusyTokenId(tokenId);
    try {
      const res = await fetch(`/api/tokens/${tokenId}/check-in`, { method: "POST" });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Check-in failed");
        return;
      }
      toast.success("Checked in! Please proceed to your assigned counter.");
      await refreshDashboard();
    } finally {
      setBusyTokenId(null);
    }
  }

  async function handleCancel(tokenId: string) {
    setBusyTokenId(tokenId);
    try {
      const res = await fetch(`/api/tokens/${tokenId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled by student from dashboard" }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to cancel token");
        return;
      }
      toast.success("Token cancelled");
      await refreshDashboard();
    } finally {
      setBusyTokenId(null);
    }
  }

  const primaryActive = activeTokens[0];
  const primaryPos = primaryActive ? positions[primaryActive.id] : undefined;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-600 to-blue-600 p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
            Student Queue Hub
          </p>
          <h1 className="mt-1 text-2xl font-bold">Welcome back, {studentName}</h1>
          <p className="mt-1 text-sm text-indigo-100">
            Track live campus queues, join remotely, or verify on-site via QR code.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/student/book"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
          >
            <Ticket className="h-4 w-4" />
            Get Remote Token
          </Link>
          <Link
            href="/student/book?mode=onsite"
            className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
          >
            <QrCode className="h-4 w-4" />
            On-Site QR
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Tokens</CardDescription>
            <CardTitle className="text-2xl">{activeTokens.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Waiting, called, or currently serving
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Recent Completed</CardDescription>
            <CardTitle className="text-2xl">{recentCompleted.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Recent finished campus visits
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Available Departments</CardDescription>
            <CardTitle className="text-2xl">{departments.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Active service offices on campus
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unread Updates</CardDescription>
            <CardTitle className="text-2xl">
              {notifications.filter((n) => !n.is_read).length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Real-time token alerts
          </CardContent>
        </Card>
      </div>

      {/* Active Token Hero Card */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-600" />
            Active Token
          </h2>
          <Link href="/student/tokens" className="text-xs font-semibold text-indigo-600 hover:underline">
            View all tokens
          </Link>
        </div>

        {primaryActive ? (
          <Card className="border-indigo-200 bg-white">
            <CardContent className="p-5 sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-2xl font-bold text-indigo-700">
                      {primaryActive.token_number}
                    </span>
                    <TokenStatusBadge status={primaryActive.status} />
                    <TokenModeBadge mode={primaryActive.mode} />
                    {primaryActive.priority_level > 0 ? (
                      <Badge variant="warning">Priority L{primaryActive.priority_level}</Badge>
                    ) : null}
                  </div>
                  <p className="text-base font-semibold text-slate-900">
                    {primaryActive.department?.name} — {primaryActive.service?.name}
                  </p>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-600">
                    {primaryActive.department?.location ? (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {primaryActive.department.location}
                      </span>
                    ) : null}
                    {primaryActive.counter ? (
                      <span className="font-semibold text-indigo-700">
                        Assigned: {primaryActive.counter.name}
                      </span>
                    ) : null}
                    {primaryActive.status === "waiting" ? (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        Position #{primaryPos?.position ?? "—"} &bull;{" "}
                        {formatWaitDuration(primaryPos?.estimated_wait_minutes)}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {primaryActive.status === "called" &&
                  primaryActive.mode === "remote" &&
                  !primaryActive.checked_in_at ? (
                    <Button
                      variant="success"
                      disabled={busyTokenId === primaryActive.id}
                      onClick={() => handleCheckIn(primaryActive.id)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Check In Now
                    </Button>
                  ) : null}
                  {["waiting", "called"].includes(primaryActive.status) ? (
                    <Button
                      variant="outline"
                      disabled={busyTokenId === primaryActive.id}
                      onClick={() => handleCancel(primaryActive.id)}
                    >
                      <XCircle className="h-4 w-4 text-rose-600" />
                      Cancel
                    </Button>
                  ) : null}
                  <Button asChild>
                    <Link href={`/student/tokens/${primaryActive.id}`}>
                      Live Tracking
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            icon={Ticket}
            title="No active queue token"
            description="Select a campus department and service to generate a remote or QR-verified on-site token."
            action={
              <Button asChild>
                <Link href="/student/book">Book a Token</Link>
              </Button>
            }
          />
        )}
      </section>

      {/* Live Queue Status Across Departments + Notifications */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-indigo-600" />
              Live Queue Status
            </h2>
            <Link
              href="/student/departments"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              All departments
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {departments.slice(0, 6).map((dept) => (
              <Link key={dept.id} href={`/student/departments/${dept.id}`}>
                <Card className="h-full hover:border-indigo-300 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Badge variant="default" className="font-mono text-[11px]">
                          {dept.code}
                        </Badge>
                        <h3 className="mt-1.5 font-semibold text-slate-900 text-sm">{dept.name}</h3>
                      </div>
                      <Badge variant={dept.metrics.active_counters > 0 ? "success" : "secondary"}>
                        {dept.metrics.active_counters} active
                      </Badge>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                      <span>{dept.metrics.waiting_count} waiting</span>
                      <span className="font-medium text-slate-700">
                        Est. {formatWaitDuration(dept.metrics.estimated_wait_minutes)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <Bell className="h-4 w-4 text-indigo-600" />
              Notifications
            </h2>
            <Link
              href="/student/notifications"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              View all
            </Link>
          </div>
          <Card>
            <CardContent className="divide-y divide-slate-100 p-0">
              {notifications.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div key={n.id} className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900">{n.title}</p>
                      <span className="text-[11px] text-slate-400">
                        {formatRelativeTime(n.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {recentCompleted.length > 0 ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Recent Completed Visits</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 p-0">
                {recentCompleted.map((t) => (
                  <div key={t.id} className="flex items-center justify-between px-5 py-3 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-slate-900">{t.token_number}</span>
                      <p className="text-slate-500">{t.department?.name}</p>
                    </div>
                    <span className="text-slate-400">{formatDateTime(t.completed_at)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
