import { getDatabase } from "@netlify/database";
import { answer, normaliseRequest, sqlStore } from "./lib/scholar-papers.mjs";

// Public, read-only Scholar papers and journal lookups, served from the scholar_cache store.
// GET /api/scholar-papers?kind=key|new&q=<topic>   → { list, source, fetchedAt, stale }
// GET /api/scholar-papers?kind=sources&q=<OpenAlex /sources query string> → { meta, results, ... }
export const config = { path: "/api/scholar-papers" };

export default async function scholarPapers(request) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Cache-Control": "public, max-age=600",
    "Netlify-CDN-Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
  };
  const noStore = { ...headers, "Cache-Control": "no-store", "Netlify-CDN-Cache-Control": "no-store" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") return Response.json({ error: "Method not allowed." }, { status: 405, headers: noStore });
  const url = new URL(request.url);
  const req = normaliseRequest(url.searchParams.get("kind"), url.searchParams.get("q"));
  if (!req) return Response.json({ error: "Unknown request." }, { status: 400, headers: noStore });
  try {
    const { sql } = getDatabase();
    const row = await answer(sqlStore(sql), req);
    const body = req.kind === "sources"
      ? { ...row.payload, source: row.source, fetchedAt: row.fetchedAt, stale: row.stale }
      : { list: row.payload, source: row.source, fetchedAt: row.fetchedAt, stale: row.stale };
    return Response.json(body, { headers: row.stale ? { ...headers, "Netlify-CDN-Cache-Control": "public, s-maxage=600" } : headers });
  } catch (error) {
    console.error("scholar papers failed", req.key, error?.message);
    return Response.json({ error: "The paper index is unavailable right now.", limit: Boolean(error?.limit) }, { status: 503, headers: noStore });
  }
}
