"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowUpCircle, RefreshCw, TimerOff, XCircle } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { formatDateTime } from "@/lib/utils";
import type { Department, TokenWithRelations } from "@/types/database";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { TokenModeBadge, TokenStatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function AdminAllQueuesPage() {
  const [tokens, setTokens] = useState<TokenWithRelations[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [filterDept, setFilterDept] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [qRes, dRes] = await Promise.all([
        fetch(`/api/admin/queues${filterDept ? `?departmentId=${filterDept}` : ""}`),
        fetch("/api/admin/departments"),
      ]);
      const qJson = await qRes.json();
      const dJson = await dRes.json();
      if (qJson?.ok) setTokens(qJson.data.tokens ?? []);
      if (dJson?.ok) setDepartments(dJson.data.departments ?? []);
    } finally {
      setLoading(false);
    }
  }, [filterDept]);

  useEffect(() => {
    load();
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const channel = supabase
      .channel("admin-all-queues")
      .on("postgres_changes", { event: "*", schema: "public", table: "tokens" }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  async function sweepExpired() {
    const res = await fetch("/api/admin/queues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sweep_expired", department_id: filterDept || null }),
    });
    const json = await res.json();
    if (json?.ok) {
      toast.success(`Swept ${json.data.sweptCount ?? 0} expired tokens`);
      await load();
    }
  }

  async function grantPriority(tokenId: string) {
    const res = await fetch("/api/admin/queues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token_id: tokenId,
        priority_level: 2,
        reason: "Admin authorized priority assistance",
      }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Could not grant priority");
      return;
    }
    toast.success("Priority granted");
    await load();
  }

  async function cancelToken(tokenId: string) {
    const res = await fetch(`/api/tokens/${tokenId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Cancelled by campus admin" }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Failed to cancel");
      return;
    }
    toast.success("Token cancelled");
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">All Live Queues</h1>
          <p className="text-sm text-slate-600">
            Real-time queue supervision, priority elevation, and expired grace sweeps.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Select value={filterDept} onChange={(e) => setFilterDept(e.target.value)} className="w-48">
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Button variant="outline" size="sm" onClick={sweepExpired}>
            <TimerOff className="h-4 w-4" />
            Sweep Expired
          </Button>
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Active Campus Tokens ({tokens.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="h-48 animate-pulse bg-slate-50" />
          ) : tokens.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No active queues right now.</p>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Token</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Issued</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tokens.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-mono font-bold text-indigo-700">
                          {t.token_number}
                          {t.priority_level > 0 ? (
                            <Badge variant="warning" className="ml-2">
                              P{t.priority_level}
                            </Badge>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{t.department?.name}</div>
                          <div className="text-xs text-slate-500">{t.service?.name}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium text-slate-900">{t.student?.full_name}</div>
                          <div className="text-slate-500">{t.student?.student_roll_number}</div>
                        </TableCell>
                        <TableCell>
                          <TokenModeBadge mode={t.mode} />
                        </TableCell>
                        <TableCell>
                          <TokenStatusBadge status={t.status} />
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDateTime(t.created_at)}
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          {t.status === "waiting" && t.priority_level === 0 ? (
                            <Button variant="outline" size="sm" onClick={() => grantPriority(t.id)}>
                              <ArrowUpCircle className="h-3.5 w-3.5 text-amber-600" />
                              Priority
                            </Button>
                          ) : null}
                          {["waiting", "called"].includes(t.status) ? (
                            <Button variant="ghost" size="sm" onClick={() => cancelToken(t.id)}>
                              <XCircle className="h-4 w-4 text-rose-600" />
                            </Button>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="divide-y divide-slate-100 md:hidden">
                {tokens.map((t) => (
                  <div key={t.id} className="space-y-2.5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-indigo-700">{t.token_number}</span>
                        {t.priority_level > 0 ? (
                          <Badge variant="warning">P{t.priority_level}</Badge>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <TokenModeBadge mode={t.mode} />
                        <TokenStatusBadge status={t.status} />
                      </div>
                    </div>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <p className="font-medium text-slate-900">
                        {t.department?.name} — {t.service?.name}
                      </p>
                      <p>
                        {t.student?.full_name}{" "}
                        {t.student?.student_roll_number ? `(${t.student.student_roll_number})` : ""}
                      </p>
                      <p className="text-slate-400">{formatDateTime(t.created_at)}</p>
                    </div>
                    <div className="flex gap-2">
                      {t.status === "waiting" && t.priority_level === 0 ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => grantPriority(t.id)}
                        >
                          <ArrowUpCircle className="h-3.5 w-3.5 text-amber-600" />
                          Grant Priority
                        </Button>
                      ) : null}
                      {["waiting", "called"].includes(t.status) ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 text-rose-600"
                          onClick={() => cancelToken(t.id)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
