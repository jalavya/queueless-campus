"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  QrCode,
  ShieldCheck,
  Smartphone,
  Ticket,
} from "lucide-react";
import { toast } from "sonner";
import { QrCameraScanner } from "@/components/student/qr-camera-scanner";
import { formatWaitDuration } from "@/lib/queue-math";
import type {
  Department,
  QRValidationResult,
  QueueMetrics,
  QueueToken,
  Service,
  TokenMode,
} from "@/types/database";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";

export interface BookableDepartment extends Department {
  services: Service[];
  metrics: QueueMetrics;
}

interface BookTokenFlowProps {
  departments: BookableDepartment[];
  initialDepartmentId?: string;
  initialServiceId?: string;
  initialMode?: TokenMode;
  initialQrToken?: string;
  initialQrValidation?: QRValidationResult | null;
}

function extractQrToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  const match = trimmed.match(/\/qr\/([A-Za-z0-9_-]+)/);
  return match ? match[1] : trimmed;
}

export function BookTokenFlow({
  departments,
  initialDepartmentId,
  initialServiceId,
  initialMode = "remote",
  initialQrToken = "",
  initialQrValidation = null,
}: BookTokenFlowProps) {
  const router = useRouter();

  const [selectedDeptId, setSelectedDeptId] = useState(
    initialDepartmentId || departments[0]?.id || ""
  );
  const selectedDept = useMemo(
    () => departments.find((d) => d.id === selectedDeptId) ?? departments[0],
    [departments, selectedDeptId]
  );

  const [selectedServiceId, setSelectedServiceId] = useState(
    initialServiceId || selectedDept?.services[0]?.id || ""
  );
  const [mode, setMode] = useState<TokenMode>(
    selectedDept && !selectedDept.allow_remote_tokens ? "onsite" : initialMode
  );
  const [qrInput, setQrInput] = useState(initialQrToken);
  const [qrVerified, setQrVerified] = useState<QRValidationResult | null>(initialQrValidation);
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{
    token: QueueToken;
    position: number | null;
    estimated_wait_minutes: number | null;
  } | null>(null);

  const availableServices = selectedDept?.services ?? [];
  const selectedService =
    availableServices.find((s) => s.id === selectedServiceId) ?? availableServices[0];

  function handleDepartmentChange(deptId: string) {
    setSelectedDeptId(deptId);
    const dept = departments.find((d) => d.id === deptId);
    setSelectedServiceId(dept?.services[0]?.id ?? "");
    if (dept && !dept.allow_remote_tokens) {
      setMode("onsite");
    }
    setErrorMsg(null);
  }

  async function handleVerifyQr(overrideRaw?: string) {
    const token = extractQrToken(overrideRaw ?? qrInput);
    if (token.length < 16) {
      setErrorMsg("Enter or paste a valid department QR code or scan link.");
      return;
    }

    setVerifyingQr(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/qr/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qr_token: token }),
      });
      const json = await res.json();
      if (!json.ok) {
        setQrVerified(null);
        setErrorMsg(json.error?.message ?? "QR verification failed");
        return;
      }

      const validation = json.data as QRValidationResult;
      setQrVerified(validation);
      setQrInput(token);
      if (validation.department_id) {
        setSelectedDeptId(validation.department_id);
        const dept = departments.find((d) => d.id === validation.department_id);
        if (validation.service_id) {
          setSelectedServiceId(validation.service_id);
        } else if (dept?.services[0]) {
          setSelectedServiceId(dept.services[0].id);
        }
      }
      toast.success(`QR verified for ${validation.department_name}`);
    } finally {
      setVerifyingQr(false);
    }
  }

  async function handleGenerateToken() {
    if (!selectedDept || !selectedService) {
      setErrorMsg("Please choose a department and service.");
      return;
    }
    if (mode === "onsite" && !qrVerified?.valid) {
      setErrorMsg("Verify the department QR code before generating an on-site token.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          department_id: selectedDept.id,
          service_id: selectedService.id,
          mode,
          qr_token: mode === "onsite" ? extractQrToken(qrInput) : undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setErrorMsg(json.error?.message ?? "Could not generate token");
        return;
      }

      toast.success(`Token ${json.data.token.token_number} issued!`);
      setConfirmed(json.data);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmed) {
    return (
      <Card className="mx-auto max-w-xl border-emerald-200 shadow-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <CardTitle className="text-xl">Token Confirmed!</CardTitle>
          <CardDescription>
            Your place in the {selectedDept?.name} queue is locked in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Token Number
            </p>
            <p className="mt-1 font-mono text-4xl font-extrabold text-indigo-900">
              {confirmed.token.token_number}
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <Badge variant="default">Position #{confirmed.position ?? 1}</Badge>
              <Badge variant="outline">
                {formatWaitDuration(confirmed.estimated_wait_minutes)}
              </Badge>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-4 text-xs text-slate-600 space-y-1">
            <p>
              <strong className="text-slate-900">Service:</strong> {selectedService?.name}
            </p>
            <p>
              <strong className="text-slate-900">Mode:</strong>{" "}
              {confirmed.token.mode === "onsite"
                ? "On-Site QR (Checked In)"
                : `Remote (Check in within ${selectedDept?.arrival_grace_minutes ?? 10} min when called)`}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button className="flex-1" asChild>
              <Link href={`/student/tokens/${confirmed.token.id}`}>
                Track Live Queue
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button variant="outline" className="flex-1" asChild>
              <Link href="/student">Back to Dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Join a Campus Queue</h1>
        <p className="text-sm text-slate-600">
          Choose your department, select a service, and pick remote or on-site QR verification.
        </p>
      </div>

      {errorMsg ? <Alert variant="destructive">{errorMsg}</Alert> : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {/* Step 1: Department */}
          <Card>
            <CardHeader>
              <CardTitle>1. Select Department</CardTitle>
              <CardDescription>Choose the campus office you need to visit</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2">
              {departments.map((dept) => {
                const selected = dept.id === selectedDept?.id;
                return (
                  <button
                    key={dept.id}
                    type="button"
                    onClick={() => handleDepartmentChange(dept.id)}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      selected
                        ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-indigo-700">
                        {dept.code}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {dept.metrics.waiting_count} waiting
                      </span>
                    </div>
                    <p className="mt-1 font-semibold text-sm text-slate-900">{dept.name}</p>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Step 2: Service */}
          <Card>
            <CardHeader>
              <CardTitle>2. Select Service</CardTitle>
              <CardDescription>
                Services offered by {selectedDept?.name ?? "selected department"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {availableServices.length === 0 ? (
                <p className="text-sm text-slate-500">No active services in this department.</p>
              ) : (
                availableServices.map((svc) => {
                  const selected = svc.id === selectedService?.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedServiceId(svc.id)}
                      className={`flex w-full items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                        selected
                          ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-sm text-slate-900">{svc.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{svc.description}</p>
                        {svc.requires_documents ? (
                          <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                            <FileText className="h-3 w-3" />
                            Bring supporting documents
                          </span>
                        ) : null}
                      </div>
                      <Badge variant="outline" className="shrink-0">
                        ~{svc.avg_service_minutes}m
                      </Badge>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Step 3: Mode */}
          <Card>
            <CardHeader>
              <CardTitle>3. Queue Mode</CardTitle>
              <CardDescription>
                Join remotely from anywhere or verify your physical arrival via QR code
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!selectedDept?.allow_remote_tokens}
                  onClick={() => setMode("remote")}
                  className={`rounded-xl border p-4 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    mode === "remote"
                      ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <Smartphone className="h-5 w-5 text-indigo-600" />
                  <p className="mt-2 font-semibold text-sm text-slate-900">Remote Token</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Join now and tap Check In within {selectedDept?.arrival_grace_minutes ?? 10} min
                    when your token is called.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("onsite")}
                  className={`rounded-xl border p-4 text-left transition-all cursor-pointer ${
                    mode === "onsite"
                      ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  <QrCode className="h-5 w-5 text-indigo-600" />
                  <p className="mt-2 font-semibold text-sm text-slate-900">On-Site QR Scan</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Scan the desk QR poster to confirm you are physically at the department.
                  </p>
                </button>
              </div>

              {mode === "onsite" ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <Label htmlFor="qr_input">Department QR Code / Scan URL</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="default"
                      onClick={() => setScannerOpen(true)}
                      className="w-full sm:w-auto"
                    >
                      <Camera className="h-4 w-4" />
                      Scan with Camera
                    </Button>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="qr_input"
                      value={qrInput}
                      onChange={(e) => {
                        setQrInput(e.target.value);
                        setQrVerified(null);
                      }}
                      placeholder="Paste QR code or https://.../qr/..."
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={verifyingQr}
                      onClick={() => void handleVerifyQr()}
                      className="w-full sm:w-auto"
                    >
                      {verifyingQr ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}
                    </Button>
                  </div>
                  {qrVerified?.valid ? (
                    <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      Verified: {qrVerified.department_name} ({qrVerified.label})
                    </p>
                  ) : null}
                  <QrCameraScanner
                    open={scannerOpen}
                    onOpenChange={setScannerOpen}
                    onScan={(decoded) => {
                      const extracted = extractQrToken(decoded);
                      setQrInput(extracted);
                      void handleVerifyQr(decoded);
                    }}
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="notes">Optional Note for Counter Staff</Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Semester 5 bonafide for bank education loan"
                  maxLength={300}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Summary Card */}
        <div>
          <Card className="sticky top-20 border-indigo-200">
            <CardHeader>
              <CardTitle>Token Summary</CardTitle>
              <CardDescription>Review before joining the queue</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Department</span>
                  <span className="font-semibold text-slate-900">{selectedDept?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Service</span>
                  <span className="font-medium text-slate-900 text-right">
                    {selectedService?.name ?? "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Mode</span>
                  <Badge variant="outline">
                    {mode === "onsite" ? "On-Site QR" : "Remote"}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Current Waiting</span>
                  <span className="font-medium text-slate-900">
                    {selectedDept?.metrics.waiting_count ?? 0} ahead
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimated Wait</span>
                  <span className="flex items-center gap-1 font-semibold text-indigo-700">
                    <Clock className="h-3.5 w-3.5" />
                    {formatWaitDuration(selectedDept?.metrics.estimated_wait_minutes)}
                  </span>
                </div>
              </div>

              <Button
                className="w-full"
                size="lg"
                disabled={submitting || !selectedService}
                onClick={handleGenerateToken}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Ticket className="h-4 w-4" />
                )}
                Generate Queue Token
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
