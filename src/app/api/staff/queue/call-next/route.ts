import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth, verifyStaffCounterAccess } from "@/lib/auth";
import { counterActionSchema } from "@/lib/validations";

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["staff", "admin"]);
    const body = await request.json();
    const { counter_id } = counterActionSchema.parse(body);

    await verifyStaffCounterAccess(ctx, counter_id);

    const { data, error } = await ctx.supabase.rpc("call_next_token", {
      p_actor_id: ctx.userId,
      p_counter_id: counter_id,
    });

    if (error) throw error;
    return apiSuccess(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
