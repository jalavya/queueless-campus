"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { GraduationCap, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { registerSchema } from "@/lib/validations";
import { createClient } from "@/lib/supabase/client";
import { getAllowedEmailDomains, isSupabaseConfigured } from "@/lib/env";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";

type RegisterValues = z.infer<typeof registerSchema>;

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect");
  const [formError, setFormError] = useState<string | null>(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const configured = isSupabaseConfigured();
  const allowedDomains = getAllowedEmailDomains();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
  });

  async function onSubmit(values: RegisterValues) {
    setFormError(null);
    if (!configured) {
      setFormError("Supabase is not configured. Check .env.local and visit /setup.");
      return;
    }

    if (allowedDomains.length > 0) {
      const domain = values.email.split("@")[1]?.toLowerCase() ?? "";
      if (!allowedDomains.includes(domain)) {
        setFormError(`Please use an approved college email domain (${allowedDomains.join(", ")}).`);
        return;
      }
    }

    try {
      const supabase = createClient();
      const emailRedirectTo = `${window.location.origin}/auth/callback${
        redirectTarget && redirectTarget.startsWith("/") && !redirectTarget.startsWith("//")
          ? `?next=${encodeURIComponent(redirectTarget)}`
          : ""
      }`;
      const { data, error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          emailRedirectTo,
          data: {
            full_name: values.full_name,
            student_roll_number: values.student_roll_number,
            phone: values.phone ?? "",
          },
        },
      });

      if (error) {
        setFormError(error.message);
        return;
      }

      if (data.session) {
        toast.success("Welcome to QueueLess Campus!");
        router.push(
          redirectTarget && redirectTarget.startsWith("/") && !redirectTarget.startsWith("//")
            ? redirectTarget
            : "/student"
        );
        router.refresh();
      } else {
        setNeedsConfirmation(true);
      }
    } catch {
      setFormError("Registration failed. Please try again.");
    }
  }

  return (
    <Card className="w-full max-w-md border-slate-200 shadow-sm">
      <CardHeader className="text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
          <GraduationCap className="h-6 w-6" />
        </div>
        <CardTitle className="text-xl">Student Registration</CardTitle>
        <CardDescription>
          Register with your college email to book remote and on-site queue tokens
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!configured ? (
          <Alert variant="warning">
            Supabase is not configured yet.{" "}
            <Link href="/setup" className="font-semibold underline">
              View setup guide
            </Link>
            .
          </Alert>
        ) : null}

        {needsConfirmation ? (
          <Alert variant="success" className="space-y-2">
            <p className="font-semibold">Check your college inbox</p>
            <p className="text-xs">
              We sent a verification link to your email. Once confirmed, sign in to access your
              student dashboard.
            </p>
            <Link href="/login" className="inline-block text-xs font-semibold underline">
              Go to Sign In
            </Link>
          </Alert>
        ) : (
          <>
            {formError ? <Alert variant="destructive">{formError}</Alert> : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="full_name">Full Name</Label>
                <Input id="full_name" placeholder="Aarav Sharma" {...register("full_name")} />
                {errors.full_name ? (
                  <p className="text-xs text-rose-600">{errors.full_name.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">College Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="aarav.sharma@college.edu"
                  {...register("email")}
                />
                {errors.email ? (
                  <p className="text-xs text-rose-600">{errors.email.message}</p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="student_roll_number">Roll / ID Number</Label>
                  <Input
                    id="student_roll_number"
                    placeholder="2024CS042"
                    {...register("student_roll_number")}
                  />
                  {errors.student_roll_number ? (
                    <p className="text-xs text-rose-600">{errors.student_roll_number.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone (Optional)</Label>
                  <Input id="phone" placeholder="+91 98765 43210" {...register("phone")} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" placeholder="Min. 8 characters" {...register("password")} />
                {errors.password ? (
                  <p className="text-xs text-rose-600">{errors.password.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm_password">Confirm Password</Label>
                <Input
                  id="confirm_password"
                  type="password"
                  placeholder="Repeat password"
                  {...register("confirm_password")}
                />
                {errors.confirm_password ? (
                  <p className="text-xs text-rose-600">{errors.confirm_password.message}</p>
                ) : null}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Create Student Account
              </Button>
            </form>
          </>
        )}

        <p className="text-center text-sm text-slate-600">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-indigo-600 hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <Suspense fallback={<div className="h-96 w-full max-w-md animate-pulse rounded-xl bg-white" />}>
        <RegisterForm />
      </Suspense>
    </div>
  );
}
