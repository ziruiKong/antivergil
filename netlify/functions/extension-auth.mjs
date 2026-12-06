import { getDatabase } from "@netlify/database";
import { handleExtensionAuth, sqlStore } from "./lib/extension-link.mjs";

// Vergil browser extension sign-in. Logic and contract: ./lib/extension-link.mjs.
export default async function extensionAuth(request) {
  try {
    const { sql } = getDatabase();
    return await handleExtensionAuth(request, { store: sqlStore(sql) });
  } catch (error) {
    console.error("Extension sign-in failed", error?.code || error?.name);
    return Response.json({ error: "Extension sign-in is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export const config = { path: "/api/extension-auth" };
