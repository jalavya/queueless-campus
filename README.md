# QueueLess Campus

A production-minded hybrid digital queue management platform for colleges built with **Next.js App Router (TypeScript)**, **Tailwind CSS**, **Supabase PostgreSQL / Auth / Realtime**, **Zod**, **React Hook Form**, and **Recharts**.

---

## Key Features

### 1. Student Portal (`/student`)
- College email registration & login with role-based routing.
- Browse all active departments, opening hours, live counter counts, and estimated wait times.
- **Hybrid Queue Joining**:
  - **Remote Tokens**: Generate a token from anywhere on campus and tap **Check In** within the department's arrival grace period when called.
  - **On-Site QR Tokens**: Scan a department's revocable QR poster (`/qr/[qrToken]`) to verify physical arrival and join immediately.
- Real-time live token tracking (`/student/tokens/[id]`) powered by Supabase Realtime (`tokens`, `counters`, `notifications`), grace countdown timer, token history, and profile management.

### 2. Staff Counter Desk (`/staff`)
- Strictly scoped to assigned departments and counters (enforced via RLS + API checks + PL/pgSQL RPCs).
- One-click **Call Next** (`FOR UPDATE SKIP LOCKED` prevents double-assignment under concurrent staff clicks).
- **Start Service**, **Complete Service**, **Skip Absent**, and **Pause / Resume / Offline** counter controls.
- Full immutable audit logging in `token_events`.

### 3. Super Admin Console (`/admin`)
- Manage departments (opening hours, daily/concurrent limits, arrival grace periods, remote toggle).
- Generate and revoke cryptographic, unguessable department/service QR codes with downloadable PNG posters.
- Manage services, counters, staff provisioning (`SUPABASE_SERVICE_ROLE_KEY`), and student accounts.
- Monitor all live queues, sweep expired grace tokens, and grant authorized priority levels.
- Real PostgreSQL analytics & Recharts dashboards with date/department filters and CSV export.

---

## Project Structure

```text
src/
  app/
    api/                 # Zod-validated, rate-limited API Route Handlers
    admin/               # Super Admin pages & Recharts analytics
    staff/               # Staff counter desk & queue management pages
    student/             # Student dashboard, booking, tracking & notifications
    qr/[qrToken]/        # Server-verified QR entry flow
    login/, register/, setup/
  components/
    ui/                  # Reusable shadcn/ui primitives
    shared/              # PortalShell, StatusBadges, SetupBanner, EmptyState
    student/, staff/, admin/
  lib/
    supabase/            # browser, server, and server-only admin clients
    auth.ts              # Server-side auth & RBAC verification helpers
    queue-math.ts        # FIFO/priority ordering, ETA & status transition logic
    rate-limit.ts        # Sliding-window rate limiter
    validations.ts       # Zod schemas
  proxy.ts               # Next.js 16 session refresh & route guard
supabase/
  migrations/
    0001_initial_schema.sql
    0002_rls_and_functions.sql
  seed.sql               # 10 campus departments, services, and counters
```

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:
```bash
cp .env.example .env.local
```

Required variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only, required for Admin staff account creation)
- `NEXT_PUBLIC_APP_URL` (e.g., `http://localhost:3000` or your Vercel URL)
- `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS` (optional comma-separated list, e.g. `college.edu`)

### 3. Apply Supabase SQL Migrations & Seed Data
In your Supabase Dashboard **SQL Editor** (or using Supabase CLI `supabase db push`), run in order:
1. [`supabase/migrations/0001_initial_schema.sql`](supabase/migrations/0001_initial_schema.sql)
2. [`supabase/migrations/0002_rls_and_functions.sql`](supabase/migrations/0002_rls_and_functions.sql)
3. [`supabase/migrations/0003_permissions_and_rls_fix.sql`](supabase/migrations/0003_permissions_and_rls_fix.sql)
4. [`supabase/seed.sql`](supabase/seed.sql)

This creates all 11 tables, enums, partial unique indexes, RLS policies, Realtime publications, atomic PL/pgSQL queue RPCs (`create_queue_token`, `call_next_token`, `student_check_in_token`, `start_serving_token`, `complete_token`, `skip_token`, `cancel_token`, `toggle_counter_status`, `validate_qr_token`), and seeds the 10 campus departments:
`Accounts`, `Administration`, `Examination Cell`, `Library`, `Scholarship Cell`, `Hostel Office`, `Placement Cell`, `IT Support`, `Transport`, and `Student Welfare`.

### 4. Bootstrap Your First Super Admin
1. Register an account via `/register` (self-signup always assigns `student` role for security).
2. In Supabase SQL Editor, promote that user to `admin`:
   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE email = 'admin@yourcollege.edu';
   ```
3. Sign in at `/login` to access `/admin`, create staff accounts, assign counters, and generate department QR posters.

### 5. Run Locally
```bash
npm run dev
```

---

## Verification & Testing

```bash
npm test          # Run Vitest unit & API security tests
npm run lint      # Run ESLint
npx tsc --noEmit  # Run TypeScript typecheck
npm run build     # Production Next.js build
```

---

## Vercel Deployment Checklist

1. **Push to GitHub**
   Ensure `.env.local` is gitignored (covered by `.gitignore`) and never committed.
2. **Import into Vercel**
   Connect your GitHub repository in the Vercel Dashboard.
3. **Configure Environment Variables in Vercel**
   In **Project Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL` (`https://<PROJECT_REF>.supabase.co`, no trailing `/rest/v1/`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only — **never** prefix with `NEXT_PUBLIC_`)
   - `NEXT_PUBLIC_APP_URL` (`https://your-domain.vercel.app`)
   - `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS` (optional comma-separated list)
4. **Configure Supabase Auth Redirect URLs**
   In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to `https://your-domain.vercel.app`
   - Add Redirect URLs:
     - `https://your-domain.vercel.app/auth/callback`
     - `http://localhost:3000/auth/callback` (for local development)
5. **Deploy & Verify**
   - Visit `/api/health` on your deployed domain to verify `supabaseConfigured: true` and `adminProvisioningConfigured: true`.
   - Test student registration, email verification callback (`/auth/callback`), QR camera scanning (requires HTTPS in production), staff queue desk, and admin analytics.
