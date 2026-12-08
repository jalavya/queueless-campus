"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Download,
  Loader2,
  Plus,
  QrCode,
  ShieldOff,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { formatTime } from "@/lib/utils";
import type { Department, DepartmentQR, Service } from "@/types/database";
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

interface DepartmentRow extends Department {
  services_count: number;
  counters_count: number;
  tokens_count: number;
  is_seeded: boolean;
  is_safe_to_delete: boolean;
}

interface EnrichedQR extends DepartmentQR {
  scan_url: string;
  qr_data_url: string;
  department?: { id: string; code: string; name: string };
  service?: { id: string; code: string; name: string } | null;
}

export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [qrCodes, setQrCodes] = useState<EnrichedQR[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "archived">("all");
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  // Create/Edit Dept dialog
  const [deptOpen, setDeptOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentRow | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [openingTime, setOpeningTime] = useState("09:00");
  const [closingTime, setClosingTime] = useState("17:00");
  const [maxDaily, setMaxDaily] = useState("500");
  const [maxConcurrent, setMaxConcurrent] = useState("100");
  const [graceMins, setGraceMins] = useState("10");
  const [allowRemote, setAllowRemote] = useState(true);
  const [savingDept, setSavingDept] = useState(false);

  // Confirm Archive / Restore / Delete dialog
  const [confirmAction, setConfirmAction] = useState<{
    type: "archive" | "activate" | "delete";
    dept: DepartmentRow;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // QR Dialog
  const [qrDept, setQrDept] = useState<DepartmentRow | null>(null);
  const [qrLabel, setQrLabel] = useState("Main Service Desk QR");
  const [qrServiceId, setQrServiceId] = useState("");
  const [creatingQr, setCreatingQr] = useState(false);

  const loadAll = useCallback(async () => {
    setApiError(null);
    try {
      const [dRes, sRes, qRes] = await Promise.all([
        fetch("/api/admin/departments"),
        fetch("/api/admin/services"),
        fetch("/api/admin/qr"),
      ]);
      const dJson = await dRes.json();
      const sJson = await sRes.json();
      const qJson = await qRes.json();
      if (dJson?.ok) {
        setDepartments(dJson.data.departments ?? []);
      } else {
        setApiError(dJson?.error?.message ?? "Failed to load departments");
      }
      if (sJson?.ok) setServices(sJson.data.services ?? []);
      if (qJson?.ok) setQrCodes(qJson.data.qrCodes ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadAll();
    }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  const filteredDepartments = useMemo(() => {
    if (statusFilter === "active") return departments.filter((d) => d.is_active);
    if (statusFilter === "archived") return departments.filter((d) => !d.is_active);
    return departments;
  }, [departments, statusFilter]);

  function openCreateDept() {
    setEditingDept(null);
    setCode("");
    setName("");
    setSlug("");
    setDescription("");
    setLocation("");
    setOpeningTime("09:00");
    setClosingTime("17:00");
    setMaxDaily("500");
    setMaxConcurrent("100");
    setGraceMins("10");
    setAllowRemote(true);
    setDeptOpen(true);
  }

  function openEditDept(dept: DepartmentRow) {
    setEditingDept(dept);
    setCode(dept.code);
    setName(dept.name);
    setSlug(dept.slug);
    setDescription(dept.description);
    setLocation(dept.location);
    setOpeningTime(dept.opening_time.slice(0, 5));
    setClosingTime(dept.closing_time.slice(0, 5));
    setMaxDaily(String(dept.max_daily_tokens));
    setMaxConcurrent(String(dept.max_concurrent_queue));
    setGraceMins(String(dept.arrival_grace_minutes));
    setAllowRemote(dept.allow_remote_tokens);
    setDeptOpen(true);
  }

  async function saveDepartment(e: React.FormEvent) {
    e.preventDefault();
    setSavingDept(true);
    try {
      const payload = {
        ...(editingDept ? { id: editingDept.id } : {}),
        code: code.toUpperCase(),
        name,
        slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        description,
        location,
        opening_time: openingTime,
        closing_time: closingTime,
        max_daily_tokens: Number(maxDaily),
        max_concurrent_queue: Number(maxConcurrent),
        arrival_grace_minutes: Number(graceMins),
        allow_remote_tokens: allowRemote,
        is_active: editingDept ? editingDept.is_active : true,
      };
      const res = await fetch("/api/admin/departments", {
        method: editingDept ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to save department");
        return;
      }
      toast.success(editingDept ? "Department updated" : "Department created");
      setDeptOpen(false);
      await loadAll();
    } finally {
      setSavingDept(false);
    }
  }

  async function executeConfirmedAction() {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      const { type, dept } = confirmAction;
      if (type === "delete") {
        const res = await fetch(`/api/admin/departments?id=${encodeURIComponent(dept.id)}`, {
          method: "DELETE",
        });
        const json = await res.json();
        if (!json.ok) {
          toast.error(json.error?.message ?? "Failed to delete department");
          return;
        }
        toast.success(`${dept.name} permanently deleted`);
      } else {
        const nextActive = type === "activate";
        const res = await fetch("/api/admin/departments", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: dept.id, is_active: nextActive }),
        });
        const json = await res.json();
        if (!json.ok) {
          toast.error(json.error?.message ?? "Failed to update department status");
          return;
        }
        toast.success(
          nextActive ? `${dept.name} reactivated` : `${dept.name} deactivated & archived`
        );
      }
      setConfirmAction(null);
      await loadAll();
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleCreateQr(e: React.FormEvent) {
    e.preventDefault();
    if (!qrDept) return;
    setCreatingQr(true);
    try {
      const res = await fetch("/api/admin/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          department_id: qrDept.id,
          service_id: qrServiceId || null,
          label: qrLabel,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to generate QR");
        return;
      }
      toast.success("New QR code generated");
      await loadAll();
    } finally {
      setCreatingQr(false);
    }
  }

  async function handleRevokeQr(qrId: string) {
    const res = await fetch("/api/admin/qr", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: qrId }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Failed to revoke QR");
      return;
    }
    toast.success("QR code revoked");
    await loadAll();
  }

  const deptQrs = qrDept ? qrCodes.filter((q) => q.department_id === qrDept.id) : [];
  const deptServices = qrDept ? services.filter((s) => s.department_id === qrDept.id) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Departments &amp; QR Codes</h1>
          <p className="text-sm text-slate-600">
            Configure opening hours, capacity limits, archiving, and revocable on-site QR codes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "archived")}
            className="w-40"
            aria-label="Filter departments by status"
          >
            <option value="all">All ({departments.length})</option>
            <option value="active">
              Active ({departments.filter((d) => d.is_active).length})
            </option>
            <option value="archived">
              Archived ({departments.filter((d) => !d.is_active).length})
            </option>
          </Select>
          <Button onClick={openCreateDept}>
            <Plus className="h-4 w-4" />
            Add Department
          </Button>
        </div>
      </div>

      {apiError ? <Alert variant="destructive">{apiError}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>Campus Departments ({filteredDepartments.length})</CardTitle>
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
                      <TableHead>Department</TableHead>
                      <TableHead>Hours</TableHead>
                      <TableHead>Linked Records</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDepartments.map((d) => (
                      <TableRow key={d.id} className={!d.is_active ? "bg-slate-50/70 opacity-80" : ""}>
                        <TableCell className="font-mono font-bold text-indigo-700">
                          <div>{d.code}</div>
                          {d.is_seeded ? (
                            <span className="text-[10px] font-normal text-slate-400">seed.sql</span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold text-slate-900">{d.name}</div>
                          <div className="text-xs text-slate-500">{d.location}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>
                            {formatTime(d.opening_time)} – {formatTime(d.closing_time)}
                          </div>
                          <div className="text-slate-400">
                            Cap: {d.max_daily_tokens}/day · {d.arrival_grace_minutes}m grace
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-slate-600">
                          {d.services_count} svc · {d.counters_count} cnt · {d.tokens_count} tok
                        </TableCell>
                        <TableCell>
                          <Badge variant={d.is_active ? "success" : "secondary"}>
                            {d.is_active ? "Active" : "Archived"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-1.5 whitespace-nowrap">
                          <Button variant="outline" size="sm" onClick={() => setQrDept(d)}>
                            <QrCode className="h-3.5 w-3.5" />
                            QR
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => openEditDept(d)}>
                            Edit
                          </Button>
                          {d.is_active ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setConfirmAction({ type: "archive", dept: d })}
                            >
                              <Archive className="h-3.5 w-3.5 text-amber-600" />
                              Archive
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setConfirmAction({ type: "activate", dept: d })}
                            >
                              <ArchiveRestore className="h-3.5 w-3.5 text-emerald-600" />
                              Restore
                            </Button>
                          )}
                          {d.is_safe_to_delete ? (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setConfirmAction({ type: "delete", dept: d })}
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
                {filteredDepartments.map((d) => (
                  <div
                    key={d.id}
                    className={`space-y-3 p-4 ${!d.is_active ? "bg-slate-50/70 opacity-85" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-indigo-700">{d.code}</span>
                          {d.is_seeded ? (
                            <span className="text-[10px] text-slate-400">seed.sql</span>
                          ) : null}
                        </div>
                        <p className="font-semibold text-slate-900">{d.name}</p>
                        <p className="text-xs text-slate-500">{d.location}</p>
                      </div>
                      <Badge variant={d.is_active ? "success" : "secondary"}>
                        {d.is_active ? "Active" : "Archived"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-600">
                      <span>
                        {formatTime(d.opening_time)} – {formatTime(d.closing_time)}
                      </span>
                      <span>
                        {d.services_count} svc · {d.counters_count} cnt · {d.tokens_count} tok
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" className="flex-1" onClick={() => setQrDept(d)}>
                        <QrCode className="h-3.5 w-3.5" />
                        QR
                      </Button>
                      <Button variant="outline" size="sm" className="flex-1" onClick={() => openEditDept(d)}>
                        Edit
                      </Button>
                      {d.is_active ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => setConfirmAction({ type: "archive", dept: d })}
                        >
                          <Archive className="h-3.5 w-3.5 text-amber-600" />
                          Archive
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1"
                          onClick={() => setConfirmAction({ type: "activate", dept: d })}
                        >
                          <ArchiveRestore className="h-3.5 w-3.5 text-emerald-600" />
                          Restore
                        </Button>
                      )}
                      {d.is_safe_to_delete ? (
                        <Button
                          variant="destructive"
                          size="sm"
                          className="w-full"
                          onClick={() => setConfirmAction({ type: "delete", dept: d })}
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

      {/* Department Create/Edit Dialog */}
      <Dialog open={deptOpen} onOpenChange={setDeptOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingDept ? "Edit Department" : "Create Department"}</DialogTitle>
            <DialogDescription>Configure hours, queue limits, and check-in rules.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveDepartment} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Code</Label>
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="ACC"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Accounts"
                  required
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Slug</Label>
                <Input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="accounts"
                />
              </div>
              <div className="space-y-1">
                <Label>Location</Label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Admin Block, Room 101"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Opening Time</Label>
                <Input
                  type="time"
                  value={openingTime}
                  onChange={(e) => setOpeningTime(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Closing Time</Label>
                <Input
                  type="time"
                  value={closingTime}
                  onChange={(e) => setClosingTime(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Max Daily</Label>
                <Input
                  type="number"
                  value={maxDaily}
                  onChange={(e) => setMaxDaily(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Max Queue</Label>
                <Input
                  type="number"
                  value={maxConcurrent}
                  onChange={(e) => setMaxConcurrent(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Grace (min)</Label>
                <Input
                  type="number"
                  value={graceMins}
                  onChange={(e) => setGraceMins(e.target.value)}
                  required
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={allowRemote}
                onChange={(e) => setAllowRemote(e.target.checked)}
              />
              Allow remote token generation
            </label>
            <Button type="submit" className="w-full" disabled={savingDept}>
              {savingDept ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editingDept ? "Save Changes" : "Create Department"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog for Archive / Restore / Delete */}
      <Dialog open={Boolean(confirmAction)} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.type === "delete"
                ? `Permanently delete ${confirmAction.dept.name}?`
                : confirmAction?.type === "archive"
                ? `Archive ${confirmAction.dept.name}?`
                : `Restore ${confirmAction?.dept.name}?`}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.type === "delete"
                ? "This department has no linked services, counters, or tokens. Permanent deletion cannot be undone."
                : confirmAction?.type === "archive"
                ? `Deactivating hides ${confirmAction.dept.name} from students and new bookings while safely preserving all ${confirmAction.dept.services_count} service(s), ${confirmAction.dept.counters_count} counter(s), and ${confirmAction.dept.tokens_count} historical token(s).`
                : "Restoring makes this department visible to students and eligible for queue bookings again."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setConfirmAction(null)} disabled={confirmBusy}>
              Cancel
            </Button>
            <Button
              variant={confirmAction?.type === "delete" ? "destructive" : "default"}
              onClick={executeConfirmedAction}
              disabled={confirmBusy}
            >
              {confirmBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {confirmAction?.type === "delete"
                ? "Confirm Delete"
                : confirmAction?.type === "archive"
                ? "Confirm Archive"
                : "Confirm Restore"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* QR Code Manager Dialog */}
      <Dialog open={Boolean(qrDept)} onOpenChange={(open) => !open && setQrDept(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Department QR Codes — {qrDept?.name}</DialogTitle>
            <DialogDescription>
              Generate unguessable, revocable QR posters for on-site verification.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateQr} className="grid gap-3 sm:grid-cols-3 items-end">
            <div className="space-y-1">
              <Label>Desk Label</Label>
              <Input
                value={qrLabel}
                onChange={(e) => setQrLabel(e.target.value)}
                placeholder="Entrance Standee"
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Service Scope (Optional)</Label>
              <Select value={qrServiceId} onChange={(e) => setQrServiceId(e.target.value)}>
                <option value="">All Department Services</option>
                {deptServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" disabled={creatingQr}>
              {creatingQr ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Generate QR
            </Button>
          </form>

          <div className="space-y-3 pt-2">
            {deptQrs.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                No QR codes created for this department yet.
              </p>
            ) : (
              deptQrs.map((qr) => (
                <div
                  key={qr.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qr.qr_data_url}
                      alt={qr.label}
                      className="h-20 w-20 rounded-lg border border-slate-200"
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-sm text-slate-900">{qr.label}</p>
                        <Badge variant={qr.is_active ? "success" : "destructive"}>
                          {qr.is_active ? "Active" : "Revoked"}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        {qr.service ? `Service: ${qr.service.name}` : "All Services"}
                      </p>
                      <p className="font-mono text-[11px] text-slate-400 break-all">
                        {qr.scan_url}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <a
                      href={qr.qr_data_url}
                      download={`${qrDept?.code ?? "dept"}-${qr.label.replace(/\s+/g, "-")}.png`}
                      className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PNG
                    </a>
                    {qr.is_active ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleRevokeQr(qr.id)}
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
