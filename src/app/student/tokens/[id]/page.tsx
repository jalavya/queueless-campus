import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requirePageAuth } from "@/lib/auth";
import { LiveTokenTracker } from "@/components/student/live-token-tracker";
import type { TokenEvent, TokenWithRelations } from "@/types/database";

async function TokenDetailInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requirePageAuth(["student", "admin"]);

  const { data: token } = await ctx.supabase
    .from("tokens")
    .select(
      `
      *,
      department:departments(id, code, name, location, arrival_grace_minutes),
      service:services(id, code, name, avg_service_minutes),
      counter:counters!tokens_counter_id_fkey(id, name, counter_number, status)
    `
    )
    .eq("id", id)
    .single<TokenWithRelations>();

  if (!token) {
    notFound();
  }

  const [{ data: posEta }, { data: events }] = await Promise.all([
    ctx.supabase.rpc("get_token_position_and_eta", { p_token_id: id }),
    ctx.supabase
      .from("token_events")
      .select("*")
      .eq("token_id", id)
      .order("created_at", { ascending: true })
      .returns<TokenEvent[]>(),
  ]);

  return (
    <LiveTokenTracker
      initialToken={token}
      initialPositionEta={
        (posEta as {
          position: number | null;
          estimated_wait_minutes: number | null;
          active_counters?: number;
        } | null) ?? { position: null, estimated_wait_minutes: null }
      }
      initialEvents={events ?? []}
    />
  );
}

export default function StudentTokenDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-white" />}>
      <TokenDetailInner params={params} />
    </Suspense>
  );
}
