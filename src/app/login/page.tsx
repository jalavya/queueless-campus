"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { loginSchema } from "@/lib/validations";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import type { z } from "zod";

type LoginValues = z.infer<typeof loginSchema>;

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect");
  const urlError = searchParams.get("error");
  const [authError, setAuthError] = useState<string | null>(() => {
    if (urlError === "inactive") {
      return "Your account has been deactivated. Contact campus administration.";
    }
    if (urlError === "verification_failed") {
      return "Email verification link is invalid or expired. Please sign in or register again.";
    }
    return null;
  });
  const configured = isSupabaseConfigured();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginValues) {
    setAuthError(null);
    if (!configured) {
      setAuthError("Supabase is not configured. Check .env.local and visit /setup.");
      return;
    }

    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });

      if (error || !data.user) {
        setAuthError(error?.message ?? "Invalid email or password.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, is_active")
        .eq("id", data.user.id)
        .single();

      if (profileError || !profile) {
        setAuthError(
          profileError?.message
            ? `Signed in, but profile lookup failed: ${profileError.message}. Verify Supabase table grants and migrations on /setup.`
            : "Signed in, but no profile record was found for your account."
        );
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut();
        setAuthError("Your account has been deactivated. Contact campus administration.");
        return;
      }

      toast.success("Signed in successfully");

      if (redirectTarget && redirectTarget.startsWith("/") && !redirectTarget.startsWith("//")) {
        router.push(redirectTarget);
      } else if (profile?.role === "admin") {
        router.push("/admin");
      } else if (profile?.role === "staff") {
        router.push("/staff");
      } else {
        router.push("/student");
      }
      router.refresh();
    } catch {
      setAuthError("Unable to sign in right now. Please try again.");
    }
  }

  return (
    <Card className="w-full max-w-md border-slate-200 shadow-sm">
      <CardHeader className="text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white">
          Q
        </div>
        <CardTitle className="text-xl">Sign in to QueueLess Campus</CardTitle>
        <CardDescription>
          Access your Student, Staff, or Super Admin workspace
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!configured ? (
          <Alert variant="warning">
            Supabase credentials are not configured yet.{" "}
            <Link href="/setup" className="font-semibold underline">
              View setup guide
            </Link>
            .
          </Alert>
        ) : null}

        {authError ? <Alert variant="destructive">{authError}</Alert> : null}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">College Email</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                id="email"
                type="email"
                placeholder="student@college.edu"
                className="pl-9"
                {...register("email")}
              />
            </div>
            {errors.email ? (
              <p className="text-xs text-rose-600">{errors.email.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                className="pl-9"
                {...register("password")}
              />
            </div>
            {errors.password ? (
              <p className="text-xs text-rose-600">{errors.password.message}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Sign In
          </Button>
        </form>

        <p className="text-center text-sm text-slate-600">
          New student?{" "}
          <Link
            href={
              redirectTarget
                ? `/register?redirect=${encodeURIComponent(redirectTarget)}`
                : "/register"
            }
            className="font-semibold text-indigo-600 hover:underline"
          >
            Create your campus account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <Suspense fallback={<div className="h-96 w-full max-w-md animate-pulse rounded-xl bg-white" />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
