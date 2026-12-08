import { apiSuccess } from "@/lib/api-response";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";

export async function GET() {
  return apiSuccess({
    status: "ok",
    supabaseConfigured: isSupabaseConfigured(),
    adminProvisioningConfigured: isServiceRoleConfigured(),
    timestamp: new Date().toISOString(),
  });
}
