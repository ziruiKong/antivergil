import { getDatabase } from "@netlify/database";
import { claimStaleRefresh, newsPayload, readNewsStore, refreshNewsStore } from "./lib/plaza-news.mjs";

// Public, read-only Plaza news. The hourly news-refresh function keeps the store fresh; if it
// is ever more than 30 minutes old, a request starts a refresh in the background.
export const config = { path: "/api/news" };

const STALE_MINUTES = 30;

export default async function news(request, context) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Cache-Control": "public, max-age=120",
    "Netlify-CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
  };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") return Response.json({ error: "Method not allowed." }, { status: 405, headers });
  try {
    const { sql } = getDatabase();
    let store = await readNewsStore(sql);
    if (!store.items.length) {
      if (await claimStaleRefresh(sql, 1)) await refreshNewsStore(sql);
      store = await readNewsStore(sql);
    } else if (await claimStaleRefresh(sql, STALE_MINUTES)) {
      const refresh = refreshNewsStore(sql).catch((error) => console.error("news refresh failed", error));
      if (context?.waitUntil) context.waitUntil(refresh);
      else await refresh;
    }
    return Response.json(newsPayload(store), { headers });
  } catch (error) {
    console.error("news failed", error);
    return Response.json({ error: "News is unavailable right now." },
      { status: 503, headers: { ...headers, "Cache-Control": "no-store", "Netlify-CDN-Cache-Control": "no-store" } });
  }
}
