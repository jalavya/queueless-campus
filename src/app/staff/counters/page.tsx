"use client";

import { useCallback, useEffect, useState } from "react";
import { PauseCircle, PlayCircle, PowerOff } from "lucide-react";
import { toast } from "sonner";
import type { CounterStatus } from "@/types/database";
import type { StaffCounterItem } from "@/components/staff/staff-desk-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CounterStatusBadge } from "@/components/shared/status-badge";

export default function StaffCountersPage() {
  const [counters, setCounters] = useState<StaffCounterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/staff/counters");
      const json = await res.json();
      if (json?.ok) setCounters(json.data.counters ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function setStatus(counterId: string, status: CounterStatus) {
    setBusyId(counterId);
    try {
      const res = await fetch("/api/staff/counters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ counter_id: counterId, status }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to update counter status");
        return;
      }
      toast.success(`Counter status updated to ${status}`);
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Assigned Counters</h1>
        <p className="text-sm text-slate-600">
          Paused and offline counters will never receive new token assignments.
        </p>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl bg-white" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {counters.map((cnt) => (
            <Card key={cnt.id}>
              <CardHeader className="flex flex-row items-start justify-between">
                <div>
                  <CardTitle>{cnt.name}</CardTitle>
                  <CardDescription>{cnt.department?.name}</CardDescription>
                </div>
                <CounterStatusBadge status={cnt.status} />
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={cnt.status === "active" ? "success" : "outline"}
                  disabled={busyId === cnt.id || cnt.status === "active"}
                  onClick={() => setStatus(cnt.id, "active")}
                >
                  <PlayCircle className="h-4 w-4" />
                  Active
                </Button>
                <Button
                  size="sm"
                  variant={cnt.status === "paused" ? "warning" : "outline"}
                  disabled={busyId === cnt.id || cnt.status === "paused"}
                  onClick={() => setStatus(cnt.id, "paused")}
                >
                  <PauseCircle className="h-4 w-4" />
                  Paused
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyId === cnt.id || cnt.status === "offline"}
                  onClick={() => setStatus(cnt.id, "offline")}
                >
                  <PowerOff className="h-4 w-4" />
                  Offline
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
