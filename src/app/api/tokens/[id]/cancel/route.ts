import { z } from "zod";
import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";

const cancelBodySchema = z.object({
  reason: z.string().trim().max(250).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiAuth();
    const { id } = await context.params;
    const raw = await request.json().catch(() => ({}));
    const { reason } = cancelBodySchema.parse(raw);

    const { data, error } = await ctx.supabase.rpc("cancel_token", {
      p_actor_id: ctx.userId,
      p_token_id: id,
      p_reason: reason ?? null,
    });

    if (error) throw error;
    return apiSuccess(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
