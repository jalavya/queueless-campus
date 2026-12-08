import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AlertCircle, CheckCircle2, QrCode } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getOptionalAuthContext } from "@/lib/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { QRValidationResult } from "@/types/database";

async function QRResolver({ params }: { params: Promise<{ qrToken: string }> }) {
  await connection();
  const { qrToken } = await params;
  if (!isSupabaseConfigured()) {
    redirect("/setup");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("validate_qr_token", {
    p_qr_token: qrToken,
  });

  const result = data as QRValidationResult | null;

  if (error || !result?.valid || !result.department_id) {
    return (
      <Card className="w-full max-w-md border-rose-200">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <CardTitle>Invalid or Revoked QR Code</CardTitle>
          <CardDescription>
            {result?.reason ?? "This QR code cannot be verified by the server."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Link
            href="/student/book"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Browse Departments Instead
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Back to Home
          </Link>
        </CardContent>
      </Card>
    );
  }

  const auth = await getOptionalAuthContext();

  if (auth) {
    const params = new URLSearchParams({
      departmentId: result.department_id,
      mode: "onsite",
      qrToken,
    });
    if (result.service_id) {
      params.set("serviceId", result.service_id);
    }
    redirect(`/student/book?${params.toString()}`);
  }

  const redirectPath = `/qr/${encodeURIComponent(qrToken)}`;

  return (
    <Card className="w-full max-w-md border-indigo-200 shadow-sm">
      <CardHeader className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div className="flex justify-center mb-2">
          <Badge variant="default" className="gap-1">
            <QrCode className="h-3.5 w-3.5" />
            On-Site QR Verified
          </Badge>
        </div>
        <CardTitle>{result.department_name}</CardTitle>
        <CardDescription>
          {result.service_name
            ? `Service: ${result.service_name} (${result.label})`
            : `Check-in point: ${result.label}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-center text-sm text-slate-600">
          Sign in with your college email to select a service and receive your verified on-site
          queue token.
        </p>
        <Link
          href={`/login?redirect=${encodeURIComponent(redirectPath)}`}
          className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Sign In to Join Queue
        </Link>
        <Link
          href={`/register?redirect=${encodeURIComponent(redirectPath)}`}
          className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          New Student? Register
        </Link>
      </CardContent>
    </Card>
  );
}

export default function QrEntryPage({
  params,
}: {
  params: Promise<{ qrToken: string }>;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <Suspense fallback={<div className="h-72 w-full max-w-md animate-pulse rounded-xl bg-white" />}>
        <QRResolver params={params} />
      </Suspense>
    </div>
  );
}
