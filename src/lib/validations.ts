import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid college email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
    email: z.string().trim().email("Enter a valid college email address"),
    student_roll_number: z
      .string()
      .trim()
      .min(3, "Enter your campus roll / ID number")
      .max(40),
    phone: z
      .string()
      .trim()
      .max(20)
      .optional()
      .or(z.literal("")),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(72),
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  phone: z.string().trim().max(20).nullable().optional(),
  student_roll_number: z.string().trim().min(3).max(40).nullable().optional(),
});

export const createTokenSchema = z
  .object({
    department_id: z.string().uuid("Invalid department"),
    service_id: z.string().uuid("Invalid service"),
    mode: z.enum(["remote", "onsite"]),
    qr_token: z.string().trim().min(16).max(256).optional(),
    notes: z.string().trim().max(300).optional(),
    priority_level: z.number().int().min(0).max(10).optional(),
    priority_reason: z.string().trim().max(200).optional(),
    student_id: z.string().uuid().optional(),
  })
  .refine(
    (data) => data.mode !== "onsite" || Boolean(data.qr_token && data.qr_token.length >= 16),
    {
      message: "On-site queue requires scanning a valid department QR code",
      path: ["qr_token"],
    }
  );

export const qrValidateSchema = z.object({
  qr_token: z.string().trim().min(16, "Invalid QR identifier").max(256),
});

export const counterActionSchema = z.object({
  counter_id: z.string().uuid("Invalid counter"),
});

export const counterStatusSchema = z.object({
  counter_id: z.string().uuid("Invalid counter"),
  status: z.enum(["active", "paused", "offline"]),
});

export const tokenActionSchema = z.object({
  token_id: z.string().uuid("Invalid token"),
  counter_id: z.string().uuid().optional(),
  reason: z.string().trim().max(250).optional(),
});

export const grantPrioritySchema = z.object({
  token_id: z.string().uuid(),
  priority_level: z.number().int().min(0).max(10),
  reason: z.string().trim().min(2, "Provide a reason for priority").max(200),
});

export const departmentSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, "Code must be 2-10 uppercase letters/numbers"),
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, or hyphens"),
  description: z.string().trim().max(500).default(""),
  location: z.string().trim().max(200).default(""),
  opening_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid time format (HH:MM)"),
  closing_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid time format (HH:MM)"),
  is_active: z.boolean().default(true),
  allow_remote_tokens: z.boolean().default(true),
  max_daily_tokens: z.coerce.number().int().min(1).max(10000),
  max_concurrent_queue: z.coerce.number().int().min(1).max(2000),
  arrival_grace_minutes: z.coerce.number().int().min(1).max(60),
});

export const serviceSchema = z.object({
  department_id: z.string().uuid(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,20}$/, "Code must be 2-20 uppercase characters/hyphens"),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).default(""),
  avg_service_minutes: z.coerce.number().int().min(1).max(180),
  priority_allowed: z.boolean().default(true),
  requires_documents: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export const counterCreateSchema = z.object({
  department_id: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  counter_number: z.coerce.number().int().min(1).max(99),
  is_priority_counter: z.boolean().default(false),
  status: z.enum(["active", "paused", "offline"]).default("offline"),
});

export const staffCreateSchema = z.object({
  email: z.string().trim().email(),
  full_name: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(72),
  department_id: z.string().uuid(),
  counter_ids: z.array(z.string().uuid()).default([]),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
});

export const staffUpdateSchema = z.object({
  staff_id: z.string().uuid(),
  department_id: z.string().uuid().nullable().optional(),
  counter_ids: z.array(z.string().uuid()).optional(),
  is_active: z.boolean().optional(),
});

export const studentUpdateSchema = z.object({
  student_id: z.string().uuid(),
  is_active: z.boolean(),
});

export const qrCreateSchema = z.object({
  department_id: z.string().uuid(),
  service_id: z.string().uuid().nullable().optional(),
  label: z.string().trim().min(2).max(100),
  expires_at: z.string().datetime().nullable().optional(),
});

export const systemSettingsSchema = z.object({
  college_name: z.string().trim().min(2).max(150),
  college_timezone: z.string().trim().min(1).max(60),
  allowed_email_domains: z.array(z.string().trim().toLowerCase()).default([]),
  default_grace_minutes: z.coerce.number().int().min(1).max(60),
  default_max_daily_tokens: z.coerce.number().int().min(10).max(10000),
  default_max_concurrent_queue: z.coerce.number().int().min(5).max(2000),
  enforce_opening_hours: z.boolean(),
});
