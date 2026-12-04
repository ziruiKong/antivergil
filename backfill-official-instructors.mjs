#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { backfillOfficialInstructors } from "./official-enrollment.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const term = process.env.DATA_SYNC_TERM || "2027-Spring";
const coursesPath = path.join(ROOT, "data", `courses-${term}.json`);
const result = await backfillOfficialInstructors({
  term,
  coursesPath,
  concurrency: 6,
});

console.log(JSON.stringify(result, null, 2));
