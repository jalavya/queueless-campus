import { describe, expect, it } from "vitest";
import {
  createTokenSchema,
  departmentSchema,
  qrValidateSchema,
  registerSchema,
} from "@/lib/validations";

describe("Zod validations", () => {
  const deptId = "11111111-1111-4111-8111-111111111111";
  const svcId = "22222222-2222-4222-8222-222222222222";

  it("allows remote tokens without qr_token", () => {
    const parsed = createTokenSchema.safeParse({
      department_id: deptId,
      service_id: svcId,
      mode: "remote",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects onsite tokens without a valid qr_token", () => {
    const missing = createTokenSchema.safeParse({
      department_id: deptId,
      service_id: svcId,
      mode: "onsite",
    });
    expect(missing.success).toBe(false);

    const valid = createTokenSchema.safeParse({
      department_id: deptId,
      service_id: svcId,
      mode: "onsite",
      qr_token: "abcdefghijklmnop123456",
    });
    expect(valid.success).toBe(true);
  });

  it("enforces matching passwords on student registration", () => {
    const mismatch = registerSchema.safeParse({
      full_name: "Priya Nair",
      email: "priya@college.edu",
      student_roll_number: "2024EE012",
      password: "Password123!",
      confirm_password: "DifferentPassword",
    });
    expect(mismatch.success).toBe(false);
  });

  it("normalizes and validates department codes", () => {
    const result = departmentSchema.safeParse({
      code: "acc",
      name: "Accounts",
      slug: "accounts",
      opening_time: "09:00",
      closing_time: "17:00",
      max_daily_tokens: 500,
      max_concurrent_queue: 100,
      arrival_grace_minutes: 10,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.code).toBe("ACC");
    }
  });

  it("rejects short QR identifiers", () => {
    expect(qrValidateSchema.safeParse({ qr_token: "short" }).success).toBe(false);
    expect(
      qrValidateSchema.safeParse({ qr_token: "0123456789abcdef0123456789abcdef" }).success
    ).toBe(true);
  });
});
