"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import type { TokenWithRelations } from "@/types/database";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TokenModeBadge, TokenStatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function StaffLiveQueuePage() {
  const [waiting, setWaiting] = useState<TokenWithRelations[]>([]);
  const [called, setCalled] = useState<TokenWithRelations[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/staff/counters");
      const json = await res.json();
      if (json?.ok) {
        setWaiting(json.data.waitingQueue ?? []);
        setCalled(json.data.calledTokens ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const combined = [...called, ...waiting];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Department Live Queue</h1>
          <p className="text-sm text-slate-600">
            All waiting and called tokens in your assigned departments.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2">
          <Activity className="h-5 w-5 text-indigo-600" />
          <CardTitle>Active Queue ({combined.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="h-48 animate-pulse bg-slate-50" />
          ) : combined.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">Queue is currently empty.</p>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Token</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Service</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Issued</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {combined.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-mono font-bold text-indigo-700">
                          {t.token_number}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{t.student?.full_name}</div>
                          <div className="text-xs text-slate-500">{t.student?.student_roll_number}</div>
                        </TableCell>
                        <TableCell>{t.service?.name}</TableCell>
                        <TableCell>
                          <TokenModeBadge mode={t.mode} />
                        </TableCell>
                        <TableCell>
                          {t.priority_level > 0 ? (
                            <Badge variant="warning">L{t.priority_level}</Badge>
                          ) : (
                            <span className="text-xs text-slate-400">Standard</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <TokenStatusBadge status={t.status} />
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDateTime(t.created_at)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="divide-y divide-slate-100 md:hidden">
                {combined.map((t) => (
                  <div key={t.id} className="space-y-2 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-indigo-700">{t.token_number}</span>
                      <div className="flex items-center gap-1.5">
                        <TokenModeBadge mode={t.mode} />
                        <TokenStatusBadge status={t.status} />
                      </div>
                    </div>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <p className="font-medium text-slate-900">
                        {t.student?.full_name}{" "}
                        {t.student?.student_roll_number ? `(${t.student.student_roll_number})` : ""}
                      </p>
                      <p>{t.service?.name}</p>
                      <div className="flex items-center justify-between pt-1">
                        {t.priority_level > 0 ? (
                          <Badge variant="warning">Priority L{t.priority_level}</Badge>
                        ) : (
                          <span className="text-slate-400">Standard</span>
                        )}
                        <span className="text-slate-400">{formatDateTime(t.created_at)}</span>
                      </div>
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
