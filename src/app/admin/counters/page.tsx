"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import type { Counter, Department } from "@/types/database";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CounterStatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface CounterRow extends Counter {
  department?: { id: string; code: string; name: string };
  assignments?: Array<{ staff?: { id: string; full_name: string; email: string } }>;
}

export default function AdminCountersPage() {
  const [counters, setCounters] = useState<CounterRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [deptId, setDeptId] = useState("");
  const [name, setName] = useState("Counter 3");
  const [counterNumber, setCounterNumber] = useState("3");
  const [isPriority, setIsPriority] = useState(false);

  const load = useCallback(async () => {
    const [cRes, dRes] = await Promise.all([
      fetch("/api/admin/counters"),
      fetch("/api/admin/departments"),
    ]);
    const cJson = await cRes.json();
    const dJson = await dRes.json();
    if (cJson?.ok) setCounters(cJson.data.counters ?? []);
    if (dJson?.ok) {
      const depts: Department[] = dJson.data.departments ?? [];
      setDepartments(depts);
      if (!deptId && depts[0]) setDeptId(depts[0].id);
    }
  }, [deptId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/counters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          department_id: deptId,
          name,
          counter_number: Number(counterNumber),
          is_priority_counter: isPriority,
          status: "offline",
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to create counter");
        return;
      }
      toast.success("Counter created");
      setOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Counter Management</h1>
          <p className="text-sm text-slate-600">
            Create counters per department and inspect staff assignments.
          </p>
        </div>
        <Button onClick={() => setOpen(true)} className="w-full sm:w-auto">
          <Plus className="h-4 w-4" />
          Add Counter
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Campus Counters ({counters.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead>Counter</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Assigned Staff</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {counters.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      <Badge variant="outline" className="mr-2 font-mono">
                        {c.department?.code}
                      </Badge>
                      {c.department?.name}
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900">{c.name}</TableCell>
                    <TableCell>
                      {c.is_priority_counter ? (
                        <Badge variant="warning">Priority Desk</Badge>
                      ) : (
                        <span className="text-xs text-slate-500">Standard</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600">
                      {c.assignments && c.assignments.length > 0
                        ? c.assignments.map((a) => a.staff?.full_name).join(", ")
                        : "Unassigned"}
                    </TableCell>
                    <TableCell>
                      <CounterStatusBadge status={c.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="divide-y divide-slate-100 md:hidden">
            {counters.map((c) => (
              <div key={c.id} className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <Badge variant="outline" className="mr-1.5 font-mono text-[11px]">
                      {c.department?.code}
                    </Badge>
                    <span className="font-semibold text-slate-900">{c.name}</span>
                  </div>
                  <CounterStatusBadge status={c.status} />
                </div>
                <p className="text-xs text-slate-500">{c.department?.name}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Staff:{" "}
                    {c.assignments && c.assignments.length > 0
                      ? c.assignments.map((a) => a.staff?.full_name).join(", ")
                      : "Unassigned"}
                  </span>
                  {c.is_priority_counter ? <Badge variant="warning">Priority Desk</Badge> : null}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Department Counter</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Department</Label>
              <Select value={deptId} onChange={(e) => setDeptId(e.target.value)} required>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Counter Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Counter Number</Label>
                <Input
                  type="number"
                  value={counterNumber}
                  onChange={(e) => setCounterNumber(e.target.value)}
                  required
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isPriority}
                onChange={(e) => setIsPriority(e.target.checked)}
              />
              Designate as Priority Counter
            </label>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Create Counter
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
