import { apiError, apiSuccess, handleRouteError } from "@/lib/api-response";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { qrValidateSchema } from "@/lib/validations";
import type { QRValidationResult } from "@/types/database";

export async function POST(request: Request) {
  try {
    if (!isSupabaseConfigured()) {
      return apiError("SUPABASE_UNCONFIGURED", "Supabase is not configured.", 503);
    }

    const ip = getClientIp(request.headers);
    const rate = checkRateLimit(`qr-validate:${ip}`, 30, 60_000);
    if (!rate.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Too many QR verification attempts. Please wait a moment.",
        429,
        undefined,
        { "Retry-After": String(rate.retryAfterSeconds) }
      );
    }

    const body = await request.json();
    const { qr_token } = qrValidateSchema.parse(body);

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("validate_qr_token", {
      p_qr_token: qr_token,
    });

    if (error) throw error;
    const result = data as QRValidationResult;

    if (!result?.valid) {
      return apiError("INVALID_QR", result?.reason ?? "Invalid or expired QR code", 400);
    }

    return apiSuccess(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
