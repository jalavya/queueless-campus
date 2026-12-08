import type { QueueToken, TokenStatus } from "@/types/database";

const VALID_TRANSITIONS: Record<TokenStatus, TokenStatus[]> = {
  waiting: ["called", "cancelled"],
  called: ["serving", "skipped", "cancelled", "expired"],
  serving: ["completed", "skipped"],
  completed: [],
  skipped: [],
  cancelled: [],
  expired: [],
};

export function isValidStatusTransition(from: TokenStatus, to: TokenStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isActiveTokenStatus(status: TokenStatus): boolean {
  return status === "waiting" || status === "called" || status === "serving";
}

/**
 * Sorts waiting tokens using the exact canonical queue order:
 * highest priority_level first, then FIFO by created_at and sequence_number.
 */
export function sortWaitingQueue<
  T extends Pick<QueueToken, "priority_level" | "created_at" | "sequence_number">
>(tokens: T[]): T[] {
  return [...tokens].sort((a, b) => {
    if (b.priority_level !== a.priority_level) {
      return b.priority_level - a.priority_level;
    }
    const timeDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (timeDiff !== 0) {
      return timeDiff;
    }
    return a.sequence_number - b.sequence_number;
  });
}

/**
 * Computes average service duration from completed historical records,
 * falling back to configured service average when no valid history exists.
 */
export function computeEffectiveAvgServiceMinutes(
  completedDurationsMinutes: number[],
  fallbackServiceMinutes: number
): number {
  const valid = completedDurationsMinutes.filter((m) => Number.isFinite(m) && m > 0 && m <= 240);
  if (valid.length === 0) {
    return Math.max(1, fallbackServiceMinutes);
  }
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return Math.max(1, Number((sum / valid.length).toFixed(1)));
}

/**
 * Computes estimated wait time in minutes factoring active counters and currently serving workloads.
 */
export function computeEstimatedWaitMinutes(params: {
  aheadCount: number;
  avgServiceMinutes: number;
  activeCounters: number;
  currentlyServingRemainingMinutes?: number[];
}): number {
  const { aheadCount, avgServiceMinutes, activeCounters, currentlyServingRemainingMinutes = [] } = params;
  const effectiveCounters = Math.max(1, activeCounters);
  const servingWorkload = currentlyServingRemainingMinutes.reduce(
    (sum, m) => sum + Math.max(0.5, m),
    0
  );
  const totalMinutes = ((aheadCount + 1) * avgServiceMinutes + servingWorkload) / effectiveCounters;
  return Math.max(1, Math.ceil(totalMinutes));
}

export function formatWaitDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || minutes <= 0) {
    return "< 1 min";
  }
  if (minutes < 60) {
    return `~${Math.round(minutes)} min`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return mins > 0 ? `~${hrs}h ${mins}m` : `~${hrs}h`;
}

export function isDepartmentCurrentlyOpen(
  openingTime: string,
  closingTime: string,
  now: Date = new Date()
): boolean {
  const toMinutes = (timeStr: string) => {
    const [h = "0", m = "0"] = timeStr.split(":");
    return Number(h) * 60 + Number(m);
  };
  const currentMins = now.getHours() * 60 + now.getMinutes();
  return currentMins >= toMinutes(openingTime) && currentMins <= toMinutes(closingTime);
}
