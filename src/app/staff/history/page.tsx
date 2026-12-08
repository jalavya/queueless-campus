"use client";

import { useEffect, useState } from "react";
import { formatDateTime } from "@/lib/utils";
import type { TokenWithRelations } from "@/types/database";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { TokenModeBadge, TokenStatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function StaffHistoryPage() {
  const [history, setHistory] = useState<TokenWithRelations[]>([]);
  const [filterStatus, setFilterStatus] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/staff/counters")
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok) setHistory(json.data.recentHistory ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered =
    filterStatus === "all" ? history : history.filter((t) => t.status === filterStatus);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Token History</h1>
          <p className="text-sm text-slate-600">
            Completed, skipped, cancelled, and expired tokens in your departments.
          </p>
        </div>
        <Select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="w-44"
        >
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="skipped">Skipped</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Records ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="h-48 animate-pulse bg-slate-50" />
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Token</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Service</TableHead>
                      <TableHead>Counter</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Updated</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-mono font-semibold">{t.token_number}</TableCell>
                        <TableCell>{t.student?.full_name ?? "—"}</TableCell>
                        <TableCell>{t.service?.name ?? "—"}</TableCell>
                        <TableCell>{t.counter?.name ?? "—"}</TableCell>
                        <TableCell>
                          <TokenModeBadge mode={t.mode} />
                        </TableCell>
                        <TableCell>
                          <TokenStatusBadge status={t.status} />
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDateTime(t.updated_at)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="divide-y divide-slate-100 md:hidden">
                {filtered.map((t) => (
                  <div key={t.id} className="space-y-2 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900">{t.token_number}</span>
                      <div className="flex items-center gap-1.5">
                        <TokenModeBadge mode={t.mode} />
                        <TokenStatusBadge status={t.status} />
                      </div>
                    </div>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <p className="font-medium text-slate-900">{t.student?.full_name ?? "—"}</p>
                      <p>
                        {t.service?.name ?? "—"} · {t.counter?.name ?? "No counter"}
                      </p>
                      <p className="text-slate-400">{formatDateTime(t.updated_at)}</p>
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
