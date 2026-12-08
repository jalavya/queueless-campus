import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { profileUpdateSchema } from "@/lib/validations";

export async function GET() {
  try {
    const ctx = await requireApiAuth();
    return apiSuccess({ profile: ctx.profile });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth();
    const body = await request.json();
    const parsed = profileUpdateSchema.parse(body);

    const { data, error } = await ctx.supabase
      .from("profiles")
      .update({
        full_name: parsed.full_name,
        phone: parsed.phone ?? null,
        ...(ctx.profile.role === "student" && parsed.student_roll_number !== undefined
          ? { student_roll_number: parsed.student_roll_number }
          : {}),
      })
      .eq("id", ctx.userId)
      .select("*")
      .single();

    if (error) throw error;
    return apiSuccess({ profile: data });
  } catch (err) {
    return handleRouteError(err);
  }
}
