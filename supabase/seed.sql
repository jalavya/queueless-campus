-- QueueLess Campus: Configurable Seed Data
-- Seeds system settings, 10 campus departments, services, and counters.
-- NOTE: Does NOT seed hardcoded production users or fabricated queue statistics.

INSERT INTO public.system_settings (
  id,
  college_name,
  college_timezone,
  allowed_email_domains,
  default_grace_minutes,
  default_max_daily_tokens,
  default_max_concurrent_queue,
  enforce_opening_hours
)
VALUES (
  'global',
  'QueueLess Campus University',
  'UTC',
  ARRAY[]::text[],
  10,
  500,
  100,
  false
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 10 CAMPUS DEPARTMENTS
-- ============================================================================
INSERT INTO public.departments (
  code, name, slug, description, location, opening_time, closing_time,
  is_active, allow_remote_tokens, max_daily_tokens, max_concurrent_queue, arrival_grace_minutes
)
VALUES
  ('ACC', 'Accounts', 'accounts', 'Tuition fee payments, no-dues clearance, receipts, and refunds.', 'Admin Block, Ground Floor, Wing A', '09:00', '17:00', true, true, 500, 100, 10),
  ('ADM', 'Administration', 'administration', 'Bonafide certificates, ID cards, enrollment verification, and records.', 'Admin Block, 1st Floor', '09:00', '17:00', true, true, 400, 80, 10),
  ('EXM', 'Examination Cell', 'examination-cell', 'Hall tickets, grade sheets, transcripts, revaluation, and degree certificates.', 'Academic Block B, Room 102', '09:30', '16:30', true, true, 450, 90, 10),
  ('LIB', 'Library', 'library', 'Book issue/return disputes, library clearance, thesis submission, and digital access.', 'Central Library, Help Desk', '08:30', '18:30', true, true, 350, 60, 10),
  ('SCH', 'Scholarship Cell', 'scholarship-cell', 'Merit & need-based scholarship applications, renewals, and disbursement queries.', 'Student Services Center, Room 204', '09:30', '16:30', true, true, 300, 75, 12),
  ('HST', 'Hostel Office', 'hostel-office', 'Room allocation, mess rebates, maintenance escalation, and hostel clearance.', 'Residential Complex, Block C', '09:00', '17:30', true, true, 300, 70, 10),
  ('PLC', 'Placement Cell', 'placement-cell', 'Campus recruitment registration, NOC letters, internship verification, and resume reviews.', 'Career & Placement Center, 2nd Floor', '09:30', '17:00', true, true, 250, 50, 10),
  ('ITS', 'IT Support', 'it-support', 'Campus Wi-Fi, LMS/SSO password resets, smart card activation, and lab access.', 'Innovation Hub, Ground Floor', '08:30', '17:30', true, true, 400, 80, 10),
  ('TRN', 'Transport', 'transport', 'Bus pass issuance, route changes, shuttle schedule queries, and transport refunds.', 'Gate 1 Transport Desk', '08:30', '16:30', true, true, 250, 60, 10),
  ('STW', 'Student Welfare', 'student-welfare', 'Counseling appointments, medical reimbursement, club approvals, and grievance redressal.', 'Student Union Building, Room 101', '09:00', '17:00', true, true, 250, 50, 15)
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- DEPARTMENT SERVICES
-- ============================================================================
WITH dept AS (SELECT id, code FROM public.departments)
INSERT INTO public.services (department_id, code, name, description, avg_service_minutes, priority_allowed, requires_documents)
SELECT d.id, s.code, s.name, s.description, s.avg_min, s.prio, s.docs
FROM dept d
JOIN (VALUES
  ('ACC', 'FEE-PAY', 'Fee Payment & Challan Verification', 'Verify semester tuition payment or collect fee challan.', 7, true, true),
  ('ACC', 'NO-DUES', 'No-Dues Financial Clearance', 'Obtain accounts clearance for graduation or transfer.', 10, true, true),
  ('ACC', 'REFUND', 'Caution Deposit & Fee Refund', 'Submit or track security deposit refund requests.', 12, false, true),

  ('ADM', 'BONAFIDE', 'Bonafide / Enrollment Certificate', 'Request official bonafide student status letter.', 6, true, false),
  ('ADM', 'ID-CARD', 'Student ID Card Issue / Replacement', 'New ID card pickup or lost card replacement.', 8, true, true),
  ('ADM', 'RECORDS', 'Document Attestation & Records', 'Official seal and verification of academic records.', 10, false, true),

  ('EXM', 'TRANSCRIPT', 'Official Transcript Request', 'Apply for or collect sealed academic transcripts.', 10, true, true),
  ('EXM', 'HALL-TKT', 'Hall Ticket & Admit Card Help', 'Resolve admit card discrepancies or duplicate prints.', 5, true, false),
  ('EXM', 'REVAL', 'Revaluation & Marksheet Query', 'Submit paper revaluation or grade correction forms.', 12, false, true),

  ('LIB', 'LIB-CLEAR', 'Library No-Dues Clearance', 'Clear pending library books and obtain stamp.', 5, true, false),
  ('LIB', 'THESIS-SUB', 'Thesis / Dissertation Archiving', 'Submit bound copy and digital PDF clearance.', 12, false, true),
  ('LIB', 'DIG-ACCESS', 'E-Resource & Remote Access Help', 'Activate IEEE/ACM/journal portal credentials.', 6, true, false),

  ('SCH', 'SCH-NEW', 'New Scholarship Verification', 'Document verification for state/central/merit aid.', 14, true, true),
  ('SCH', 'SCH-REN', 'Scholarship Renewal & Disbursement', 'Check status or submit annual renewal forms.', 10, true, true),

  ('HST', 'HST-ALLOC', 'Hostel Room Allocation / Change', 'Check-in allocation or room transfer requests.', 12, true, true),
  ('HST', 'MESS-REB', 'Mess Rebate & Billing Query', 'Apply for approved leave mess fee adjustment.', 7, false, true),

  ('PLC', 'NOC-INT', 'Internship NOC Letter', 'Request No Objection Certificate for external internships.', 8, true, true),
  ('PLC', 'REG-PORTAL', 'Placement Portal Verification', 'Verify CGPA and eligibility on placement portal.', 6, true, false),

  ('ITS', 'SSO-RESET', 'Campus Email / LMS Account Recovery', 'Reset institutional SSO, portal, or email MFA.', 5, true, false),
  ('ITS', 'WIFI-REG', 'Campus Wi-Fi & Device Onboarding', 'Register laptop/phone MAC or resolve network issues.', 7, false, false),

  ('TRN', 'BUS-PASS', 'Semester Bus Pass Issuance', 'Issue or renew campus shuttle smart pass.', 6, true, true),
  ('TRN', 'ROUTE-CHG', 'Route Change & Shuttle Query', 'Request pickup route transfer.', 8, false, false),

  ('STW', 'MED-CLAIM', 'Student Insurance / Medical Claim', 'Submit medical reimbursement documentation.', 12, true, true),
  ('STW', 'COUNSEL', 'Welfare & Grievance Support Desk', 'Confidential welfare consultation or club permit.', 15, true, false)
) AS s(dept_code, code, name, description, avg_min, prio, docs)
  ON d.code = s.dept_code
ON CONFLICT (department_id, code) DO NOTHING;

-- ============================================================================
-- DEFAULT COUNTERS (2 COUNTERS PER DEPARTMENT)
-- ============================================================================
INSERT INTO public.counters (department_id, name, counter_number, status, is_priority_counter)
SELECT d.id, 'Counter ' || c.num, c.num, 'offline'::public.counter_status, (c.num = 2 AND d.code IN ('ACC', 'ADM', 'EXM'))
FROM public.departments d
CROSS JOIN (VALUES (1), (2)) AS c(num)
ON CONFLICT (department_id, counter_number) DO NOTHING;
