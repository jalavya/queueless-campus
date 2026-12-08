import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import { PortalShell } from "@/components/shared/portal-shell";

export const instant = false;

async function StudentLayoutInner({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageAuth(["student", "admin"]);

  const { count } = await ctx.supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("user_id", ctx.userId)
    .eq("is_read", false);

  return (
    <PortalShell profile={ctx.profile} initialUnreadCount={count ?? 0}>
      {children}
    </PortalShell>
  );
}

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        </div>
      }
    >
      <StudentLayoutInner>{children}</StudentLayoutInner>
    </Suspense>
  );
}
