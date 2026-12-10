import { getDatabase } from "@netlify/database";
import { archivePublic } from "./lib/scholar-archive.mjs";

// Public, read-only Scholar Publish: the list (?q, ?field, ?kind, ?course), one work (?id=2612.0417)
// with its versions and comments, or its PDF (?pdf=2612.0417&v=2). Writes go through /api/schedule?archive.
export const config = { path: "/api/papers" };

export default async function papers(request) {
  const base = {
    "Access-Control-Allow-Origin": "*",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "X-Content-Type-Options": "nosniff",
  };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...base, "Access-Control-Allow-Methods": "GET, HEAD" } });
  if (request.method !== "GET" && request.method !== "HEAD") return Response.json({ error: "Method not allowed." }, { status: 405, headers: base });
  const params = new URL(request.url).searchParams;
  try {
    const result = await archivePublic(getDatabase().sql, params);
    if (!result) return Response.json({ error: "Not found." }, { status: 404, headers: { ...base, "Cache-Control": "public, max-age=60" } });
    if (result.file) {
      const bytes = Buffer.from(result.file.content, "base64");
      // A given version never changes, so it can be cached for good; "latest" is cached briefly.
      const pinned = Boolean(params.get("v"));
      return new Response(request.method === "HEAD" ? null : bytes, {
        headers: {
          ...base,
          "Content-Type": "application/pdf",
          "Content-Length": String(bytes.length),
          "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(result.file.name)}`,
          "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          "Cache-Control": pinned ? "public, max-age=31536000, immutable" : "public, max-age=60",
        },
      });
    }
    return Response.json(result, { headers: { ...base, "Cache-Control": "public, max-age=30" } });
  } catch (error) {
    console.error("papers failed", error?.message || "unknown");
    return Response.json({ error: "The archive is unavailable right now." }, { status: 503, headers: { ...base, "Cache-Control": "no-store" } });
  }
}
