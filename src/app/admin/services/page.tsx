"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Department, Service } from "@/types/database";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface ServiceRow extends Service {
  department?: { id: string; code: string; name: string };
  tokens_count: number;
  is_safe_to_delete: boolean;
}

export default function AdminServicesPage() {
  const [services, setServices] = useState<ServiceRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [filterDept, setFilterDept] = useState("");
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  // Create / Edit Dialog
  const [open, setOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceRow | null>(null);
  const [saving, setSaving] = useState(false);

  const [deptId, setDeptId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [avgMinutes, setAvgMinutes] = useState("8");
  const [priorityAllowed, setPriorityAllowed] = useState(true);
  const [requiresDocs, setRequiresDocs] = useState(false);

  // Confirm Disable / Enable / Delete Dialog
  const [confirmAction, setConfirmAction] = useState<{
    type: "disable" | "enable" | "delete";
    service: ServiceRow;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const load = useCallback(async () => {
    setApiError(null);
    try {
      const [sRes, dRes] = await Promise.all([
        fetch(`/api/admin/services${filterDept ? `?departmentId=${filterDept}` : ""}`),
        fetch("/api/admin/departments"),
      ]);
      const sJson = await sRes.json();
      const dJson = await dRes.json();
      if (sJson?.ok) {
        setServices(sJson.data.services ?? []);
      } else {
        setApiError(sJson?.error?.message ?? "Failed to load services");
      }
      if (dJson?.ok) {
        const depts: Department[] = dJson.data.departments ?? [];
        setDepartments(depts);
        setDeptId((prev) => prev || depts[0]?.id || "");
      }
    } finally {
      setLoading(false);
    }
  }, [filterDept]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  function openCreate() {
    setEditingService(null);
    setDeptId(filterDept || departments[0]?.id || "");
    setCode("");
    setName("");
    setDescription("");
    setAvgMinutes("8");
    setPriorityAllowed(true);
    setRequiresDocs(false);
    setOpen(true);
  }

  function openEdit(svc: ServiceRow) {
    setEditingService(svc);
    setDeptId(svc.department_id);
    setCode(svc.code);
    setName(svc.name);
    setDescription(svc.description);
    setAvgMinutes(String(svc.avg_service_minutes));
    setPriorityAllowed(svc.priority_allowed);
    setRequiresDocs(svc.requires_documents);
    setOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!deptId) {
      toast.error("Select a department first");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...(editingService ? { id: editingService.id } : {}),
        department_id: deptId,
        code: code.toUpperCase(),
        name,
        description,
        avg_service_minutes: Number(avgMinutes),
        priority_allowed: priorityAllowed,
        requires_documents: requiresDocs,
        is_active: editingService ? editingService.is_active : true,
      };
      const res = await fetch("/api/admin/services", {
        method: editingService ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to save service");
        return;
      }
      toast.success(editingService ? "Service updated" : "Service created");
      setOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function executeConfirm() {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      const { type, service } = confirmAction;
      if (type === "delete") {
        const res = await fetch(`/api/admin/services?id=${encodeURIComponent(service.id)}`, {
          method: "DELETE",
        });
        const json = await res.json();
        if (!json.ok) {
          toast.error(json.error?.message ?? "Failed to delete service");
          return;
        }
        toast.success(`${service.name} deleted`);
      } else {
        const nextActive = type === "enable";
        const res = await fetch("/api/admin/services", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: service.id, is_active: nextActive }),
        });
        const json = await res.json();
        if (!json.ok) {
          toast.error(json.error?.message ?? "Failed to update service");
          return;
        }
        toast.success(nextActive ? `${service.name} enabled` : `${service.name} disabled`);
      }
      setConfirmAction(null);
      await load();
    } finally {
      setConfirmBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Service Management</h1>
          <p className="text-sm text-slate-600">
            Configure service durations, document requirements, and priority eligibility.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Select value={filterDept} onChange={(e) => setFilterDept(e.target.value)} className="w-full sm:w-48">
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Button onClick={openCreate} disabled={departments.length === 0} className="w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            Add Service
          </Button>
        </div>
      </div>

      {apiError ? <Alert variant="destructive">{apiError}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>Services ({services.length})</CardTitle>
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
                      <TableHead>Code</TableHead>
                      <TableHead>Service Name</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Avg Duration</TableHead>
                      <TableHead>Rules</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {services.map((s) => (
                      <TableRow key={s.id} className={!s.is_active ? "bg-slate-50/70 opacity-80" : ""}>
                        <TableCell className="font-mono font-semibold text-indigo-700">{s.code}</TableCell>
                        <TableCell>
                          <div className="font-medium text-slate-900">{s.name}</div>
                          <div className="text-xs text-slate-500">{s.description}</div>
                        </TableCell>
                        <TableCell>{s.department?.name ?? "—"}</TableCell>
                        <TableCell>{s.avg_service_minutes} min</TableCell>
                        <TableCell className="space-x-1">
                          {s.priority_allowed ? <Badge variant="default">Priority OK</Badge> : null}
                          {s.requires_documents ? <Badge variant="warning">Docs Req</Badge> : null}
                        </TableCell>
                        <TableCell>
                          <Badge variant={s.is_active ? "success" : "secondary"}>
                            {s.is_active ? "Active" : "Disabled"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-1.5 whitespace-nowrap">
                          <Button variant="outline" size="sm" onClick={() => openEdit(s)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setConfirmAction({
                                type: s.is_active ? "disable" : "enable",
                                service: s,
                              })
                            }
                          >
                            {s.is_active ? "Disable" : "Enable"}
                          </Button>
                          {s.is_safe_to_delete ? (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setConfirmAction({ type: "delete", service: s })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </Button>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="divide-y divide-slate-100 md:hidden">
                {services.map((s) => (
                  <div
                    key={s.id}
                    className={`space-y-3 p-4 ${!s.is_active ? "bg-slate-50/70 opacity-85" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-indigo-700">{s.code}</span>
                        <p className="font-semibold text-slate-900">{s.name}</p>
                        <p className="text-xs text-slate-500">{s.department?.name ?? "—"}</p>
                      </div>
                      <Badge variant={s.is_active ? "success" : "secondary"}>
                        {s.is_active ? "Active" : "Disabled"}
                      </Badge>
                    </div>
                    {s.description ? (
                      <p className="text-xs text-slate-600">{s.description}</p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                      <span>~{s.avg_service_minutes} min</span>
                      {s.priority_allowed ? <Badge variant="default">Priority OK</Badge> : null}
                      {s.requires_documents ? <Badge variant="warning">Docs Req</Badge> : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(s)}>
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() =>
                          setConfirmAction({
                            type: s.is_active ? "disable" : "enable",
                            service: s,
                          })
                        }
                      >
                        {s.is_active ? "Disable" : "Enable"}
                      </Button>
                      {s.is_safe_to_delete ? (
                        <Button
                          variant="destructive"
                          size="sm"
                          className="w-full"
                          onClick={() => setConfirmAction({ type: "delete", service: s })}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingService ? "Edit Service" : "Create Service"}</DialogTitle>
            <DialogDescription>
              Assign the service to a department and configure average wait estimates.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Department</Label>
              <Select value={deptId} onChange={(e) => setDeptId(e.target.value)} required>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Service Code</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="FEE-PAY"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Avg Minutes</Label>
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={avgMinutes}
                  onChange={(e) => setAvgMinutes(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={priorityAllowed}
                onChange={(e) => setPriorityAllowed(e.target.checked)}
              />
              Allow priority tokens
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={requiresDocs}
                onChange={(e) => setRequiresDocs(e.target.checked)}
              />
              Requires physical documents
            </label>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editingService ? "Save Service Changes" : "Create Service"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(confirmAction)} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.type === "delete"
                ? `Delete ${confirmAction.service.name}?`
                : confirmAction?.type === "disable"
                ? `Disable ${confirmAction.service.name}?`
                : `Enable ${confirmAction?.service.name}?`}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.type === "delete"
                ? "This service has no linked queue tokens and will be permanently removed."
                : confirmAction?.type === "disable"
                ? "Disabling hides this service from new student token requests while keeping historical token records intact."
                : "Enabling makes this service available for student queue bookings again."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setConfirmAction(null)} disabled={confirmBusy}>
              Cancel
            </Button>
            <Button
              variant={confirmAction?.type === "delete" ? "destructive" : "default"}
              onClick={executeConfirm}
              disabled={confirmBusy}
            >
              {confirmBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirm
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
