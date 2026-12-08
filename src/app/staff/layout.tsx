import { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth";
import { PortalShell } from "@/components/shared/portal-shell";

export const instant = false;

async function StaffLayoutInner({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageAuth(["staff", "admin"]);

  return (
    <PortalShell profile={ctx.profile} initialUnreadCount={0}>
      {children}
    </PortalShell>
  );
}

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
        </div>
      }
    >
      <StaffLayoutInner>{children}</StaffLayoutInner>
    </Suspense>
  );
}
