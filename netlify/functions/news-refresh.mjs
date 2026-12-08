import { getDatabase } from "@netlify/database";
import { refreshNewsStore } from "./lib/plaza-news.mjs";

// Scheduled: pull fresh headlines for every Plaza news channel and delete old ones.
export const config = { schedule: "@hourly" };

export default async function newsRefresh() {
  const { sql } = getDatabase();
  const result = await refreshNewsStore(sql);
  const failed = result.sources.filter((source) => !source.ok);
  console.log(`news refresh: ${result.count} items, ${failed.length} failed source(s), ${result.posts.created} Columbia post(s) added, ${result.posts.removed} removed`, failed);
  return new Response(null, { status: 204 });
}
