"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Radio,
  Timer,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { formatWaitDuration } from "@/lib/queue-math";
import { formatDateTime } from "@/lib/utils";
import type { TokenEvent, TokenWithRelations } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { TokenModeBadge, TokenStatusBadge } from "@/components/shared/status-badge";

interface LiveTokenTrackerProps {
  initialToken: TokenWithRelations;
  initialPositionEta: {
    position: number | null;
    estimated_wait_minutes: number | null;
    active_counters?: number;
  };
  initialEvents: TokenEvent[];
}

export function LiveTokenTracker({
  initialToken,
  initialPositionEta,
  initialEvents,
}: LiveTokenTrackerProps) {
  const [token, setToken] = useState(initialToken);
  const [positionEta, setPositionEta] = useState(initialPositionEta);
  const [events, setEvents] = useState(initialEvents);
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/tokens/${token.id}`);
      const json = await res.json();
      if (json?.ok) {
        setToken(json.data.token);
        setPositionEta(json.data.positionEta ?? { position: null, estimated_wait_minutes: null });
        setEvents(json.data.events ?? []);
      }
    } catch {
      // ignore transient poll/realtime error
    }
  }, [token.id]);

  const hasCountdown =
    token.status === "called" && Boolean(token.grace_deadline_at) && !token.checked_in_at;

  // Countdown timer for called remote token grace period
  useEffect(() => {
    if (!hasCountdown || !token.grace_deadline_at) {
      return;
    }

    const deadline = new Date(token.grace_deadline_at).getTime();
    const updateTimer = () => {
      setSecondsLeft(Math.max(0, Math.floor((deadline - Date.now()) / 1000)));
    };

    const id = setInterval(updateTimer, 1000);
    const immediate = setTimeout(updateTimer, 0);
    return () => {
      clearInterval(id);
      clearTimeout(immediate);
    };
  }, [hasCountdown, token.grace_deadline_at]);

  // Supabase Realtime updates scoped to this token and its department
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`token-tracker:${token.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tokens", filter: `id=eq.${token.id}` },
        () => {
          refresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tokens",
          filter: `department_id=eq.${token.department_id}`,
        },
        () => {
          refresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "counters",
          filter: `department_id=eq.${token.department_id}`,
        },
        () => {
          refresh();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [token.id, token.department_id, refresh]);

  async function handleCheckIn() {
    setBusy(true);
    try {
      const res = await fetch(`/api/tokens/${token.id}/check-in`, { method: "POST" });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to check in");
        return;
      }
      toast.success("Checked in successfully! Counter staff can now start serving you.");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    try {
      const res = await fetch(`/api/tokens/${token.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Cancelled by student" }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to cancel token");
        return;
      }
      toast.success("Token cancelled");
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  const mins = secondsLeft !== null ? Math.floor(secondsLeft / 60) : 0;
  const secs = secondsLeft !== null ? secondsLeft % 60 : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/student/tokens"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          All My Tokens
        </Link>
        <Badge variant="outline" className="gap-1.5 text-emerald-700 border-emerald-200 bg-emerald-50">
          <Radio className="h-3 w-3 animate-pulse" />
          Live Updates Active
        </Badge>
      </div>

      {token.status === "called" && token.mode === "remote" && !token.checked_in_at ? (
        <Alert variant="warning" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Timer className="mt-0.5 h-5 w-5 text-amber-700 shrink-0" />
            <div>
              <p className="font-semibold">
                Your token has been called to {token.counter?.name ?? "the counter"}!
              </p>
              <p className="text-xs mt-0.5">
                Tap Check In once you arrive at the department desk.{" "}
                {secondsLeft !== null ? (
                  <span className="font-mono font-semibold">
                    Time left: {mins}:{String(secs).padStart(2, "0")}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <Button variant="success" disabled={busy} onClick={handleCheckIn}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Check In Now
          </Button>
        </Alert>
      ) : null}

      <Card className="border-indigo-200">
        <CardContent className="p-6 space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Queue Token
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <h1 className="font-mono text-4xl font-extrabold text-indigo-700">
                  {token.token_number}
                </h1>
                <TokenStatusBadge status={token.status} />
                <TokenModeBadge mode={token.mode} />
                {token.priority_level > 0 ? (
                  <Badge variant="warning">Priority L{token.priority_level}</Badge>
                ) : null}
              </div>
              <p className="mt-2 text-base font-semibold text-slate-900">
                {token.department?.name} — {token.service?.name}
              </p>
              {token.department?.location ? (
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5" />
                  {token.department.location}
                </p>
              ) : null}
            </div>

            {token.counter ? (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-center">
                <p className="text-[11px] font-medium text-indigo-600 uppercase">Assigned Counter</p>
                <p className="text-lg font-bold text-indigo-900">{token.counter.name}</p>
              </div>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Queue Position</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {token.status === "waiting"
                  ? `#${positionEta.position ?? "—"}`
                  : token.status === "called" || token.status === "serving"
                  ? "Your Turn"
                  : "—"}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Estimated Wait</p>
              <p className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-slate-900">
                <Clock className="h-5 w-5 text-indigo-600" />
                {token.status === "waiting"
                  ? formatWaitDuration(positionEta.estimated_wait_minutes)
                  : "0 min"}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Check-In Status</p>
              <p className="mt-1 text-base font-semibold text-slate-900">
                {token.checked_in_at
                  ? `Checked in (${formatDateTime(token.checked_in_at)})`
                  : token.mode === "remote"
                  ? "Pending arrival check-in"
                  : "Verified on-site"}
              </p>
            </div>
          </div>

          {["waiting", "called"].includes(token.status) ? (
            <div className="flex justify-end border-t border-slate-100 pt-4">
              <Button variant="outline" disabled={busy} onClick={handleCancel}>
                <XCircle className="h-4 w-4 text-rose-600" />
                Cancel Token
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Audit Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Token Activity Timeline</CardTitle>
          <CardDescription>Server-verified status transitions for this token</CardDescription>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-sm text-slate-500">No events logged yet.</p>
          ) : (
            <ol className="space-y-3 border-l-2 border-indigo-100 pl-4">
              {events.map((ev) => (
                <li key={ev.id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-indigo-600" />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium capitalize text-slate-900">
                      {ev.event_type.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs text-slate-400">{formatDateTime(ev.created_at)}</span>
                  </div>
                  {ev.from_status || ev.to_status ? (
                    <p className="text-xs text-slate-500">
                      {ev.from_status ?? "new"} &rarr; {ev.to_status}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
