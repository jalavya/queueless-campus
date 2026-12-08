import { Badge } from "@/components/ui/badge";
import type { CounterStatus, TokenMode, TokenStatus } from "@/types/database";

const TOKEN_STATUS_CONFIG: Record<
  TokenStatus,
  { label: string; variant: "default" | "secondary" | "success" | "warning" | "destructive" | "info" }
> = {
  waiting: { label: "Waiting", variant: "info" },
  called: { label: "Called", variant: "warning" },
  serving: { label: "Serving", variant: "success" },
  completed: { label: "Completed", variant: "secondary" },
  skipped: { label: "Skipped", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "secondary" },
  expired: { label: "Expired", variant: "destructive" },
};

const COUNTER_STATUS_CONFIG: Record<
  CounterStatus,
  { label: string; variant: "success" | "warning" | "secondary" }
> = {
  active: { label: "Active", variant: "success" },
  paused: { label: "Paused", variant: "warning" },
  offline: { label: "Offline", variant: "secondary" },
};

export function TokenStatusBadge({ status }: { status: TokenStatus }) {
  const cfg = TOKEN_STATUS_CONFIG[status] ?? { label: status, variant: "secondary" };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function CounterStatusBadge({ status }: { status: CounterStatus }) {
  const cfg = COUNTER_STATUS_CONFIG[status] ?? { label: status, variant: "secondary" };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function TokenModeBadge({ mode }: { mode: TokenMode }) {
  return (
    <Badge variant={mode === "onsite" ? "default" : "outline"}>
      {mode === "onsite" ? "On-Site QR" : "Remote"}
    </Badge>
  );
}
