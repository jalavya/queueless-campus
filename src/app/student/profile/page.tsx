"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save, User } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { profileUpdateSchema } from "@/lib/validations";
import type { Profile } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ProfileFormValues = z.infer<typeof profileUpdateSchema>;

export default function StudentProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileUpdateSchema),
  });

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok && json.data.profile) {
          const p = json.data.profile as Profile;
          setProfile(p);
          reset({
            full_name: p.full_name,
            phone: p.phone ?? "",
            student_roll_number: p.student_roll_number ?? "",
          });
        }
      })
      .finally(() => setLoading(false));
  }, [reset]);

  async function onSubmit(values: ProfileFormValues) {
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const json = await res.json();
    if (!json.ok) {
      toast.error(json.error?.message ?? "Failed to update profile");
      return;
    }
    setProfile(json.data.profile);
    toast.success("Profile updated");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Student Profile</h1>
        <p className="text-sm text-slate-600">Manage your campus contact details.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-indigo-600" />
            <CardTitle>Personal Information</CardTitle>
          </div>
          <CardDescription>College email and role are managed by campus IT.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-48 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>College Email</Label>
                <Input value={profile?.email ?? ""} disabled />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="full_name">Full Name</Label>
                <Input id="full_name" {...register("full_name")} />
                {errors.full_name ? (
                  <p className="text-xs text-rose-600">{errors.full_name.message}</p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="student_roll_number">Roll / ID Number</Label>
                  <Input id="student_roll_number" {...register("student_roll_number")} />
                  {errors.student_roll_number ? (
                    <p className="text-xs text-rose-600">
                      {errors.student_roll_number.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone</Label>
                  <Input id="phone" {...register("phone")} />
                </div>
              </div>

              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save Changes
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
