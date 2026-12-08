import { AppError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth, verifyStaffCounterAccess } from "@/lib/auth";
import { tokenActionSchema } from "@/lib/validations";

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["staff", "admin"]);
    const body = await request.json();
    const { token_id, counter_id } = tokenActionSchema.parse(body);

    if (!counter_id) {
      throw new AppError("VALIDATION_ERROR", "counter_id is required", 400);
    }

    await verifyStaffCounterAccess(ctx, counter_id);

    const { data, error } = await ctx.supabase.rpc("start_serving_token", {
      p_actor_id: ctx.userId,
      p_token_id: token_id,
      p_counter_id: counter_id,
    });

    if (error) throw error;
    return apiSuccess(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
