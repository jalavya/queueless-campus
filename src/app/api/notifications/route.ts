import { z } from "zod";
import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import type { Notification } from "@/types/database";

const markReadSchema = z.object({
  notification_id: z.string().uuid().optional(),
  mark_all: z.boolean().optional(),
});

export async function GET() {
  try {
    const ctx = await requireApiAuth();
    const { data, error } = await ctx.supabase
      .from("notifications")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(50)
      .returns<Notification[]>();

    if (error) throw error;
    const unreadCount = (data ?? []).filter((n) => !n.is_read).length;

    return apiSuccess({ notifications: data ?? [], unreadCount });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth();
    const body = await request.json();
    const parsed = markReadSchema.parse(body);

    const now = new Date().toISOString();

    if (parsed.mark_all) {
      const { error } = await ctx.supabase
        .from("notifications")
        .update({ is_read: true, read_at: now })
        .eq("user_id", ctx.userId)
        .eq("is_read", false);
      if (error) throw error;
    } else if (parsed.notification_id) {
      const { error } = await ctx.supabase
        .from("notifications")
        .update({ is_read: true, read_at: now })
        .eq("id", parsed.notification_id)
        .eq("user_id", ctx.userId);
      if (error) throw error;
    }

    return apiSuccess({ updated: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
