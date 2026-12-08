"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  Megaphone,
  PauseCircle,
  PlayCircle,
  PowerOff,
  Radio,
  SkipForward,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { formatDateTime, formatRelativeTime } from "@/lib/utils";
import type { Counter, Department, TokenWithRelations } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import {
  CounterStatusBadge,
  TokenModeBadge,
  TokenStatusBadge,
} from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";

export interface StaffCounterItem extends Counter {
  department?: Pick<Department, "id" | "code" | "name" | "location" | "arrival_grace_minutes">;
  current_token?: TokenWithRelations | null;
}

export function StaffDeskClient() {
  const [counters, setCounters] = useState<StaffCounterItem[]>([]);
  const [selectedCounterId, setSelectedCounterId] = useState<string>("");
  const [waitingQueue, setWaitingQueue] = useState<TokenWithRelations[]>([]);
  const [calledTokens, setCalledTokens] = useState<TokenWithRelations[]>([]);
  const [completedTodayCount, setCompletedTodayCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);

  const loadDesk = useCallback(async () => {
    try {
      const res = await fetch("/api/staff/counters");
      const json = await res.json();
      if (json?.ok) {
        const cnts: StaffCounterItem[] = json.data.counters ?? [];
        setCounters(cnts);
        setSelectedCounterId((prev) =>
          prev && cnts.some((c) => c.id === prev) ? prev : cnts[0]?.id ?? ""
        );
        setWaitingQueue(json.data.waitingQueue ?? []);
        setCalledTokens(json.data.calledTokens ?? []);
        setCompletedTodayCount(json.data.completedTodayCount ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDesk();
  }, [loadDesk]);

  const activeCounter = useMemo(
    () => counters.find((c) => c.id === selectedCounterId) ?? counters[0],
    [counters, selectedCounterId]
  );

  useEffect(() => {
    if (!isSupabaseConfigured() || !activeCounter?.department_id) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`staff-desk:${activeCounter.department_id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tokens",
          filter: `department_id=eq.${activeCounter.department_id}`,
        },
        () => loadDesk()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "counters",
          filter: `department_id=eq.${activeCounter.department_id}`,
        },
        () => loadDesk()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeCounter?.department_id, loadDesk]);

  async function runAction(url: string, body: Record<string, unknown>, successMsg: string, method = "POST") {
    setActionBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Operation failed");
        return;
      }
      if (json.data?.message) {
        toast.info(json.data.message);
      } else {
        toast.success(successMsg);
      }
      await loadDesk();
    } finally {
      setActionBusy(false);
    }
  }

  if (loading) {
    return <div className="h-96 animate-pulse rounded-xl bg-white" />;
  }

  if (counters.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No counters assigned"
        description="Ask a Super Admin to assign your staff account to a department counter before operating queues."
      />
    );
  }

  const currentToken = activeCounter?.current_token;
  const deptWaiting = waitingQueue.filter((t) => t.department_id === activeCounter?.department_id);
  const deptCalled = calledTokens.filter((t) => t.department_id === activeCounter?.department_id);

  const canCallNext =
    activeCounter?.status === "active" &&
    (!currentToken || !["called", "serving"].includes(currentToken.status));

  const remoteNeedsCheckIn =
    currentToken?.status === "called" &&
    currentToken.mode === "remote" &&
    !currentToken.checked_in_at;

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="default" className="font-mono">
              {activeCounter?.department?.code}
            </Badge>
            <span className="text-sm font-medium text-slate-500">
              {activeCounter?.department?.name}
            </span>
            <Badge variant="outline" className="gap-1 text-emerald-700 border-emerald-200 bg-emerald-50">
              <Radio className="h-3 w-3 animate-pulse" />
              Live
            </Badge>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Staff Queue Desk</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {counters.length > 1 ? (
            <Select
              value={activeCounter?.id}
              onChange={(e) => setSelectedCounterId(e.target.value)}
              className="w-52"
              aria-label="Select active counter"
            >
              {counters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.department?.code} — {c.name}
                </option>
              ))}
            </Select>
          ) : null}

          {activeCounter ? <CounterStatusBadge status={activeCounter.status} /> : null}

          {activeCounter?.status !== "active" ? (
            <Button
              variant="success"
              size="sm"
              disabled={actionBusy}
              onClick={() =>
                runAction(
                  "/api/staff/counters",
                  { counter_id: activeCounter.id, status: "active" },
                  `${activeCounter.name} is now active`,
                  "PATCH"
                )
              }
            >
              <PlayCircle className="h-4 w-4" />
              Resume / Go Active
            </Button>
          ) : (
            <>
              <Button
                variant="warning"
                size="sm"
                disabled={actionBusy}
                onClick={() =>
                  runAction(
                    "/api/staff/counters",
                    { counter_id: activeCounter.id, status: "paused" },
                    `${activeCounter.name} paused`,
                    "PATCH"
                  )
                }
              >
                <PauseCircle className="h-4 w-4" />
                Pause
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={actionBusy}
                onClick={() =>
                  runAction(
                    "/api/staff/counters",
                    { counter_id: activeCounter.id, status: "offline" },
                    `${activeCounter.name} set offline`,
                    "PATCH"
                  )
                }
              >
                <PowerOff className="h-4 w-4" />
                Offline
              </Button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Current Counter</CardDescription>
            <CardTitle className="text-xl">{activeCounter?.name}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {activeCounter?.is_priority_counter ? "Priority & General Desk" : "Standard Desk"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Waiting Queue</CardDescription>
            <CardTitle className="text-2xl">{deptWaiting.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Students waiting in line</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Called Tokens</CardDescription>
            <CardTitle className="text-2xl">{deptCalled.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Awaiting service start</CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Completed Today</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">{completedTodayCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">Served across assigned desks</CardContent>
        </Card>
      </div>

      {/* Main Two-Column Staff Controls */}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Current Token & Actions */}
        <Card className="lg:col-span-2 border-indigo-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Current Serving / Called Token</CardTitle>
              <CardDescription>Atomic counter state</CardDescription>
            </div>
            <Button
              disabled={!canCallNext || actionBusy || deptWaiting.length === 0}
              onClick={() =>
                runAction(
                  "/api/staff/queue/call-next",
                  { counter_id: activeCounter.id },
                  "Called next token"
                )
              }
            >
              {actionBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Megaphone className="h-4 w-4" />
              )}
              Call Next
            </Button>
          </CardHeader>
          <CardContent>
            {currentToken && ["called", "serving"].includes(currentToken.status) ? (
              <div className="space-y-5">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-3xl font-extrabold text-indigo-800">
                      {currentToken.token_number}
                    </span>
                    <div className="flex gap-1.5">
                      <TokenStatusBadge status={currentToken.status} />
                      <TokenModeBadge mode={currentToken.mode} />
                    </div>
                  </div>
                  <p className="mt-2 font-semibold text-slate-900">
                    {currentToken.student?.full_name ?? "Student"}
                  </p>
                  <p className="text-xs text-slate-600">
                    {currentToken.student?.student_roll_number
                      ? `ID: ${currentToken.student.student_roll_number} • `
                      : ""}
                    {currentToken.service?.name}
                  </p>
                  {currentToken.notes ? (
                    <p className="mt-2 rounded-md bg-white/80 p-2 text-xs text-slate-700">
                      Note: {currentToken.notes}
                    </p>
                  ) : null}
                  <div className="mt-3 flex items-center gap-2 text-xs">
                    {currentToken.checked_in_at ? (
                      <Badge variant="success" className="gap-1">
                        <UserCheck className="h-3 w-3" />
                        Checked In ({formatRelativeTime(currentToken.checked_in_at)})
                      </Badge>
                    ) : (
                      <Badge variant="warning" className="gap-1">
                        <Clock className="h-3 w-3" />
                        Waiting for Remote Check-In
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {currentToken.status === "called" ? (
                    <Button
                      className="flex-1"
                      variant="success"
                      disabled={actionBusy || remoteNeedsCheckIn}
                      onClick={() =>
                        runAction(
                          "/api/staff/queue/start-service",
                          { token_id: currentToken.id, counter_id: activeCounter.id },
                          `Started serving ${currentToken.token_number}`
                        )
                      }
                    >
                      <PlayCircle className="h-4 w-4" />
                      Start Service
                    </Button>
                  ) : (
                    <Button
                      className="flex-1"
                      variant="success"
                      disabled={actionBusy}
                      onClick={() =>
                        runAction(
                          "/api/staff/queue/complete",
                          { token_id: currentToken.id },
                          `Completed ${currentToken.token_number}`
                        )
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Complete Service
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    disabled={actionBusy}
                    onClick={() =>
                      runAction(
                        "/api/staff/queue/skip",
                        { token_id: currentToken.id, reason: "Student absent at counter" },
                        `Skipped ${currentToken.token_number}`
                      )
                    }
                  >
                    <SkipForward className="h-4 w-4 text-rose-600" />
                    Skip Absent
                  </Button>
                </div>

                {remoteNeedsCheckIn ? (
                  <p className="text-xs text-amber-700">
                    Remote student must tap Check In on their phone before Start Service is enabled,
                    or skip if grace period passes.
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
                <p className="text-sm font-medium text-slate-700">Counter is idle</p>
                <p className="mt-1 text-xs text-slate-500">
                  {activeCounter?.status === "active"
                    ? "Press Call Next to pull the next eligible student in FIFO/priority order."
                    : "Resume counter to Active before calling tokens."}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Waiting Queue + Called Tokens */}
        <div className="lg:col-span-3 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Waiting Queue ({deptWaiting.length})</CardTitle>
              <CardDescription>Ordered by priority level, then FIFO arrival time</CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 p-0">
              {deptWaiting.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  No waiting tokens in {activeCounter?.department?.name}.
                </p>
              ) : (
                deptWaiting.map((t, index) => (
                  <div
                    key={t.id}
                    className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                        {index + 1}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {t.token_number}
                          </span>
                          <TokenModeBadge mode={t.mode} />
                          {t.priority_level > 0 ? (
                            <Badge variant="warning">Priority L{t.priority_level}</Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-600">
                          {t.student?.full_name} &bull; {t.service?.name}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400">
                      {formatDateTime(t.created_at)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {deptCalled.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Called Across Department ({deptCalled.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 p-0">
                {deptCalled.map((t) => (
                  <div key={t.id} className="flex items-center justify-between px-5 py-3 text-sm">
                    <div>
                      <span className="font-mono font-bold text-indigo-700">{t.token_number}</span>
                      <span className="ml-2 text-slate-700">{t.student?.full_name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{t.counter?.name}</Badge>
                      <Badge variant={t.checked_in_at ? "success" : "warning"}>
                        {t.checked_in_at ? "Checked In" : "Pending"}
                      </Badge>
                    </div>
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
