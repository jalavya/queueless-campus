import { randomBytes } from "crypto";
import QRCode from "qrcode";
import { z } from "zod";
import { apiSuccess, handleRouteError } from "@/lib/api-response";
import { requireApiAuth } from "@/lib/auth";
import { getAppUrl } from "@/lib/env";
import { qrCreateSchema } from "@/lib/validations";

const revokeSchema = z.object({
  id: z.string().uuid(),
});

export async function GET(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get("departmentId");

    let query = ctx.supabase
      .from("department_qr")
      .select("*, department:departments(id, code, name), service:services(id, code, name)")
      .order("created_at", { ascending: false });

    if (departmentId) {
      query = query.eq("department_id", departmentId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const requestOrigin = new URL(request.url).origin;
    const appUrl = getAppUrl(requestOrigin);
    const enriched = await Promise.all(
      (data ?? []).map(async (qr) => {
        const scanUrl = `${appUrl}/qr/${qr.qr_token}`;
        const qrDataUrl = await QRCode.toDataURL(scanUrl, {
          width: 280,
          margin: 2,
          color: { dark: "#0f172a", light: "#ffffff" },
        });
        return { ...qr, scan_url: scanUrl, qr_data_url: qrDataUrl };
      })
    );

    return apiSuccess({ qrCodes: enriched });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const parsed = qrCreateSchema.parse(body);

    const qrToken = randomBytes(24).toString("base64url");

    const { data, error } = await ctx.supabase
      .from("department_qr")
      .insert({
        department_id: parsed.department_id,
        service_id: parsed.service_id ?? null,
        label: parsed.label,
        qr_token: qrToken,
        expires_at: parsed.expires_at ?? null,
        created_by: ctx.userId,
        is_active: true,
      })
      .select("*, department:departments(id, code, name), service:services(id, code, name)")
      .single();

    if (error) throw error;

    const scanUrl = `${getAppUrl(new URL(request.url).origin)}/qr/${data.qr_token}`;
    const qrDataUrl = await QRCode.toDataURL(scanUrl, {
      width: 280,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    });

    return apiSuccess({ qrCode: { ...data, scan_url: scanUrl, qr_data_url: qrDataUrl } }, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireApiAuth(["admin"]);
    const body = await request.json();
    const { id } = revokeSchema.parse(body);

    const { data, error } = await ctx.supabase
      .from("department_qr")
      .update({
        is_active: false,
        revoked_at: new Date().toISOString(),
        revoked_by: ctx.userId,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;
    return apiSuccess({ qrCode: data });
  } catch (err) {
    return handleRouteError(err);
  }
}
