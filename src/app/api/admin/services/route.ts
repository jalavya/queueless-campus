import { z } from "zod";
import { AppError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { serviceSchema } from "@/lib/validations";

const updateServiceSchema = serviceSchema.partial().extend({
  id: z.string().uuid(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId");

    let query = ctx.supabase
      .from("services")
      .select("*, department:departments(id, code, name)")
      .order("name", { ascending: true });

    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }

    const [{ data, error }, { data: tokens }] = await Promise.all([
      query,
      ctx.supabase.from("tokens").select("id, service_id"),
    ]);

    if (error) throw error;

    const tokCounts = new Map<string, number>();
    for (const t of tokens ?? []) {
      tokCounts.set(t.service_id, (tokCounts.get(t.service_id) ?? 0) + 1);
    }

    const enriched = (data ?? []).map((svc) => {
      const tokens_count = tokCounts.get(svc.id) ?? 0;
      return {
        ...svc,
        tokens_count,
        is_safe_to_delete: tokens_count === 0,
      };
    });

    return apiSuccess({ services: enriched });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const parsed = serviceSchema.parse(body);

    const { data: dept, error: deptErr } = await ctx.supabase
      .from("departments")
      .select("id")
      .eq("id", parsed.department_id)
      .maybeSingle();

    if (deptErr) throw deptErr;
    if (!dept) {
      throw new AppError("NOT_FOUND", "Selected department does not exist.", 404);
    }

    const { data, error } = await ctx.supabase
      .from("services")
      .insert(parsed)
      .select("*, department:departments(id, code, name)")
      .single();

    if (error) throw error;
    return apiSuccess({ service: data }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const { id, ...fields } = updateServiceSchema.parse(body);

    if (fields.department_id) {
      const { data: dept, error: deptErr } = await ctx.supabase
        .from("departments")
        .select("id")
        .eq("id", fields.department_id)
        .maybeSingle();
      if (deptErr) throw deptErr;
      if (!dept) {
        throw new AppError("NOT_FOUND", "Selected department does not exist.", 404);
      }
    }

    const { data, error } = await ctx.supabase
      .from("services")
      .update(fields)
      .eq("id", id)
      .select("*, department:departments(id, code, name)")
      .single();

    if (error) throw error;
    return apiSuccess({ service: data });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const id = z.string().uuid().parse(searchParams.get("id"));

    const { count: tokensCount, error: tokErr } = await ctx.supabase
      .from("tokens")
      .select("*", { count: "exact", head: true })
      .eq("service_id", id);

    if (tokErr) throw tokErr;

    if ((tokensCount ?? 0) > 0) {
      throw new AppError(
        "SERVICE_IN_USE",
        `Cannot permanently delete this service because ${tokensCount} token(s) reference it. Disable it instead.`,
        409
      );
    }

    const { error } = await ctx.supabase.from("services").delete().eq("id", id);
    if (error) throw error;
    return apiSuccess({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
