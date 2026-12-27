import { createHash } from "node:crypto";
import { readFile, readdir, rm } from "node:fs/promises";
import { beginOutput, copyOne, copyTree, finishOutput, mkdir, writeFile } from "./build-output.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadTeaserData, writeCoursePages } from "./build-course-pages.mjs";
import { buildInstructorDirectory, writeInstructorPages } from "./build-instructor-pages.mjs";
import { buildSimilarity, loadColumbiaCourses } from "./course-corpus.mjs";
import { recentCourseCodes, similarCoursesPayload } from "./build-similar-courses.mjs";
import { writeCourseEmbeddings } from "./build-course-embeddings.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "_site");
const cacheDir = path.join(root, ".build-cache");
const started = Date.now();
let lapAt = started;
const lap = (label) => {
  const now = Date.now();
  console.log(`  [${((now - started) / 1000).toFixed(1)}s] ${label} (${((now - lapAt) / 1000).toFixed(1)}s)`);
  lapAt = now;
};

const runtimeFiles = [
  "CNAME",
  "index.html",
  "theme.js",
  "command-palette.js",
  "ai-entry.js",
  "home.html",
  "about.html",
  "about.css",
  "about.js",
  "careers.html",
  "careers.css",
  "careers.js",
  "api-docs.html",
  "academic.html",
  "academic.css",
  "academic.js",
  "reports.html",
  "reports.css",
  "reports.js",
  "guidelines.html",
  "contact.html",
  "features.html",
  "guide.html",
  "guide.css",
  "guide.js",
  "guide-data.js",
  "handbook.html",
  "handbook.css",
  "handbook.js",
  "handbook-paper.js",
  "skills.html",
  "skills.css",
  "skills.js",
  "posts.html",
  "posts.css",
  "posts.js",
  "login.html",
  "membership.html",
  "membership.css",
  "membership.js",
  "membership-card.js",
  "membership-promo.css",
  "membership-promo.js",
  "styles.css",
  "recharge-atm.css",
  "member-card.css",
  "app.js",
  "lab.js",
  "home-motion.css",
  "home-motion.js",
  "about-sphere.css",
  "about-sphere.js",
  "about-consent.css",
  "login.css",
  "login.js",
  "login-typewriter.js",
  "verification-input.js",
  "profile-store.js",
  "schedule-cloud.js",
  "plaza.js",
  "privacy.js",
  "profile.css",
  "profile.js",
  "campus-model.js",
  "campus-map.js",
  "plan-board.js",
  "plan-board.css",
  "campus-social.js",
  "ai-shell.css",
  "inbox-chat.css",
  "ai-shell.js",
  "browse-intro.css",
  "browse-intro.js",
  "course-intro.js",
  "atm-intro.js",
  "academy.css",
  "academy.js",
  "scholar.css",
  "scholar.js",
  "syllabi.css",
  "syllabi.js",
  "publish.css",
  "publish.js",
  "scholar-stacks.js",
  "extension-link.js",
  "desktop-only.js",
  "course-page.css",
  "degree-audit.js",
  "transcript-import.js",
  "transcript-import.css",
  "alerts-sw.js",
  "semantic-search.mjs",
  "semantic-glossary.mjs",
  "local-ai.mjs",
  "registration-day.js",
  "planner-tools.css",
  "plaza-more.css",
  "plan-share.js",
  "plan-insights.js",
  "seat-push.js",
  "today.html",
  "today.css",
  "today.js",
  "manifest.webmanifest",
];

const appRoutes = [
  "board",
  "browse",
  "rankings",
  "enrollment",
  "lab",
  "lab/fill-speed",
  "lab/heatmap",
  "lab/time-slots",
  "lab/drop-off",
  "lab/instructors",
  "lab/trends",
  "lab/distributions",
  "lab/bottlenecks",
  "lab/campus",
  "planner",
  "calendar",
  "scholar",
  "scholar/stacks",
  "scholar/resources",
  "scholar/library",
  "scholar/journals",
  "scholar/archive",
  "scholar/archive/new",
  "syllabi",
  "plan",
  "map",
  "history",
  "account",
  "profile",
  "points",
  "points/add",
  "community",
  "plaza",
  "plaza/tag",
  "search",
  "instructor",
  "department",
];

