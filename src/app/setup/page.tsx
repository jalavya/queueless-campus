import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, Database, KeyRound, ShieldAlert } from "lucide-react";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

async function ProfileIssueAlert({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ issue?: string; detail?: string }>;
}) {
  const sp = await searchParamsPromise;
  if (sp.issue !== "profile") return null;

  return (
    <Alert variant="destructive" className="space-y-1.5">
      <p className="font-semibold">Authenticated user profile could not be loaded</p>
      <p className="text-xs">
        {sp.detail || "No profile row was returned from public.profiles for this account."}
      </p>
      <p className="text-xs">
        Ensure <code>0001_initial_schema.sql</code> and <code>0002_rls_and_functions.sql</code>{" "}
        have been executed and <code>authenticated</code> has <code>SELECT</code> privileges on{" "}
        <code>public.profiles</code>.
      </p>
    </Alert>
  );
}

export default function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ issue?: string; detail?: string }>;
}) {
  const supabaseReady = isSupabaseConfigured();
  const serviceRoleReady = isServiceRoleConfigured();

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <Link href="/" className="text-sm font-medium text-indigo-600 hover:underline">
            &larr; Back to Home
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            QueueLess Campus — Environment Setup
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verify Supabase credentials and database migrations before using live authentication and
            queues.
          </p>
        </div>

        <Suspense fallback={null}>
          <ProfileIssueAlert searchParamsPromise={searchParams} />
        </Suspense>

        <Card>
          <CardHeader>
            <CardTitle>Connection Checklist</CardTitle>
            <CardDescription>
              Status is read from server environment variables without exposing secret values.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <Database className="h-5 w-5 text-indigo-600" />
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    Public Supabase URL & Anon Key
                  </p>
                  <p className="text-xs text-slate-500">
                    <code>NEXT_PUBLIC_SUPABASE_URL</code> &amp;{" "}
                    <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>
                  </p>
                </div>
              </div>
              <Badge variant={supabaseReady ? "success" : "destructive"}>
                {supabaseReady ? "Configured" : "Missing"}
              </Badge>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <KeyRound className="h-5 w-5 text-indigo-600" />
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    Server-Only Service Role Key
                  </p>
                  <p className="text-xs text-slate-500">
                    <code>SUPABASE_SERVICE_ROLE_KEY</code> (required for Admin staff provisioning)
                  </p>
                </div>
              </div>
              <Badge variant={serviceRoleReady ? "success" : "warning"}>
                {serviceRoleReady ? "Configured" : "Not Set"}
              </Badge>
            </div>

            <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700 space-y-2">
              <p className="font-semibold text-slate-900 flex items-center gap-2">
                {supabaseReady ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-600" />
                )}
                Next Steps
              </p>
              <ol className="list-decimal pl-5 space-y-1 text-xs">
                <li>
                  Copy <code>.env.example</code> to <code>.env.local</code> and add your Supabase
                  project credentials.
                </li>
                <li>
                  Run <code>supabase/migrations/0001_initial_schema.sql</code> and{" "}
                  <code>supabase/migrations/0002_rls_and_functions.sql</code> in Supabase SQL
                  Editor.
                </li>
                <li>
                  Run <code>supabase/seed.sql</code> to populate the 10 campus departments,
                  services, and counters.
                </li>
                <li>
                  Promote your first Super Admin profile in SQL:{" "}
                  <code>UPDATE public.profiles SET role = &apos;admin&apos; WHERE email = &apos;you@college.edu&apos;;</code>
                </li>
              </ol>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
