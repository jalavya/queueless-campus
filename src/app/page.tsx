import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  MonitorCheck,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { SetupBanner } from "@/components/shared/setup-banner";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Department } from "@/types/database";

const CONFIGURED_DEPARTMENTS_CATALOG = [
  { code: "ACC", name: "Accounts", desc: "Tuition fees, challans & refunds" },
  { code: "ADM", name: "Administration", desc: "Bonafide certificates & ID cards" },
  { code: "EXM", name: "Examination Cell", desc: "Hall tickets, transcripts & grades" },
  { code: "LIB", name: "Library", desc: "No-dues clearance & digital access" },
  { code: "SCH", name: "Scholarship Cell", desc: "Applications & renewals" },
  { code: "HST", name: "Hostel Office", desc: "Room allocation & mess rebates" },
  { code: "PLC", name: "Placement Cell", desc: "Internship NOCs & portal checks" },
  { code: "ITS", name: "IT Support", desc: "Wi-Fi, LMS & SSO resets" },
  { code: "TRN", name: "Transport", desc: "Bus passes & shuttle routes" },
  { code: "STW", name: "Student Welfare", desc: "Counseling & medical claims" },
];

async function DepartmentsShowcase() {
  await connection();
  if (!isSupabaseConfigured()) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {CONFIGURED_DEPARTMENTS_CATALOG.map((dept) => (
          <Card key={dept.code} className="border-slate-200/90 hover:border-indigo-200 transition-colors">
            <CardHeader className="pb-2">
              <Badge variant="default" className="w-fit font-mono text-[11px]">
                {dept.code}
              </Badge>
              <CardTitle className="pt-1 text-sm">{dept.name}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-500">{dept.desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const supabase = await createClient();
  const { data: departments } = await supabase
    .from("departments")
    .select("id, code, name, description, location, opening_time, closing_time")
    .eq("is_active", true)
    .order("name")
    .returns<Partial<Department>[]>();

  const list = departments ?? [];
  if (list.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No active departments seeded yet. Run <code>supabase/seed.sql</code> to load the 10 campus departments.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {list.map((dept) => (
        <Card key={dept.id} className="border-slate-200/90 hover:border-indigo-200 transition-colors">
          <CardHeader className="pb-2">
            <Badge variant="default" className="w-fit font-mono text-[11px]">
              {dept.code}
            </Badge>
            <CardTitle className="pt-1 text-sm">{dept.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="line-clamp-2 text-xs text-slate-500">{dept.description}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function LandingPage() {
  const configured = isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold">
              Q
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900">
              QueueLess Campus
            </span>
          </Link>

          <nav className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Student Register
              <ArrowRight className="h-4 w-4" />
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-slate-100 bg-gradient-to-b from-indigo-50/50 via-white to-white py-16 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            {!configured ? <SetupBanner /> : null}

            <div className="mx-auto max-w-3xl text-center">
              <Badge variant="default" className="mb-4 px-3 py-1">
                <Sparkles className="h-3.5 w-3.5" />
                Hybrid Campus Queue Management
              </Badge>
              <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                Skip the physical line across every campus office.
              </h1>
              <p className="mt-5 text-lg text-slate-600">
                Join department queues remotely from anywhere on campus or scan an on-site QR code
                at the service desk. Track your live position, dynamic ETA, and counter callouts in
                real time.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/register"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 sm:w-auto"
                >
                  Get Your Queue Token
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto"
                >
                  Staff & Admin Sign In
                </Link>
              </div>
            </div>

            {/* Value Props */}
            <div className="mt-16 grid gap-6 md:grid-cols-3">
              <Card className="border-slate-200">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <CardTitle>Remote Tokens + Arrival Check-In</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600">
                  Book a token from your hostel or library, monitor real-time ETAs, and tap Check In
                  when called within the department&apos;s grace period.
                </CardContent>
              </Card>

              <Card className="border-slate-200">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <QrCode className="h-5 w-5" />
                  </div>
                  <CardTitle>Verified On-Site QR Entry</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600">
                  Already at the desk? Scan the department&apos;s revocable QR poster to verify
                  your physical presence and join the priority-aware FIFO queue immediately.
                </CardContent>
              </Card>

              <Card className="border-slate-200">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <MonitorCheck className="h-5 w-5" />
                  </div>
                  <CardTitle>Atomic Staff Counter Controls</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600">
                  Staff call next, start service, complete, or skip tokens with PostgreSQL row-level
                  locking so two counters never pull the same token.
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Campus Departments */}
        <section className="py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                  All Campus Departments in One Place
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Configurable multi-counter service desks with independent hours, limits, and QR
                  codes.
                </p>
              </div>
              <Link
                href="/student/departments"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Explore live queues
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <Suspense
              fallback={
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-100" />
                  ))}
                </div>
              }
            >
              <DepartmentsShowcase />
            </Suspense>
          </div>
        </section>

        {/* Role Portals */}
        <section className="border-t border-slate-100 bg-slate-50 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-center text-2xl font-bold text-slate-900">
              Dedicated Workspaces for Every Campus Role
            </h2>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2 text-indigo-600 font-semibold text-sm">
                  <Clock className="h-4 w-4" />
                  Student Portal
                </div>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    Browse active departments, services & live wait times
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    Generate remote or QR-verified on-site tokens
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    Real-time position updates, notifications & check-in
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2 text-blue-600 font-semibold text-sm">
                  <Building2 className="h-4 w-4" />
                  Staff Desk
                </div>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    Scoped strictly to assigned departments & counters
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    One-click Call Next, Start Service, Complete & Skip
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    Pause/resume counters with full event audit logging
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                  <BarChart3 className="h-4 w-4 text-indigo-600" />
                  Super Admin Console
                </div>
                <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    Configure departments, hours, services, counters & staff
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    Generate & revoke cryptographic QR codes with posters
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600 shrink-0" />
                    Real database analytics: traffic, peak hours & no-show rates
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600" />
            <span>QueueLess Campus — Built with Next.js App Router & Supabase RLS</span>
          </div>
          <div className="flex gap-4">
            <Link href="/setup" className="hover:text-slate-900">
              Setup Status
            </Link>
            <Link href="/login" className="hover:text-slate-900">
              Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
