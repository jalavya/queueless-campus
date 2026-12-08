import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Ticket } from "lucide-react";
import { requirePageAuth } from "@/lib/auth";
import { formatDateTime } from "@/lib/utils";
import type { TokenWithRelations } from "@/types/database";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { TokenModeBadge, TokenStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";

async function MyTokensInner() {
  const ctx = await requirePageAuth(["student", "admin"]);

  const { data } = await ctx.supabase
    .from("tokens")
    .select(
      `
      *,
      department:departments(id, code, name, location, arrival_grace_minutes),
      service:services(id, code, name, avg_service_minutes),
      counter:counters!tokens_counter_id_fkey(id, name, counter_number, status)
    `
    )
    .eq("student_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<TokenWithRelations[]>();

  const tokens = data ?? [];
  const active = tokens.filter((t) => ["waiting", "called", "serving"].includes(t.status));
  const history = tokens.filter((t) => !["waiting", "called", "serving"].includes(t.status));

  const renderList = (list: TokenWithRelations[], emptyTitle: string, emptyDesc: string) =>
    list.length === 0 ? (
      <EmptyState
        icon={Ticket}
        title={emptyTitle}
        description={emptyDesc}
        action={
          <Button asChild>
            <Link href="/student/book">Book a Token</Link>
          </Button>
        }
      />
    ) : (
      <div className="grid gap-3">
        {list.map((t) => (
          <Card key={t.id}>
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-bold text-indigo-700">
                    {t.token_number}
                  </span>
                  <TokenStatusBadge status={t.status} />
                  <TokenModeBadge mode={t.mode} />
                </div>
                <p className="text-sm font-medium text-slate-900">
                  {t.department?.name} — {t.service?.name}
                </p>
                <p className="text-xs text-slate-500">
                  Issued {formatDateTime(t.created_at)}
                  {t.counter ? ` • ${t.counter.name}` : ""}
                </p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/student/tokens/${t.id}`}>
                  View Details
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Queue Tokens</h1>
          <p className="text-sm text-slate-600">
            Monitor active queues and inspect past campus service tokens.
          </p>
        </div>
        <Button asChild>
          <Link href="/student/book">New Token</Link>
        </Button>
      </div>

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">Active ({active.length})</TabsTrigger>
          <TabsTrigger value="history">History ({history.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="active">
          {renderList(
            active,
            "No active tokens",
            "You do not have any waiting, called, or serving tokens right now."
          )}
        </TabsContent>
        <TabsContent value="history">
          {renderList(
            history,
            "No token history yet",
            "Completed, cancelled, skipped, or expired tokens will appear here."
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function StudentTokensPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white" />}>
      <MyTokensInner />
    </Suspense>
  );
}
