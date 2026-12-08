import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimitStore } from "@/lib/rate-limit";

describe("sliding-window rate limiter", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("allows requests within quota and blocks once exceeded", () => {
    const base = 1_700_000_000_000;
    expect(checkRateLimit("user:1", 3, 60_000, base).allowed).toBe(true);
    expect(checkRateLimit("user:1", 3, 60_000, base + 100).allowed).toBe(true);
    expect(checkRateLimit("user:1", 3, 60_000, base + 200).allowed).toBe(true);

    const blocked = checkRateLimit("user:1", 3, 60_000, base + 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(59);
  });

  it("resets quota after window expires", () => {
    const base = 1_700_000_000_000;
    checkRateLimit("qr:ip", 2, 10_000, base);
    checkRateLimit("qr:ip", 2, 10_000, base + 100);
    expect(checkRateLimit("qr:ip", 2, 10_000, base + 200).allowed).toBe(false);

    const afterWindow = checkRateLimit("qr:ip", 2, 10_000, base + 10_500);
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(1);
  });
});
