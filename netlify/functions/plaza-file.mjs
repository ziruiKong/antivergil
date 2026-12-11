import { getDatabase } from "@netlify/database";
import { readPlazaFile } from "./lib/plaza-files.mjs";

// Public, read-only: images and PDFs attached to Plaza posts. Ids are random UUIDs and a file
// never changes, so responses are cached for a year. Files are served sandboxed and never sniffed.
export const config = { path: "/api/plaza-file/:id" };

export default async function plazaFile(request, context) {
  const base = {
    "Access-Control-Allow-Origin": "*",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "X-Content-Type-Options": "nosniff",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed.", { status: 405, headers: base });
  }
  const id = context?.params?.id || new URL(request.url).pathname.split("/").pop();
  try {
    const file = await readPlazaFile(getDatabase().sql, id);
    if (!file) return new Response("Not found.", { status: 404, headers: { ...base, "Cache-Control": "public, max-age=300" } });
    const bytes = Buffer.from(file.content, "base64");
    return new Response(request.method === "HEAD" ? null : bytes, {
      headers: {
        ...base,
        "Content-Type": file.mimeType,
        "Content-Length": String(bytes.length),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("plaza file failed", error?.message || "unknown");
    return new Response("File unavailable.", { status: 503, headers: { ...base, "Cache-Control": "no-store" } });
  }
}
