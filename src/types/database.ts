export type UserRole = "student" | "staff" | "admin";

export type TokenMode = "remote" | "onsite";

export type TokenStatus =
  | "waiting"
  | "called"
  | "serving"
  | "completed"
  | "skipped"
  | "cancelled"
  | "expired";

export type CounterStatus = "active" | "paused" | "offline";

export type TokenEventType =
  | "created"
  | "called"
  | "checked_in"
  | "serving_started"
  | "completed"
  | "skipped"
  | "cancelled"
  | "expired"
  | "requeued"
  | "priority_granted";

export type NotificationType =
  | "token_created"
  | "token_called"
  | "check_in_reminder"
  | "service_started"
  | "token_completed"
  | "token_skipped"
  | "token_cancelled"
  | "token_expired"
  | "system";

export interface SystemSettings {
  id: string;
  college_name: string;
  college_timezone: string;
  allowed_email_domains: string[];
  default_grace_minutes: number;
  default_max_daily_tokens: number;
  default_max_concurrent_queue: number;
  enforce_opening_hours: boolean;
  updated_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  student_roll_number: string | null;
  phone: string | null;
  department_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  slug: string;
  description: string;
  location: string;
  opening_time: string;
  closing_time: string;
  is_active: boolean;
  allow_remote_tokens: boolean;
  max_daily_tokens: number;
  max_concurrent_queue: number;
  arrival_grace_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface Service {
  id: string;
  department_id: string;
  code: string;
  name: string;
  description: string;
  avg_service_minutes: number;
  priority_allowed: boolean;
  requires_documents: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Counter {
  id: string;
  department_id: string;
  name: string;
  counter_number: number;
  status: CounterStatus;
  current_token_id: string | null;
  is_priority_counter: boolean;
  last_status_change_at: string;
  created_at: string;
  updated_at: string;
}

export interface CounterStaff {
  id: string;
  counter_id: string;
  staff_id: string;
  is_primary: boolean;
  assigned_at: string;
}

export interface DepartmentQR {
  id: string;
  department_id: string;
  service_id: string | null;
  qr_token: string;
  label: string;
  is_active: boolean;
  expires_at: string | null;
  created_by: string | null;
  revoked_at: string | null;
  revoked_by: string | null;
  created_at: string;
}

export interface QueueToken {
  id: string;
  token_date: string;
  sequence_number: number;
  token_number: string;
  student_id: string;
  department_id: string;
  service_id: string;
  counter_id: string | null;
  mode: TokenMode;
  status: TokenStatus;
  priority_level: number;
  priority_reason: string | null;
  qr_id: string | null;
  checked_in_at: string | null;
  called_at: string | null;
  grace_deadline_at: string | null;
  serving_started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  skipped_at: string | null;
  expired_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface TokenEvent {
  id: string;
  token_id: string;
  actor_id: string | null;
  event_type: TokenEventType;
  from_status: TokenStatus | null;
  to_status: TokenStatus | null;
  counter_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  token_id: string | null;
  type: NotificationType;
  title: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface TokenWithRelations extends QueueToken {
  department?: Pick<Department, "id" | "code" | "name" | "location" | "arrival_grace_minutes">;
  service?: Pick<Service, "id" | "code" | "name" | "avg_service_minutes">;
  counter?: Pick<Counter, "id" | "name" | "counter_number" | "status"> | null;
  student?: Pick<Profile, "id" | "full_name" | "email" | "student_roll_number"> | null;
}

export interface QueueMetrics {
  waiting_count: number;
  called_count: number;
  serving_count: number;
  active_counters: number;
  avg_service_minutes: number;
  estimated_wait_minutes: number;
}

export interface QRValidationResult {
  valid: boolean;
  reason?: string;
  qr_id?: string;
  label?: string;
  department_id?: string;
  department_name?: string;
  department_code?: string;
  service_id?: string | null;
  service_name?: string | null;
}
