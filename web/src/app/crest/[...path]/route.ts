import { storageGet } from "@/lib/server/feed";

/** Team crests and league emblems from the private bucket (deployments have no web/public/logos). */
const TYPES: Record<string, string> = { png: "image/png", svg: "image/svg+xml" };

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const parts = (await ctx.params).path;
  const ext = parts.at(-1)?.split(".").pop()?.toLowerCase() ?? "";
  if (!TYPES[ext] || parts.length > 3 || parts.some((p) => !/^[A-Za-z0-9_.-]+$/.test(p) || p.startsWith("."))) {
    return new Response("Not found", { status: 404 });
  }
  const r = await storageGet(`web/public/logos/${parts.join("/")}`);
  if (!r) return new Response("Not found", { status: 404 });
  return new Response(await r.arrayBuffer(), {
    headers: {
      "Content-Type": TYPES[ext],
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      // SVGs come from outside sources: never let one run script if opened directly.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
