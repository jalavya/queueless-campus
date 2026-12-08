import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/api-response";
import { resetRateLimitStore } from "@/lib/rate-limit";

const mockRequireApiAuth = vi.fn();
const mockVerifyStaffCounterAccess = vi.fn();

vi.mock("server-only", () => ({}));

vi.mock("@/lib/auth", () => ({
  requireApiAuth: (...args: unknown[]) => mockRequireApiAuth(...args),
  verifyStaffCounterAccess: (...args: unknown[]) => mockVerifyStaffCounterAccess(...args),
}));

vi.mock("@/lib/env", () => ({
  isSupabaseConfigured: () => true,
  isServiceRoleConfigured: () => true,
  getAppUrl: () => "http://localhost:3000",
}));

describe("API security and RBAC guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitStore();
  });

  it("returns 401 when unauthenticated user requests tokens", async () => {
    mockRequireApiAuth.mockRejectedValueOnce(
      new AppError("UNAUTHORIZED", "Authentication required.", 401)
    );

    const { POST } = await import("@/app/api/tokens/route");
    const req = new Request("http://localhost:3000/api/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 when student attempts admin departments endpoint", async () => {
    mockRequireApiAuth.mockRejectedValueOnce(
      new AppError("FORBIDDEN", "You do not have permission to perform this action.", 403)
    );

    const { GET } = await import("@/app/api/admin/departments/route");
    const res = await GET();
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("FORBIDDEN");
  });

  it("enforces rate limiting on token generation", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: { token: { id: "tok-1", token_number: "ACC-001" }, position: 1 },
      error: null,
    });
    mockRequireApiAuth.mockResolvedValue({
      userId: "student-1",
      email: "s@college.edu",
      profile: { id: "student-1", role: "student", is_active: true },
      supabase: { rpc: rpcMock },
    });

    const { POST } = await import("@/app/api/tokens/route");
    const validBody = JSON.stringify({
      department_id: "11111111-1111-4111-8111-111111111111",
      service_id: "22222222-2222-4222-8222-222222222222",
      mode: "remote",
    });

    for (let i = 0; i < 10; i++) {
      const res = await POST(
        new Request("http://localhost:3000/api/tokens", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-real-ip": "10.0.0.5" },
          body: validBody,
        })
      );
      expect(res.status).toBe(201);
    }

    const throttled = await POST(
      new Request("http://localhost:3000/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-real-ip": "10.0.0.5" },
        body: validBody,
      })
    );
    expect(throttled.status).toBe(429);
  });

  it("blocks staff from operating unassigned counters (IDOR guard)", async () => {
    mockRequireApiAuth.mockResolvedValue({
      userId: "staff-1",
      email: "staff@college.edu",
      profile: { id: "staff-1", role: "staff", is_active: true },
      supabase: { rpc: vi.fn() },
    });
    mockVerifyStaffCounterAccess.mockRejectedValueOnce(
      new AppError("FORBIDDEN", "You are not assigned to this counter.", 403)
    );

    const { POST } = await import("@/app/api/staff/queue/call-next/route");
    const res = await POST(
      new Request("http://localhost:3000/api/staff/queue/call-next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ counter_id: "33333333-3333-4333-8333-333333333333" }),
      })
    );
    expect(res.status).toBe(403);
  });

  it("blocks non-admin from managing services", async () => {
    mockRequireApiAuth.mockRejectedValueOnce(
      new AppError("FORBIDDEN", "You do not have permission to perform this action.", 403)
    );

    const { POST } = await import("@/app/api/admin/services/route");
    const res = await POST(
      new Request("http://localhost:3000/api/admin/services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    );
    expect(res.status).toBe(403);
  });

  it("prevents unsafe permanent deletion of departments with linked records", async () => {
    const makeCountQuery = (count: number) => ({
      select: () => ({
        eq: () => Promise.resolve({ count, error: null }),
      }),
    });

    mockRequireApiAuth.mockResolvedValueOnce({
      userId: "admin-1",
      email: "admin@college.edu",
      profile: { id: "admin-1", role: "admin", is_active: true },
      supabase: {
        from: (table: string) => {
          if (table === "services") return makeCountQuery(2);
          if (table === "counters") return makeCountQuery(2);
          return makeCountQuery(0);
        },
      },
    });

    const { DELETE } = await import("@/app/api/admin/departments/route");
    const res = await DELETE(
      new Request(
        "http://localhost:3000/api/admin/departments?id=11111111-1111-4111-8111-111111111111",
        { method: "DELETE" }
      )
    );
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error.code).toBe("DEPARTMENT_IN_USE");
  });

  it("allows safe permanent deletion of unused department", async () => {
    const makeCountQuery = () => ({
      select: () => ({
        eq: () => Promise.resolve({ count: 0, error: null }),
      }),
      delete: () => ({
        eq: () => Promise.resolve({ error: null }),
      }),
    });

    mockRequireApiAuth.mockResolvedValueOnce({
      userId: "admin-1",
      email: "admin@college.edu",
      profile: { id: "admin-1", role: "admin", is_active: true },
      supabase: {
        from: () => makeCountQuery(),
      },
    });

    const { DELETE } = await import("@/app/api/admin/departments/route");
    const res = await DELETE(
      new Request(
        "http://localhost:3000/api/admin/departments?id=11111111-1111-4111-8111-111111111111",
        { method: "DELETE" }
      )
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.deleted).toBe(true);
  });

  it("prevents admin from removing their own account and safely archives other staff", async () => {
    mockRequireApiAuth.mockResolvedValueOnce({
      userId: "11111111-1111-4111-8111-111111111111",
      email: "admin@college.edu",
      profile: { id: "11111111-1111-4111-8111-111111111111", role: "admin", is_active: true },
      supabase: {},
    });

    const { DELETE } = await import("@/app/api/admin/staff/route");
    const selfRes = await DELETE(
      new Request(
        "http://localhost:3000/api/admin/staff?id=11111111-1111-4111-8111-111111111111",
        { method: "DELETE" }
      )
    );
    expect(selfRes.status).toBe(403);

    const staffId = "22222222-2222-4222-8222-222222222222";
    mockRequireApiAuth.mockResolvedValueOnce({
      userId: "11111111-1111-4111-8111-111111111111",
      email: "admin@college.edu",
      profile: { id: "11111111-1111-4111-8111-111111111111", role: "admin", is_active: true },
      supabase: {
        from: (table: string) => {
          if (table === "profiles") {
            return {
              select: () => ({
                eq: () => ({
                  eq: () => ({
                    maybeSingle: () =>
                      Promise.resolve({ data: { id: staffId, role: "staff" }, error: null }),
                  }),
                }),
              }),
              update: () => ({
                eq: () => ({
                  eq: () => Promise.resolve({ error: null }),
                }),
              }),
            };
          }
          return {
            delete: () => ({
              eq: () => Promise.resolve({ error: null }),
            }),
          };
        },
      },
    });

    const okRes = await DELETE(
      new Request(`http://localhost:3000/api/admin/staff?id=${staffId}`, { method: "DELETE" })
    );
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json.data.archived).toBe(true);
  });
});
