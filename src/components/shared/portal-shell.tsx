"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  ClipboardList,
  Clock,
  GraduationCap,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  MonitorCheck,
  QrCode,
  Settings,
  Ticket,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import type { Profile, UserRole } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  student: [
    { label: "Dashboard", href: "/student", icon: LayoutDashboard },
    { label: "Departments", href: "/student/departments", icon: Building2 },
    { label: "Join Queue", href: "/student/book", icon: Ticket },
    { label: "My Tokens", href: "/student/tokens", icon: ClipboardList },
    { label: "Notifications", href: "/student/notifications", icon: Bell },
    { label: "Profile", href: "/student/profile", icon: User },
  ],
  staff: [
    { label: "Counter Desk", href: "/staff", icon: MonitorCheck },
    { label: "Live Queue", href: "/staff/queue", icon: Activity },
    { label: "My Counters", href: "/staff/counters", icon: Layers },
    { label: "Token History", href: "/staff/history", icon: Clock },
    { label: "Settings", href: "/staff/settings", icon: Settings },
  ],
  admin: [
    { label: "Overview", href: "/admin", icon: LayoutDashboard },
    { label: "Departments & QR", href: "/admin/departments", icon: Building2 },
    { label: "Services", href: "/admin/services", icon: ClipboardList },
    { label: "Counters", href: "/admin/counters", icon: Layers },
    { label: "Staff", href: "/admin/staff", icon: Users },
    { label: "Students", href: "/admin/students", icon: GraduationCap },
    { label: "All Live Queues", href: "/admin/queues", icon: Activity },
    { label: "Analytics", href: "/admin/analytics", icon: BarChart3 },
    { label: "System Settings", href: "/admin/settings", icon: Settings },
  ],
};

interface PortalShellProps {
  profile: Profile;
  initialUnreadCount?: number;
  children: React.ReactNode;
}

export function PortalShell({
  profile,
  initialUnreadCount = 0,
  children,
}: PortalShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);

  const navItems = NAV_BY_ROLE[profile.role] ?? NAV_BY_ROLE.student;

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`notifications:${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${profile.id}`,
        },
        (payload: { new: { title?: string; message?: string } }) => {
          const notif = payload.new;
          setUnreadCount((c) => c + 1);
          if (notif.title) {
            toast.info(notif.title, { description: notif.message });
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          fetch("/api/notifications")
            .then((r) => r.json())
            .then((res) => {
              if (res?.ok) setUnreadCount(res.data.unreadCount ?? 0);
            })
            .catch(() => {});
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id]);

  async function handleSignOut() {
    try {
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Failed to sign out");
    }
  }

  const roleLabel =
    profile.role === "admin"
      ? "Super Admin"
      : profile.role === "staff"
      ? "Staff Desk"
      : "Student Portal";

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <Link href={navItems[0]?.href ?? "/"} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold">
              Q
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight text-slate-900">QueueLess Campus</p>
              <p className="text-[11px] font-medium text-indigo-600">{roleLabel}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === `/${profile.role}`
                ? pathname === item.href
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className={cn("h-4 w-4", active ? "text-indigo-600" : "text-slate-400")} />
                  {item.label}
                </span>
                {item.href === "/student/notifications" && unreadCount > 0 ? (
                  <Badge variant="default" className="px-2 py-0 text-[11px]">
                    {unreadCount}
                  </Badge>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4">
        <div className="mb-3 rounded-lg bg-slate-50 p-3">
          <p className="truncate text-sm font-semibold text-slate-900">
            {profile.full_name || "Campus User"}
          </p>
          <p className="truncate text-xs text-slate-500">{profile.email}</p>
          {profile.student_roll_number ? (
            <p className="mt-1 font-mono text-[11px] text-indigo-600">
              ID: {profile.student_roll_number}
            </p>
          ) : null}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleSignOut}
          className="w-full justify-start text-slate-700"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[80vw] border-r border-slate-200 bg-white">
            {SidebarContent}
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-slate-900 lg:hidden">
              QueueLess Campus
            </span>
          </div>

          <div className="flex items-center gap-2">
            {profile.role === "student" ? (
              <>
                <Link
                  href="/student/book?mode=onsite"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <QrCode className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Scan QR</span>
                </Link>
                <Link
                  href="/student/notifications"
                  className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 ? (
                    <span className="absolute right-1 top-1 flex h-2 w-2 rounded-full bg-indigo-600" />
                  ) : null}
                </Link>
              </>
            ) : null}
            <Badge variant="outline" className="capitalize">
              {profile.role}
            </Badge>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
