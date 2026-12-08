"use client";

import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { formatDateTime } from "@/lib/utils";
import type { Profile } from "@/types/database";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<Profile[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/students${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`
      );
      const json = await res.json();
      if (json?.ok) setStudents(json.data.students ?? []);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  async function toggleStatus(student: Profile) {
    const res = await fetch("/api/admin/students", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student_id: student.id, is_active: !student.is_active }),
    });
    if ((await res.json())?.ok) {
      toast.success("Student account status updated");
      await load();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Student Accounts</h1>
          <p className="text-sm text-slate-600">
            Search registered college students and manage account access.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, email, or roll no..."
            className="pl-9"
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Registered Students ({students.length})</CardTitle>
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
                      <TableHead>Name</TableHead>
                      <TableHead>Roll / ID</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-semibold text-slate-900">{s.full_name}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {s.student_roll_number ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600">{s.email}</TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {formatDateTime(s.created_at)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={s.is_active ? "success" : "destructive"}>
                            {s.is_active ? "Active" : "Suspended"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button variant="outline" size="sm" onClick={() => toggleStatus(s)}>
                            {s.is_active ? "Suspend" : "Restore"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="divide-y divide-slate-100 md:hidden">
                {students.map((s) => (
                  <div key={s.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{s.full_name}</p>
                        <p className="text-xs text-slate-500 truncate">{s.email}</p>
                      </div>
                      <Badge variant={s.is_active ? "success" : "destructive"}>
                        {s.is_active ? "Active" : "Suspended"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-mono">{s.student_roll_number ?? "No Roll ID"}</span>
                      <span>Joined {formatDateTime(s.created_at)}</span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => toggleStatus(s)}
                    >
                      {s.is_active ? "Suspend Account" : "Restore Account"}
                    </Button>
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
