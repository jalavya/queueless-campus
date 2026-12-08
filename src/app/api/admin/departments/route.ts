import { z } from "zod";
import { AppError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { departmentSchema } from "@/lib/validations";

const SEED_DEPARTMENT_CODES = new Set([
  "ACC",
  "ADM",
  "EXM",
  "LIB",
  "SCH",
  "HST",
  "PLC",
  "ITS",
  "TRN",
  "STW",
]);

const updateDepartmentSchema = departmentSchema.partial().extend({
  id: z.string().uuid(),
});

export async function GET() {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const [
      { data: departments, error: deptErr },
      { data: services },
      { data: counters },
      { data: tokens },
    ] = await Promise.all([
      ctx.supabase.from("departments").select("*").order("name", { ascending: true }),
      ctx.supabase.from("services").select("id, department_id"),
      ctx.supabase.from("counters").select("id, department_id"),
      ctx.supabase.from("tokens").select("id, department_id"),
    ]);

    if (deptErr) throw deptErr;

    const svcCounts = new Map<string, number>();
    for (const s of services ?? []) {
      svcCounts.set(s.department_id, (svcCounts.get(s.department_id) ?? 0) + 1);
    }
    const cntCounts = new Map<string, number>();
    for (const c of counters ?? []) {
      cntCounts.set(c.department_id, (cntCounts.get(c.department_id) ?? 0) + 1);
    }
    const tokCounts = new Map<string, number>();
    for (const t of tokens ?? []) {
      tokCounts.set(t.department_id, (tokCounts.get(t.department_id) ?? 0) + 1);
    }

    const enriched = (departments ?? []).map((dept) => {
      const services_count = svcCounts.get(dept.id) ?? 0;
      const counters_count = cntCounts.get(dept.id) ?? 0;
      const tokens_count = tokCounts.get(dept.id) ?? 0;
      return {
        ...dept,
        services_count,
        counters_count,
        tokens_count,
        is_seeded: SEED_DEPARTMENT_CODES.has(dept.code),
        is_safe_to_delete: services_count === 0 && counters_count === 0 && tokens_count === 0,
      };
    });

    return apiSuccess({ departments: enriched });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const parsed = departmentSchema.parse(body);

    const { data, error } = await ctx.supabase
      .from("departments")
      .insert(parsed)
      .select("*")
      .single();

    if (error) throw error;
    return apiSuccess({ department: data }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const { id, ...fields } = updateDepartmentSchema.parse(body);

    const { data, error } = await ctx.supabase
      .from("departments")
      .update(fields)
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;
    return apiSuccess({ department: data });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const id = z.string().uuid().parse(searchParams.get("id"));

    const [
      { count: servicesCount, error: svcErr },
      { count: countersCount, error: cntErr },
      { count: tokensCount, error: tokErr },
    ] = await Promise.all([
      ctx.supabase
        .from("services")
        .select("*", { count: "exact", head: true })
        .eq("department_id", id),
      ctx.supabase
        .from("counters")
        .select("*", { count: "exact", head: true })
        .eq("department_id", id),
      ctx.supabase
        .from("tokens")
        .select("*", { count: "exact", head: true })
        .eq("department_id", id),
    ]);

    if (svcErr) throw svcErr;
    if (cntErr) throw cntErr;
    if (tokErr) throw tokErr;

    if ((servicesCount ?? 0) > 0 || (countersCount ?? 0) > 0 || (tokensCount ?? 0) > 0) {
      throw new AppError(
        "DEPARTMENT_IN_USE",
        `Cannot permanently delete this department because it has ${servicesCount ?? 0} service(s), ${countersCount ?? 0} counter(s), and ${tokensCount ?? 0} token(s). Deactivate/archive it instead.`,
        409
      );
    }

    const { error } = await ctx.supabase.from("departments").delete().eq("id", id);
    if (error) throw error;
    return apiSuccess({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
