function normalizeSupabaseOrigin(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return trimmed;
  }
}

export function isSupabaseConfigured(): boolean {
  const url = normalizeSupabaseOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  return Boolean(
    url &&
      key &&
      url.startsWith("https://") &&
      !url.includes("your-project-id") &&
      !key.includes("your-supabase-anon-key")
  );
}

export function isServiceRoleConfigured(): boolean {
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  return Boolean(key && !key.includes("your-supabase-service-role-key"));
}

export function getSupabasePublicEnv() {
  const url = normalizeSupabaseOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  return { url, anonKey };
}

export function getAppUrl(requestOrigin?: string): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim().replace(/\/$/, "");
  if (configured && !(process.env.NODE_ENV === "production" && configured.includes("localhost"))) {
    return configured;
  }
  if (requestOrigin && !(process.env.NODE_ENV === "production" && requestOrigin.includes("localhost"))) {
    return requestOrigin.replace(/\/$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  if (typeof window !== "undefined") {
    return window.location.origin;
  }
  return configured || "http://localhost:3000";
}

export function getAllowedEmailDomains(): string[] {
  const raw = process.env.NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS ?? "";
  return raw
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}
