import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiAuth(["student", "admin"]);
    const { id } = await context.params;

    const { data, error } = await ctx.supabase.rpc("student_check_in_token", {
      p_student_id: ctx.userId,
      p_token_id: id,
    });

    if (error) throw error;
    return apiSuccess(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
