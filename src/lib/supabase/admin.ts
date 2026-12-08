import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv, isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";

/**
 * Strictly server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Only invoke after explicitly verifying admin privileges on the caller's session.
 */
export function createAdminClient() {
  if (!isSupabaseConfigured() || !isServiceRoleConfigured()) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL is missing. Configure .env.local to use admin provisioning."
    );
  }

  const { url } = getSupabasePublicEnv();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
