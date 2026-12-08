"use client";

import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import type { SystemSettings } from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminSettingsPage() {
  const [collegeName, setCollegeName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [domains, setDomains] = useState("");
  const [grace, setGrace] = useState("10");
  const [maxDaily, setMaxDaily] = useState("500");
  const [maxQueue, setMaxQueue] = useState("100");
  const [enforceHours, setEnforceHours] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok && json.data.settings) {
          const s: SystemSettings = json.data.settings;
          setCollegeName(s.college_name);
          setTimezone(s.college_timezone);
          setDomains((s.allowed_email_domains ?? []).join(", "));
          setGrace(String(s.default_grace_minutes));
          setMaxDaily(String(s.default_max_daily_tokens));
          setMaxQueue(String(s.default_max_concurrent_queue));
          setEnforceHours(s.enforce_opening_hours);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          college_name: collegeName,
          college_timezone: timezone,
          allowed_email_domains: domains
            .split(",")
            .map((d) => d.trim().toLowerCase())
            .filter(Boolean),
          default_grace_minutes: Number(grace),
          default_max_daily_tokens: Number(maxDaily),
          default_max_concurrent_queue: Number(maxQueue),
          enforce_opening_hours: enforceHours,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast.error(json.error?.message ?? "Failed to update settings");
        return;
      }
      toast.success("System settings saved");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">System Settings</h1>
        <p className="text-sm text-slate-600">
          Global campus timezone, opening-hour enforcement, and default queue policies.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Campus Configuration</CardTitle>
          <CardDescription>Applied across token issuance and daily sequence resets</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-56 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1">
                <Label>College / University Name</Label>
                <Input
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Campus Timezone (IANA)</Label>
                  <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label>Allowed Email Domains</Label>
                  <Input
                    value={domains}
                    onChange={(e) => setDomains(e.target.value)}
                    placeholder="college.edu, campus.edu"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Default Grace (min)</Label>
                  <Input type="number" value={grace} onChange={(e) => setGrace(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Default Daily Limit</Label>
                  <Input
                    type="number"
                    value={maxDaily}
                    onChange={(e) => setMaxDaily(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Default Queue Cap</Label>
                  <Input
                    type="number"
                    value={maxQueue}
                    onChange={(e) => setMaxQueue(e.target.value)}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={enforceHours}
                  onChange={(e) => setEnforceHours(e.target.checked)}
                />
                Enforce department opening &amp; closing hours on token generation
              </label>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Settings
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
