import { z } from "zod";
import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { counterCreateSchema } from "@/lib/validations";

const updateCounterSchema = counterCreateSchema.partial().extend({
  id: z.string().uuid(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId");

    let query = ctx.supabase
      .from("counters")
      .select(
        `
        *,
        department:departments(id, code, name),
        assignments:counter_staff(id, staff_id, is_primary, staff:profiles(id, full_name, email))
      `
      )
      .order("counter_number", { ascending: true });

    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return apiSuccess({ counters: data ?? [] });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const parsed = counterCreateSchema.parse(body);

    const { data, error } = await ctx.supabase
      .from("counters")
      .insert(parsed)
      .select("*, department:departments(id, code, name)")
      .single();

    if (error) throw error;
    return apiSuccess({ counter: data }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const { id, ...fields } = updateCounterSchema.parse(body);

    const { data, error } = await ctx.supabase
      .from("counters")
      .update(fields)
      .eq("id", id)
      .select("*, department:departments(id, code, name)")
      .single();

    if (error) throw error;
    return apiSuccess({ counter: data });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const id = z.string().uuid().parse(searchParams.get("id"));

    const { error } = await ctx.supabase.from("counters").delete().eq("id", id);
    if (error) throw error;
    return apiSuccess({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
