"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, MapPin, Search, Users } from "lucide-react";
import { formatWaitDuration } from "@/lib/queue-math";
import { formatTime } from "@/lib/utils";
import type { Department, QueueMetrics, Service } from "@/types/database";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";

export interface DirectoryDepartment extends Department {
  services: Service[];
  metrics: QueueMetrics;
}

export function DepartmentsDirectory({
  departments,
}: {
  departments: DirectoryDepartment[];
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q) ||
        d.services.some((s) => s.name.toLowerCase().includes(q))
    );
  }, [departments, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Campus Departments</h1>
          <p className="text-sm text-slate-600">
            Browse active offices, view live wait times, and choose a service.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search department or service..."
            className="pl-9"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching departments"
          description="Try a different department name, code, or service keyword."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((dept) => (
            <Card key={dept.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="default" className="font-mono">
                    {dept.code}
                  </Badge>
                  <Badge variant={dept.metrics.active_counters > 0 ? "success" : "secondary"}>
                    {dept.metrics.active_counters} active counter
                    {dept.metrics.active_counters === 1 ? "" : "s"}
                  </Badge>
                </div>
                <CardTitle className="pt-2 text-lg">{dept.name}</CardTitle>
                <CardDescription className="line-clamp-2">{dept.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {dept.location || "Campus Main Building"}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {formatTime(dept.opening_time)} – {formatTime(dept.closing_time)}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    {dept.metrics.waiting_count} waiting &bull; Est.{" "}
                    {formatWaitDuration(dept.metrics.estimated_wait_minutes)}
                  </p>
                </div>

                <div className="flex gap-2 pt-2">
                  <Button variant="outline" size="sm" className="flex-1" asChild>
                    <Link href={`/student/departments/${dept.id}`}>Details</Link>
                  </Button>
                  <Button size="sm" className="flex-1" asChild>
                    <Link href={`/student/book?departmentId=${dept.id}`}>
                      Join Queue
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
