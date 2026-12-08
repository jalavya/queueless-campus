"use client";

import { useCallback, useEffect, useState } from "react";
import { ArchiveRestore, Loader2, Pencil, Plus, UserMinus } from "lucide-react";
import { toast } from "sonner";
import type { Counter, Department, Profile } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

interface StaffRow extends Profile {
  department?: { id: string; code: string; name: string } | null;
  counters?: Array<{ id: string; name: string; counter_number: number }>;
}

export default function AdminStaffPage() {
  const [activeStaff, setActiveStaff] = useState<StaffRow[]>([]);
  const [archivedStaff, setArchivedStaff] = useState<StaffRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [counters, setCounters] = useState<Counter[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  // Create Staff Dialog
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [deptId, setDeptId] = useState("");
  const [selectedCounters, setSelectedCounters] = useState<string[]>([]);

  // Edit / Restore Assignment Dialog
  const [editingMember, setEditingMember] = useState<StaffRow | null>(null);
  const [editDeptId, setEditDeptId] = useState("");
  const [editCounters, setEditCounters] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Remove Staff Confirmation Dialog
  const [removingMember, setRemovingMember] = useState<StaffRow | null>(null);
  const [removingBusy, setRemovingBusy] = useState(false);

  const load = useCallback(async () => {
    setApiError(null);
    try {
      const [sRes, dRes, cRes] = await Promise.all([
        fetch("/api/admin/staff"),
        fetch("/api/admin/departments"),
        fetch("/api/admin/counters"),
      ]);
      const sJson = await sRes.json();
      const dJson = await dRes.json();
      const cJson = await cRes.json();

      if (sJson?.ok) {
        setActiveStaff(sJson.data.activeStaff ?? sJson.data.staff ?? []);
        setArchivedStaff(sJson.data.archivedStaff ?? []);
      } else {
        setApiError(sJson?.error?.message ?? "Failed to load staff");
      }
      if (dJson?.ok) {
        const depts: Department[] = dJson.data.departments ?? [];
        setDepartments(depts);
        setDeptId((prev) => prev || depts[0]?.id || "");
      }
      if (cJson?.ok) setCounters(cJson.data.counters ?? []);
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

  const deptCounters = counters.filter((c) => c.department_id === deptId);
  const editDeptCounters = counters.filter((c) => c.department_id === editDeptId);

  function toggleCounterSelection(id: string) {
    setSelectedCounters((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleEditCounter(id: string) {
    setEditCounters((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function openEditDialog(member: StaffRow) {
    setEditingMember(member);
    setEditDeptId(member.department_id || departments[0]?.id || "");
    setEditCounters((member.counters ?? []).map((c) => c.id));
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          phone,
          department_id: deptId,
          counter_ids: selectedCounters,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to create staff account");
        return;
      }
      toast.success("Staff account created and assigned");
      setOpen(false);
      setFullName("");
      setEmail("");
      setPassword("");
      setPhone("");
      setSelectedCounters([]);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    setSavingEdit(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staff_id: editingMember.id,
          department_id: editDeptId || null,
          counter_ids: editCounters,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to update assignments");
        return;
      }
      toast.success(
        editingMember.is_active
          ? "Staff assignments updated"
          : `${editingMember.full_name} restored to active staff`
      );
      setEditingMember(null);
      await load();
    } finally {
      setSavingEdit(false);
    }
  }

  async function toggleActive(member: StaffRow) {
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ staff_id: member.id, is_active: !member.is_active }),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Failed to update staff status");
      return;
    }
    toast.success(member.is_active ? "Staff account deactivated" : "Staff account activated");
    await load();
  }

  async function confirmRemoveStaff() {
    if (!removingMember) return;
    setRemovingBusy(true);
    try {
      const res = await fetch(`/api/admin/staff?id=${encodeURIComponent(removingMember.id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to remove staff member");
        return;
      }
      toast.success(
        `${removingMember.full_name} removed from active staff and counter assignments`
      );
      setRemovingMember(null);
      await load();
    } finally {
      setRemovingBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Staff Management</h1>
          <p className="text-sm text-slate-600">
            Provision staff accounts, manage counter assignments, deactivate, or safely archive
            staff while preserving audit history.
          </p>
        </div>
        <Button onClick={() => setOpen(true)} className="w-full sm:w-auto">
          <Plus className="h-4 w-4" />
          Add Staff Account
        </Button>
      </div>

      {apiError ? <Alert variant="destructive">{apiError}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>Active &amp; Assigned Staff ({activeStaff.length})</CardTitle>
          <CardDescription>
            Deactivate pauses sign-in while retaining counter assignments. Remove Staff unassigns
            counters and moves the member to Archived Staff.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="h-48 animate-pulse bg-slate-50" />
          ) : activeStaff.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No active staff members yet.</p>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Assigned Counters</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeStaff.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="font-semibold text-slate-900">{m.full_name}</TableCell>
                        <TableCell className="text-xs text-slate-600">{m.email}</TableCell>
                        <TableCell>{m.department?.name ?? "Unassigned"}</TableCell>
                        <TableCell className="text-xs">
                          {m.counters && m.counters.length > 0
                            ? m.counters.map((c) => c.name).join(", ")
                            : "None"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={m.is_active ? "success" : "secondary"}>
                            {m.is_active ? "Active" : "Deactivated"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right space-x-1.5 whitespace-nowrap">
                          <Button variant="outline" size="sm" onClick={() => openEditDialog(m)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Assign
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => toggleActive(m)}>
                            {m.is_active ? "Deactivate" : "Activate"}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => setRemovingMember(m)}
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            Remove
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {activeStaff.map((m) => (
                  <div key={m.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{m.full_name}</p>
                        <p className="text-xs text-slate-500 truncate">{m.email}</p>
                      </div>
                      <Badge variant={m.is_active ? "success" : "secondary"}>
                        {m.is_active ? "Active" : "Deactivated"}
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-600 space-y-1">
                      <p>
                        <span className="font-medium text-slate-700">Department:</span>{" "}
                        {m.department?.name ?? "Unassigned"}
                      </p>
                      <p>
                        <span className="font-medium text-slate-700">Counters:</span>{" "}
                        {m.counters && m.counters.length > 0
                          ? m.counters.map((c) => c.name).join(", ")
                          : "None"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => openEditDialog(m)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Assign
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => toggleActive(m)}
                      >
                        {m.is_active ? "Deactivate" : "Activate"}
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        className="w-full"
                        onClick={() => setRemovingMember(m)}
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Remove Staff
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Archived Staff Section */}
      {archivedStaff.length > 0 ? (
        <Card className="border-slate-200/90 bg-slate-50/50">
          <CardHeader>
            <CardTitle className="text-base">
              Archived Staff ({archivedStaff.length})
            </CardTitle>
            <CardDescription>
              Removed from active counters and access while preserving historical queue actions and
              token audit logs.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y divide-slate-200">
              {archivedStaff.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-slate-800 truncate">{m.full_name}</p>
                      <Badge variant="secondary">Archived</Badge>
                    </div>
                    <p className="text-xs text-slate-500 truncate">{m.email}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => openEditDialog(m)}>
                    <ArchiveRestore className="h-3.5 w-3.5 text-emerald-600" />
                    Restore &amp; Assign
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Create Staff Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Staff Account</DialogTitle>
            <DialogDescription>
              Requires <code>SUPABASE_SERVICE_ROLE_KEY</code> on the server.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateStaff} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Full Name</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>College Staff Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Temporary Password</Label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Department</Label>
              <Select
                value={deptId}
                onChange={(e) => {
                  setDeptId(e.target.value);
                  setSelectedCounters([]);
                }}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Assign Counters</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {deptCounters.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCounters.includes(c.id)}
                      onChange={() => toggleCounterSelection(c.id)}
                    />
                    {c.name}
                  </label>
                ))}
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Create Staff Member
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit / Restore Assignment Dialog */}
      <Dialog open={Boolean(editingMember)} onOpenChange={(o) => !o && setEditingMember(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingMember?.is_active ? "Edit Assignments" : "Restore & Assign Staff"} —{" "}
              {editingMember?.full_name}
            </DialogTitle>
            <DialogDescription>
              Assign department and counter access for this staff member.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAssignment} className="space-y-3.5">
            <div className="space-y-1">
              <Label>Department</Label>
              <Select
                value={editDeptId}
                onChange={(e) => {
                  setEditDeptId(e.target.value);
                  setEditCounters([]);
                }}
                required
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Assigned Counters</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {editDeptCounters.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={editCounters.includes(c.id)}
                      onChange={() => toggleEditCounter(c.id)}
                    />
                    {c.name}
                  </label>
                ))}
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={savingEdit}>
              {savingEdit ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save &amp; Activate
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove Staff Confirmation Dialog */}
      <Dialog open={Boolean(removingMember)} onOpenChange={(o) => !o && setRemovingMember(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {removingMember?.full_name} from Active Staff?</DialogTitle>
            <DialogDescription>
              This will revoke sign-in access, unassign all counters, and move this staff member to
              Archived Staff. All historical tokens, queue events, and audit logs remain preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={() => setRemovingMember(null)}
              disabled={removingBusy}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={confirmRemoveStaff}
              disabled={removingBusy}
            >
              {removingBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Confirm Remove Staff
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
