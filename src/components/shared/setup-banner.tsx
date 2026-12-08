import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Alert } from "@/components/ui/alert";

export function SetupBanner() {
  return (
    <Alert variant="warning" className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div>
          <p className="font-semibold text-amber-950">Supabase Backend Not Connected</p>
          <p className="text-xs text-amber-900/90 mt-0.5">
            Set <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,
            and <code>SUPABASE_SERVICE_ROLE_KEY</code> in <code>.env.local</code>, then apply the
            SQL migrations in <code>supabase/migrations/</code>.
          </p>
        </div>
      </div>
      <Link
        href="/setup"
        className="shrink-0 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800"
      >
        Setup Guide
      </Link>
    </Alert>
  );
}
