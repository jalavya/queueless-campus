import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { systemSettingsSchema } from "@/lib/validations";

export async function GET() {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { data, error } = await ctx.supabase
      .from("system_settings")
      .select("*")
      .eq("id", "global")
      .single();

    if (error) throw error;
    return apiSuccess({ settings: data });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const parsed = systemSettingsSchema.parse(body);

    const { data, error } = await ctx.supabase
      .from("system_settings")
      .update(parsed)
      .eq("id", "global")
      .select("*")
      .single();

    if (error) throw error;
    return apiSuccess({ settings: data });
  } catch (err) {
    return handleRouteError(err);
  }
}
