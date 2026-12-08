import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { studentUpdateSchema } from "@/lib/validations";

export async function GET(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("q")?.trim();

    let query = ctx.supabase
      .from("profiles")
      .select("*")
      .eq("role", "student")
      .order("created_at", { ascending: false })
      .limit(100);

    if (search) {
      query = query.or(
        `full_name.ilike.%${search}%,email.ilike.%${search}%,student_roll_number.ilike.%${search}%`
      );
    }

    const { data, error } = await query;
    if (error) throw error;
    return apiSuccess({ students: data ?? [] });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const parsed = studentUpdateSchema.parse(body);

    const { data, error } = await ctx.supabase
      .from("profiles")
      .update({ is_active: parsed.is_active })
      .eq("id", parsed.student_id)
      .eq("role", "student")
      .select("*")
      .single();

    if (error) throw error;
    return apiSuccess({ student: data });
  } catch (err) {
    return handleRouteError(err);
  }
}
