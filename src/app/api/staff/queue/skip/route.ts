import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { tokenActionSchema } from "@/lib/validations";

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["staff", "admin"]);
    const body = await request.json();
    const { token_id, reason } = tokenActionSchema.parse(body);

    const { data, error } = await ctx.supabase.rpc("skip_token", {
      p_actor_id: ctx.userId,
      p_token_id: token_id,
      p_reason: reason ?? null,
    });

    if (error) throw error;
    return apiSuccess(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
