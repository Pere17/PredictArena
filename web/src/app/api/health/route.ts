import { env } from "@/lib/server/env";
import { BUCKET } from "@/lib/server/feed";

/** Deployment check: which settings are present and whether the private bucket answers.
 *  Reports only yes/no, a key's general shape and HTTP status codes, never a value. */
export async function GET() {
  const url = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_KEY"), anon = env("SUPABASE_ANON_KEY");
  const shape = (k: string) => !k ? "missing" : k.startsWith("eyJ") ? "jwt" : k.startsWith("sb_secret_") ? "sb_secret" : k.startsWith("sb_publishable_") ? "sb_publishable (wrong key type)" : "other";
  let storage: number | string = "not tried";
  if (url && key) {
    try {
      const r = await fetch(`${url.replace(/\/+$/, "")}/storage/v1/object/${BUCKET}/data/logos.json`, {
        method: "GET", headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(15_000),
      });
      storage = r.status;
    } catch (e) {
      storage = e instanceof Error ? e.name : "error";
    }
  }
  return Response.json({
    supabaseUrl: url ? (/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url) ? "ok" : "present, unusual format") : "missing",
    serviceKey: shape(key), sameAsAnonKey: !!key && key === anon,
    paystackKey: env("PAYSTACK_TEST_SECRET_KEY").startsWith("sk_test_") ? "ok" : env("PAYSTACK_TEST_SECRET_KEY") ? "not a test key" : "missing",
    sessionSecret: env("SESSION_SECRET") ? "set" : "missing (falls back to the service key)",
    webAppUrl: env("WEB_APP_URL") || "missing",
    bucketStatus: storage,
  }, { headers: { "Cache-Control": "no-store" } });
}