function withRootBase(html) {
  if (/<base\s+href=["']\/["']/i.test(html)) return html;
  return html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}\n  <base href="/" />`);
}

async function writeRoute(route, sourceName) {
  const source = path.join(root, sourceName);
  const html = withRootBase(await readFile(source, "utf8"));
  const targetDir = path.join(output, route);
  await mkdir(targetDir, { recursive: true });
  await writeFile(path.join(targetDir, "index.html"), html);
}

// Incremental by default: unchanged files are neither copied nor rewritten (build-output.mjs).
const { incremental } = await beginOutput(output, { clean: process.argv.includes("--clean") });
console.log(incremental ? "Incremental build (pass --clean for a full one)" : "Clean build");

await Promise.all([
  copyTree(path.join(root, "assets"), path.join(output, "assets")),
  copyTree(path.join(root, "data"), path.join(output, "data")),
  ...runtimeFiles.map((name) => copyOne(path.join(root, name), path.join(output, name))),
]);
lap("copied assets, data and runtime files");

await writeFile(
  path.join(output, "index.html"),
  withRootBase(await readFile(path.join(root, "index.html"), "utf8")),
);
await writeFile(
  path.join(output, "404.html"),
  withRootBase(await readFile(path.join(root, "index.html"), "utf8")),
);
await writeRoute("home", "home.html");
await writeRoute("devlog", "devlog.html");
await writeRoute("about", "about.html");
await writeRoute("about/careers", "careers.html");
await writeRoute("careers", "careers.html");
await writeRoute("lobby", "home.html");
await writeRoute("login", "login.html");
await writeRoute("membership", "membership.html");
await writeRoute("onboarding", "profile.html");
await writeRoute("api-docs", "api-docs.html");
await writeRoute("academic", "academic.html");
await writeRoute("reports", "reports.html");
await writeRoute("guidelines", "guidelines.html");
await writeRoute("contact", "contact.html");
await writeRoute("features", "features.html");
await writeRoute("guide", "guide.html");
await writeRoute("privacy", "privacy-policy.html");
await writeRoute("skills", "skills.html");
await writeRoute("posts", "posts.html");
await writeRoute("today", "today.html");
await writeRoute("extension-link", "extension-link.html");
await writeRoute("extension", "extension.html");
await Promise.all(appRoutes.map((route) => writeRoute(route, "index.html")));
lap("routes");
// Columbia courses: real, crawlable pages built from the catalog (see build-course-pages.mjs).
const { courses: columbiaCourses, terms: columbiaTerms } = await loadColumbiaCourses(path.join(root, "data"));
lap("loaded the Columbia catalog");
const recentCodes = recentCourseCodes(columbiaCourses, columbiaTerms);
// Similarity and embeddings depend only on the term catalogs and their builders' code: computed
// once per change and cached in .build-cache/ (keyed by a fingerprint of those inputs).
// The key covers what those computations read (codes, titles, descriptions, departments, terms
// offered, section types), not seat counts, so the hourly seat sync does not invalidate it.
const derivedKey = await (async () => {
  const hash = createHash("sha1");
  for (const file of ["course-corpus.mjs", "build-similar-courses.mjs", "build-course-embeddings.mjs", "semantic-search.mjs"]) {
    hash.update(await readFile(path.join(root, file)));
  }
  for (const course of [...columbiaCourses.values()].sort((a, b) => (a.code < b.code ? -1 : 1))) {
    hash.update(JSON.stringify([course.code, course.title, course.desc, course.dept, course.latestTerm, [...course.terms].sort(), [...course.types].sort()]));
  }
  hash.update(JSON.stringify([...recentCodes].sort()));
  return hash.digest("hex").slice(0, 20);
})();
// Keep only the current cache entry.
for (const entry of await readdir(cacheDir).catch(() => [])) {
  if (entry !== derivedKey) await rm(path.join(cacheDir, entry), { recursive: true, force: true });
}
const cached = async (file, kind) => {
  try {
    const bytes = await readFile(path.join(cacheDir, derivedKey, file));
    return kind === "json" ? JSON.parse(bytes.toString("utf8")) : bytes;
  } catch { return null; }
};
let similarCourses = null;
const similarEntries = await cached("similar.json", "json");
if (similarEntries) similarCourses = new Map(similarEntries);
else {
  similarCourses = buildSimilarity(columbiaCourses, { candidates: recentCodes });
  await mkdir(path.join(cacheDir, derivedKey), { recursive: true });
  await writeFile(path.join(cacheDir, derivedKey, "similar.json"), JSON.stringify([...similarCourses]));
}
await writeFile(
  path.join(output, "data", "similar-courses.json"),
  JSON.stringify(similarCoursesPayload(columbiaCourses, similarCourses, recentCodes)),
);
lap(similarEntries ? "similar courses (cached)" : "similar courses");
// Semantic search index (LSA course embeddings), next to the similar-courses file.
const embeddingMeta = await cached("course-embeddings.json", "json");
const embeddingBin = embeddingMeta ? await cached("course-embeddings.bin", "bin") : null;
if (embeddingMeta && embeddingBin) {
  await writeFile(path.join(output, "data", "course-embeddings.json"), JSON.stringify(embeddingMeta));
  await writeFile(path.join(output, "data", "course-embeddings.bin"), embeddingBin);
  lap(`course embeddings (cached): ${embeddingMeta.stats.courses} courses`);
} else {
  const embeddingStats = await writeCourseEmbeddings(path.join(cacheDir, derivedKey), { courses: columbiaCourses, terms: columbiaTerms });
  await writeFile(path.join(output, "data", "course-embeddings.json"), await readFile(path.join(cacheDir, derivedKey, "course-embeddings.json")));
  await writeFile(path.join(output, "data", "course-embeddings.bin"), await readFile(path.join(cacheDir, derivedKey, "course-embeddings.bin")));
  lap(`course embeddings: ${embeddingStats.courses} courses, ${embeddingStats.vocab} terms`);
}
// Instructors first, so course pages can link to them and the sitemap can list them.
const instructorDirectory = await buildInstructorDirectory({ dataDir: path.join(root, "data"), courses: columbiaCourses });
const instructorStats = await writeInstructorPages({ output, dataDir: path.join(root, "data"), directory: instructorDirectory, courses: columbiaCourses });
lap("instructor pages");
const courseStats = await writeCoursePages({
  output,
  courses: columbiaCourses,
  similar: similarCourses,
  instructorLink: instructorDirectory.linkFor,
  extraUrls: instructorStats.urls,
  teaserData: await loadTeaserData(path.join(root, "data")),
  staticRoutes: ["", "lobby", "about", "browse", "rankings", "enrollment", "lab", "plan", "map", "plaza", "guide", "features", "extension", "contact", "privacy"],
});

lap("course and department pages");
// Miami (Oxford) courses keep the light hand-off page into the app.
const oxfordPages = new Map();
const columbiaSlugs = new Set([...columbiaCourses.values()].map((course) => course.slug));
const seasonRank = { Spring: 4, Summer: 3, Winter: 2, Fall: 1 };
const termOrder = (file) => {
  const match = file.match(/^courses-(\d{4})-(Spring|Summer|Fall|Winter)\.js$/);
  return match ? `${match[1]}-${seasonRank[match[2]]}` : file;
};
const oxfordDir = path.join(root, "data", "oxford");
const oxfordCatalogFiles = (await readdir(oxfordDir))
  .filter((file) => /^courses-\d{4}-(Spring|Summer|Fall|Winter)\.js$/.test(file))
  .sort((a, b) => termOrder(b).localeCompare(termOrder(a)));
for (const file of oxfordCatalogFiles) {
  const data = await readFile(path.join(oxfordDir, file), "utf8");
  const term = file.slice(8, -3);
  const rows = JSON.parse(data.slice(data.indexOf("=") + 1).trim().replace(/;$/, ""));
  for (const { code } of rows) {
    const slug = code.trim().toLowerCase().replace(/\s+/g, "-");
    if (/^[a-z0-9-]+$/.test(slug) && !oxfordPages.has(slug) && !columbiaSlugs.has(slug)) oxfordPages.set(slug, { code, term });
  }
}
for (const [slug, { code, term }] of oxfordPages) {
  const folder = path.join(output, "course", slug);
  const params = new URLSearchParams({ course: code, term, coursePath: slug, school: "oxford" });
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>${code} · Antivergil</title><script>const params=new URLSearchParams(${JSON.stringify(String(params))});const incoming=new URLSearchParams(location.search);for(const key of ["term","section","school"]){if(incoming.has(key))params.set(key,incoming.get(key));}location.replace("/board/?"+params);</script><a href="/board/?${String(params).replaceAll("&", "&amp;")}">Open course</a></html>\n`);
}
console.log(`Course pages: ${courseStats.courses} Columbia, ${oxfordPages.size} Miami; ${courseStats.departments} departments; sitemap ${courseStats.urls} URLs`);
console.log(`Instructor pages: ${instructorStats.pages} (${instructorStats.withReviews} with CULPA reviews)`);
await writeFile(path.join(output, ".nojekyll"), "");
lap("Miami hand-off pages");
const outputStats = await finishOutput();
console.log(`Files: ${outputStats.written} written, ${outputStats.unchanged} unchanged, ${outputStats.copied} copied, ${outputStats.copySkipped} copies skipped, ${outputStats.removed} removed`);
console.log(`Built ${appRoutes.length + 10} routes in ${output} in ${((Date.now() - started) / 1000).toFixed(1)}s`);
