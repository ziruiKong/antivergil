import { getDatabase } from "@netlify/database";
import { refreshStale } from "./lib/scholar-papers.mjs";

// Scheduled: keep stored Scholar paper lists fresh for the topics people actually open.
export const config = { schedule: "17 6 * * *" };

export default async function scholarRefresh() {
  const { sql } = getDatabase();
  const report = await refreshStale(sql);
  console.log("scholar refresh", report);
  return new Response(null, { status: 204 });
}
