import { z } from "zod";
import { AppError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { isServiceRoleConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { staffCreateSchema, staffUpdateSchema } from "@/lib/validations";

export async function GET() {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const [{ data: staff, error: staffErr }, { data: assignments, error: assignErr }] =
      await Promise.all([
        ctx.supabase
          .from("profiles")
          .select("*, department:departments(id, code, name)")
          .eq("role", "staff")
          .order("full_name", { ascending: true }),
        ctx.supabase
          .from("counter_staff")
          .select("*, counter:counters(id, name, counter_number, department_id)"),
      ]);

    if (staffErr) throw staffErr;
    if (assignErr) throw assignErr;

    const enriched = (staff ?? []).map((member) => ({
      ...member,
      counters: (assignments ?? [])
        .filter((a) => a.staff_id === member.id)
        .map((a) => a.counter),
    }));

    const archivedStaff = enriched.filter(
      (m) => !m.is_active && !m.department_id && m.counters.length === 0
    );
    const activeStaff = enriched.filter(
      (m) => m.is_active || Boolean(m.department_id) || m.counters.length > 0
    );

    return apiSuccess({ staff: enriched, activeStaff, archivedStaff });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    if (!isServiceRoleConfigured()) {
      throw new AppError(
        "SERVICE_ROLE_MISSING",
        "SUPABASE_SERVICE_ROLE_KEY must be configured on the server to provision staff accounts.",
        503
      );
    }

    const body = await request.json();
    const parsed = staffCreateSchema.parse(body);

    const adminClient = createAdminClient();
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email: parsed.email,
      password: parsed.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.full_name,
        phone: parsed.phone ?? "",
      },
    });

    if (createErr || !created.user) {
      throw new AppError("AUTH_CREATE_FAILED", createErr?.message ?? "Failed to create staff user", 400);
    }

    const userId = created.user.id;

    const { error: profErr } = await adminClient
      .from("profiles")
      .upsert({
        id: userId,
        email: parsed.email,
        full_name: parsed.full_name,
        role: "staff",
        department_id: parsed.department_id,
        phone: parsed.phone || null,
        is_active: true,
      });

    if (profErr) throw profErr;

    if (parsed.counter_ids.length > 0) {
      const rows = parsed.counter_ids.map((counterId, idx) => ({
        counter_id: counterId,
        staff_id: userId,
        is_primary: idx === 0,
      }));
      const { error: csErr } = await ctx.supabase.from("counter_staff").insert(rows);
      if (csErr) throw csErr;
    }

    return apiSuccess({ staff_id: userId }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const parsed = staffUpdateSchema.parse(body);

    const updates: Record<string, unknown> = {};
    if (parsed.department_id !== undefined) updates.department_id = parsed.department_id;
    if (parsed.is_active !== undefined) updates.is_active = parsed.is_active;

    if (Object.keys(updates).length > 0) {
      const { error: updErr } = await ctx.supabase
        .from("profiles")
        .update(updates)
        .eq("id", parsed.staff_id)
        .eq("role", "staff");
      if (updErr) throw updErr;
    }

    if (parsed.counter_ids !== undefined) {
      const { error: delErr } = await ctx.supabase
        .from("counter_staff")
        .delete()
        .eq("staff_id", parsed.staff_id);
      if (delErr) throw delErr;

      if (parsed.counter_ids.length > 0) {
        const rows = parsed.counter_ids.map((counterId, idx) => ({
          counter_id: counterId,
          staff_id: parsed.staff_id,
          is_primary: idx === 0,
        }));
        const { error: insErr } = await ctx.supabase.from("counter_staff").insert(rows);
        if (insErr) throw insErr;
      }
    }

    return apiSuccess({ updated: true });
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * Safely removes a staff member from active staff management and counter assignments
 * via soft-archival (preserves profiles row, historical tokens, and token_events audit trail).
 */
export async function DELETE(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const staffId = z.string().uuid().parse(searchParams.get("id"));

    if (staffId === ctx.userId) {
      throw new AppError("FORBIDDEN", "You cannot remove your own account.", 403);
    }

    const { data: target, error: findErr } = await ctx.supabase
      .from("profiles")
      .select("id, role")
      .eq("id", staffId)
      .eq("role", "staff")
      .maybeSingle();

    if (findErr) throw findErr;
    if (!target) {
      throw new AppError("NOT_FOUND", "Staff member not found.", 404);
    }

    const { error: csDelErr } = await ctx.supabase
      .from("counter_staff")
      .delete()
      .eq("staff_id", staffId);
    if (csDelErr) throw csDelErr;

    const { error: profUpdErr } = await ctx.supabase
      .from("profiles")
      .update({
        is_active: false,
        department_id: null,
      })
      .eq("id", staffId)
      .eq("role", "staff");
    if (profUpdErr) throw profUpdErr;

    return apiSuccess({ removed: true, archived: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
