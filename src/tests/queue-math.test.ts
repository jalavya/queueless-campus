import { describe, expect, it } from "vitest";
import {
  computeEffectiveAvgServiceMinutes,
  computeEstimatedWaitMinutes,
  formatWaitDuration,
  isDepartmentCurrentlyOpen,
  isValidStatusTransition,
  sortWaitingQueue,
} from "@/lib/queue-math";

describe("queue-math", () => {
  it("validates allowed and disallowed token state transitions", () => {
    expect(isValidStatusTransition("waiting", "called")).toBe(true);
    expect(isValidStatusTransition("waiting", "cancelled")).toBe(true);
    expect(isValidStatusTransition("waiting", "completed")).toBe(false);
    expect(isValidStatusTransition("called", "serving")).toBe(true);
    expect(isValidStatusTransition("called", "expired")).toBe(true);
    expect(isValidStatusTransition("serving", "completed")).toBe(true);
    expect(isValidStatusTransition("completed", "waiting")).toBe(false);
  });

  it("orders queue by priority level descending then FIFO created_at and sequence_number", () => {
    const sorted = sortWaitingQueue([
      { priority_level: 0, created_at: "2026-12-07T09:05:00Z", sequence_number: 2 },
      { priority_level: 0, created_at: "2026-12-07T09:01:00Z", sequence_number: 1 },
      { priority_level: 2, created_at: "2026-12-07T09:10:00Z", sequence_number: 3 },
      { priority_level: 1, created_at: "2026-12-07T09:02:00Z", sequence_number: 4 },
    ]);

    expect(sorted.map((t) => t.sequence_number)).toEqual([3, 4, 1, 2]);
  });

  it("uses historical durations when available and falls back to configured average", () => {
    expect(computeEffectiveAvgServiceMinutes([], 8)).toBe(8);
    expect(computeEffectiveAvgServiceMinutes([-3, 0, 500], 10)).toBe(10);
    expect(computeEffectiveAvgServiceMinutes([4, 6, 8], 12)).toBe(6);
  });

  it("estimates waiting time factoring active counters and current serving workload", () => {
    const singleCounter = computeEstimatedWaitMinutes({
      aheadCount: 3,
      avgServiceMinutes: 10,
      activeCounters: 1,
      currentlyServingRemainingMinutes: [5],
    });
    const twoCounters = computeEstimatedWaitMinutes({
      aheadCount: 3,
      avgServiceMinutes: 10,
      activeCounters: 2,
      currentlyServingRemainingMinutes: [5],
    });

    expect(singleCounter).toBe(45);
    expect(twoCounters).toBe(23);
    expect(formatWaitDuration(0)).toBe("< 1 min");
    expect(formatWaitDuration(75)).toBe("~1h 15m");
  });

  it("evaluates opening hours accurately", () => {
    const openMorning = new Date(2026, 11, 7, 10, 30);
    const closedEvening = new Date(2026, 11, 7, 18, 0);
    expect(isDepartmentCurrentlyOpen("09:00", "17:00", openMorning)).toBe(true);
    expect(isDepartmentCurrentlyOpen("09:00", "17:00", closedEvening)).toBe(false);
  });
});
