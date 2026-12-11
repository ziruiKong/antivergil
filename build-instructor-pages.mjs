// Static, crawlable pages for Columbia instructors (/instructor/<slug>/) and an A–Z index
// (/instructors/). Called by build-site.mjs before the course pages, so course pages can link here.
// Pages carry public catalog facts only (courses and terms taught) plus, when the CULPA cache has
// reviews, the count and average rating with a link to CULPA. No review text is quoted: a public,
// indexed page about a named person should not lead with one student's words. Enrollment and drop
// history stay in the app.
import { readFile } from "node:fs/promises";
import { mkdir, writeFile } from "./build-output.mjs"; // incremental: unchanged pages are not rewritten
import path from "node:path";
import { displayTitle, termKey } from "./course-corpus.mjs";
import { SITE, appHandoff, deptSlug, esc, shell, termLabel } from "./build-course-pages.mjs";

const RECENT_YEARS = 3;
const PLACEHOLDER = /^(staff|faculty|tba|tbd|to be announced|instructor|instructors|various|none)$/i;
const SUFFIX = /^(jr|sr|ii|iii|iv)$/i;

// Same key build-instructor-index.mjs uses for data/instructors.json.
function normalizeName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function nameSlug(value) {
  return String(value || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// Name without middle initials ("David D Yao" → "david yao"); null when too little is left to trust.
function coreName(value) {
  const tokens = normalizeName(value).split(" ").filter((token) => token.length > 1);
  return tokens.length >= 2 ? tokens.join(" ") : null;
}

function initials(value) {
  return normalizeName(value).split(" ").filter((token) => token.length === 1).join(" ");
}

function lastName(value) {
  const tokens = String(value).trim().split(/\s+/);
  while (tokens.length > 1 && SUFFIX.test(tokens.at(-1).replace(/\W/g, ""))) tokens.pop();
  return tokens.at(-1) || value;
}

function splitNames(value) {
  return String(value || "").split(/\s*[;&]\s*|\s+and\s+/i).map((name) => name.trim().replace(/\s+/g, " ")).filter((name) => name && !PLACEHOLDER.test(name) && !/\btba\b/i.test(name));
}

const subject = (code) => String(code).split(" ")[0];
// Catch-all listings (theses, independent study…) say little about what someone teaches.
const GENERIC = /\b(thesis|dissertation|independent|individual|directed|supervised|tutorial|research|readings? in|fieldwork|internship|practicum|colloquium|reading course|special topics|capstone)\b/i;

// Courses that best describe someone: specific titles first, most often taught first.
function signatureCourses(person) {
  const specific = person.taught.filter((item) => !GENERIC.test(item.title));
  return (specific.length ? specific : person.taught).slice().sort((a, b) => b.terms.length - a.terms.length || b.latestKey - a.latestKey);
}

// Builds one record per person from data/instructors.json (the app's instructor index): splits
// co-taught entries ("A and B"), merges spelling variants, keeps people who taught recently.
export async function buildInstructorDirectory({ dataDir, courses }) {
  const index = JSON.parse(await readFile(path.join(dataDir, "instructors.json"), "utf8"));
  const latestYear = Math.max(...index.terms.map((term) => Number(term.slice(0, 4))));
  const cutoff = termKey(`${latestYear - RECENT_YEARS}-Spring`);

  // 1. One bucket per normalized individual name.
  const people = new Map();
  for (const [key, profile] of Object.entries(index.instructors || {})) {
    const names = splitNames(key);
    for (const name of names) {
      const norm = normalizeName(name);
      if (!norm) continue;
      if (!people.has(norm)) people.set(norm, { names: new Map(), appKey: null, offerings: [], solo: 0 });
      const person = people.get(norm);
      person.names.set(name, (person.names.get(name) || 0) + profile.o.length);
      if (names.length === 1) { person.appKey ??= key; person.solo += profile.o.length; }
      for (const row of profile.o) person.offerings.push({ term: row[0], code: row[1], title: row[2], sections: row[7] || 1 });
    }
  }

  // 2. Merge "First Last" into "First X Last" when only one initial variant exists and they share a subject.
  const byCore = new Map();
  for (const [norm, person] of people) {
    const core = coreName(norm);
    if (!core) continue;
    if (!byCore.has(core)) byCore.set(core, []);
    byCore.get(core).push(norm);
  }
  const merged = [];
  for (const norms of byCore.values()) {
    if (norms.length < 2) continue;
    const withInitials = norms.filter((norm) => initials(norm));
    const bare = norms.filter((norm) => !initials(norm));
    if (bare.length !== 1 || withInitials.length !== 1) continue; // conflicting initials: likely different people
    const [a, b] = [people.get(bare[0]), people.get(withInitials[0])];
    const subjectsA = new Set(a.offerings.map((row) => subject(row.code)));
    if (!b.offerings.some((row) => subjectsA.has(subject(row.code)))) continue;
    const [keep, drop, dropNorm] = b.offerings.length >= a.offerings.length ? [b, a, bare[0]] : [a, b, withInitials[0]];
    for (const [name, count] of drop.names) keep.names.set(name, (keep.names.get(name) || 0) + count);
    keep.offerings.push(...drop.offerings);
    keep.aliases = [...(keep.aliases || []), dropNorm, ...(drop.aliases || [])];
    if (!keep.appKey || drop.solo > keep.solo) { keep.appKey = drop.appKey || keep.appKey; }
    keep.solo = Math.max(keep.solo, drop.solo);
    people.delete(dropNorm);
    merged.push([...keep.names.keys()]);
  }

  // 3. Keep people with a section in the last few years; group their offerings by course.
  const excluded = { notRecent: 0 };
  const list = [];
  for (const [norm, person] of people) {
    const seen = new Set();
    const offerings = person.offerings.filter((row) => {
      const id = `${row.term}|${row.code}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    if (!offerings.some((row) => termKey(row.term) >= cutoff)) { excluded.notRecent += 1; continue; }
    const name = [...person.names].sort((x, y) => y[1] - x[1] || y[0].length - x[0].length)[0][0];
    const byCode = new Map();
    for (const row of offerings) {
      if (!byCode.has(row.code)) byCode.set(row.code, { code: row.code, title: row.title, terms: [] });
      byCode.get(row.code).terms.push(row.term);
    }
    const taught = [...byCode.values()].map((item) => {
      const course = courses.get(item.code);
      item.terms.sort((x, y) => termKey(y) - termKey(x));
      return {
        ...item,
        title: displayTitle(course?.title || item.title) || item.code,
        slug: course && course.latestTerm && /^[a-z0-9-]+$/.test(course.slug) ? course.slug : null,
        deptCode: course?.deptCode || subject(item.code),
        dept: String(course?.dept || "").replace(/\s*\([A-Z]+\)\s*$/, ""),
        latestKey: termKey(item.terms[0]),
      };
    }).sort((x, y) => y.latestKey - x.latestKey || y.terms.length - x.terms.length || x.code.localeCompare(y.code));
    const terms = [...new Set(offerings.map((row) => row.term))].sort((x, y) => termKey(y) - termKey(x));
    list.push({ name, norm, aliases: [norm, ...(person.aliases || [])], appKey: person.appKey, taught, terms, offerings: offerings.length });
  }

  // 4. Collision-safe slugs: the person with the longest record keeps the bare slug.
  list.sort((x, y) => y.offerings - x.offerings || x.name.localeCompare(y.name));
  const used = new Set();
  for (const person of list) {
    const base = nameSlug(person.name) || "instructor";
    let slug = base;
    for (let n = 2; used.has(slug); n += 1) slug = `${base}-${n}`;
    used.add(slug);
    person.slug = slug;
  }

  const lookup = new Map();
  for (const person of list) for (const alias of person.aliases) if (!lookup.has(alias)) lookup.set(alias, person.slug);
  return {
    instructors: list,
    linkFor: (name) => lookup.get(normalizeName(name)) || null,
    stats: { sourceKeys: Object.keys(index.instructors || {}).length, individuals: people.size + merged.length, merged, excluded, cutoff: `${latestYear - RECENT_YEARS}-Spring` },
  };
}

// CULPA cache → reviews per instructor, matched by name (or name without initials) on a course they taught.
function culpaReviews(cache, people) {
  const byName = new Map();
  for (const person of people) {
    const codes = new Set(person.taught.map((item) => item.code));
    const keys = new Set([...person.aliases, ...person.aliases.map(coreName).filter(Boolean)]);
    for (const key of keys) {
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push({ person, codes });
    }
  }
  const found = new Map();
  for (const course of Object.values(cache?.courses || {})) {
    for (const review of course.reviews || []) {
      const norm = normalizeName(review.professor);
      const candidates = byName.get(norm) || byName.get(coreName(norm)) || [];
      const match = candidates.find(({ codes }) => codes.has(course.code));
      if (!match) continue;
      if (!found.has(match.person.slug)) found.set(match.person.slug, []);
      found.get(match.person.slug).push({ ...review, code: course.code, courseId: course.courseId });
    }
  }
  return found;
}

function reviewSummary(reviews) {
  const rated = reviews.map((review) => Number(review.rating)).filter((rating) => Number.isFinite(rating) && rating > 0);
  const average = rated.length ? Math.round((rated.reduce((sum, rating) => sum + rating, 0) / rated.length) * 10) / 10 : null;
  const courseIds = [...new Set(reviews.map((review) => review.courseId).filter((id) => /^\d+$/.test(String(id))))];
  return { count: reviews.length, average, url: courseIds.length === 1 ? `https://culpa.info/course/${courseIds[0]}` : "https://culpa.info/" };
}

function appUrl(person) {
  // The app's instructor view looks names up in data/instructors.json; people who only co-taught have
  // no profile of their own there, so they go to course search filtered by instructor instead.
  return person.appKey
    ? `/instructor/?${new URLSearchParams({ name: person.appKey })}`
    : `/search/?${new URLSearchParams({ instructor: person.name })}`;
}

function listTerms(terms, max = 4) {
  const shown = terms.slice(0, max).map(termLabel).join(", ");
  return terms.length > max ? `${shown} +${terms.length - max} earlier` : shown;
}

function departmentsOf(person) {
  const counts = new Map();
  for (const item of person.taught) {
    const key = item.deptCode;
    if (!counts.has(key)) counts.set(key, { code: key, name: item.dept || key, count: 0, items: [], latestKey: 0 });
    const dept = counts.get(key);
    dept.count += item.terms.length;
    dept.latestKey = Math.max(dept.latestKey, item.latestKey);
    dept.items.push(item);
    if (!dept.name || dept.name === key) dept.name = item.dept || key;
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || b.latestKey - a.latestKey);
}

// Approximate first day of classes; only used to choose past or future tense.
function termStarted(term, now = Date.now()) {
  const [year, season] = String(term).split("-");
  const start = { Spring: "01-15", Summer: "05-20", Fall: "09-01" }[season] || "01-01";
  return Date.parse(`${year}-${start}T00:00:00Z`) <= now;
}

function instructorPage(person, reviews, deptPages) {
  const canonical = `${SITE}/instructor/${person.slug}/`;
  const departments = departmentsOf(person);
  const deptNames = departments.map((dept) => dept.name);
  // Departments that make up a real share of their teaching, for the one-line summary.
  const mainDepts = departments.filter((dept, index) => index === 0 || dept.count >= Math.max(2, departments[0].count * 0.25)).slice(0, 2).map((dept) => dept.name);
  const signature = signatureCourses(person);
  const first = person.terms.at(-1);
  const latest = person.terms[0];
  const topCourses = signature.slice(0, 2).map((item) => `${item.code} ${item.title}`);
  const courses = `${person.taught.length} Columbia course${person.taught.length === 1 ? "" : "s"}${mainDepts.length ? ` in ${mainDepts.join(" and ")}` : ""}`;
  const including = topCourses.length ? `, including ${topCourses.join(" and ")}` : "";
  // Wording by when their first term starts: "since" for a past term, "is teaching" for one that has
  // not started yet, "taught … in" for a single past term.
  const description = termStarted(first)
    ? person.terms.length === 1
      ? `${person.name} taught ${courses} in ${termLabel(first)}${including}.`
      : `${person.name} has taught ${courses} since ${termLabel(first)}${including}.`
    : `${person.name} is teaching ${courses} in ${termLabel(first)}${including}.`;
  const metaDescription = description.length > 158 ? `${description.slice(0, 155).replace(/\s+\S*$/, "")}…` : description;
  const letter = (lastName(person.name)[0] || "#").toUpperCase();
  const review = reviews ? reviewSummary(reviews) : null;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Person",
      name: person.name,
      url: canonical,
      worksFor: { "@type": "CollegeOrUniversity", name: "Columbia University", sameAs: "https://www.columbia.edu/" },
      knowsAbout: [...new Set(signature.map((item) => item.title))].slice(0, 12),
      ...(deptNames.length ? { affiliation: deptNames.slice(0, 4).map((name) => ({ "@type": "Organization", name, parentOrganization: { "@type": "CollegeOrUniversity", name: "Columbia University" } })) } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Instructors", item: `${SITE}/instructors/` },
        { "@type": "ListItem", position: 2, name: person.name, item: canonical },
      ],
    },
  ];

  const groups = departments.map((dept) => {
    const heading = deptPages.has(dept.code)
      ? `<a href="/courses/${esc(deptSlug(dept.code))}/">${esc(dept.name)}</a>`
      : esc(dept.name);
    const rows = dept.items.map((item) => {
      const label = `<b>${esc(item.code)}</b> ${esc(item.title)}`;
      return `<li>${item.slug ? `<a href="/course/${esc(item.slug)}/">${label}</a>` : `<span>${label}</span>`}<small>${esc(listTerms(item.terms))}</small></li>`;
    }).join("");
    return `<h3 class="cp-group">${heading}</h3><ul class="cp-list">${rows}</ul>`;
  }).join("");

  const reviewBlock = review ? `<section class="cp-review"><h2>Student reviews</h2>
    <p>${review.count} recent review${review.count === 1 ? "" : "s"} on <a href="${esc(review.url)}" rel="nofollow noopener" target="_blank">CULPA</a>${review.average != null ? `, averaging <b>${review.average.toFixed(1)} / 5</b>` : ""}. Read them there in full.</p>
    <p class="cp-note">From the CULPA reviews Antivergil caches for current courses; not a complete record.</p></section>` : "";

  const body = `<nav class="cp-crumbs" aria-label="Breadcrumb"><a href="/instructors/">Instructors</a> › <a href="/instructors/#${esc(letter)}">${esc(letter)}</a></nav>
<article class="cp-course cp-person">
  <p class="cp-code">Columbia instructor</p>
  <h1>${esc(person.name)}</h1>
  <dl class="cp-facts">
    <div><dt>Department${deptNames.length === 1 ? "" : "s"}</dt><dd>${esc(deptNames.slice(0, 2).join(", ") || "—")}${deptNames.length > 2 ? ` <small>+${deptNames.length - 2}</small>` : ""}</dd></div>
    <div><dt>Courses taught</dt><dd>${person.taught.length}</dd></div>
    <div><dt>Terms taught</dt><dd>${person.terms.length}</dd></div>
    <div><dt>Latest term</dt><dd>${esc(termLabel(latest))}</dd></div>
  </dl>
  <p class="cp-desc cp-intro">${esc(description)}</p>
  <section class="cp-cta">${person.appKey
    ? `<p><b>See the full profile in Antivergil.</b> Enrollment and drop history for each course, the instructor score and student reviews are in the app (sign-in required).</p><a class="cp-button" href="${esc(appUrl(person))}">Open ${esc(person.name)} in Antivergil</a>`
    : `<p><b>Find their sections in Antivergil.</b> Search current courses by instructor, with enrollment trends and a schedule-conflict check (sign-in required).</p><a class="cp-button" href="${esc(appUrl(person))}">Search ${esc(person.name)} in Antivergil</a>`}</section>
  ${reviewBlock}
  <section><h2>Courses taught</h2>${groups}</section>
  <section><h2>Terms taught</h2><p class="cp-tags">${person.terms.map((term) => `<span>${esc(termLabel(term))}</span>`).join("")}</p></section>
</article>`;
  return shell({
    title: `${person.name} · Columbia instructor · Antivergil`,
    description: metaDescription,
    canonical,
    body,
    jsonLd,
    // Only signed-in visitors are handed to the app: its instructor view requires an account.
    redirect: appHandoff(appUrl(person), { signedInOnly: true }),
  });
}

function indexPage(people) {
  const canonical = `${SITE}/instructors/`;
  const byLetter = new Map();
  const sorted = [...people].sort((a, b) => lastName(a.name).localeCompare(lastName(b.name), "en", { sensitivity: "base" }) || a.name.localeCompare(b.name));
  for (const person of sorted) {
    const letter = /^[A-Z]$/i.test(lastName(person.name)[0] || "") ? lastName(person.name)[0].toUpperCase() : "#";
    if (!byLetter.has(letter)) byLetter.set(letter, []);
    byLetter.get(letter).push(person);
  }
  const letters = [...byLetter.keys()].sort((a, b) => (a === "#") - (b === "#") || a.localeCompare(b));
  const body = `<h1>Columbia instructors A–Z</h1>
<p class="cp-lede">${people.length.toLocaleString("en-US")} people who taught a Columbia course in the last few years, by last name, with the courses and terms they taught.</p>
<nav class="cp-az" aria-label="Jump to letter">${letters.map((letter) => `<a href="#${esc(letter)}">${esc(letter)}</a>`).join("")}</nav>
${letters.map((letter) => `<section class="cp-letter"><h2 id="${esc(letter)}">${esc(letter)}</h2><ul class="cp-people">${byLetter.get(letter).map((person) => `<li><a href="/instructor/${esc(person.slug)}/">${esc(person.name)}</a> <small>${esc([...new Set(person.taught.map((item) => subject(item.code)))].slice(0, 3).join(" · "))}</small></li>`).join("")}</ul></section>`).join("\n")}`;
  return shell({
    title: "Columbia instructors A–Z · Antivergil",
    description: `Browse ${people.length.toLocaleString("en-US")} Columbia instructors by last name: departments, courses taught and the terms they taught them.`,
    canonical,
    body,
    jsonLd: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Columbia instructors A–Z", url: canonical }],
  });
}

export async function writeInstructorPages({ output, dataDir, directory, courses }) {
  const people = directory.instructors;
  let cache = null;
  try { cache = JSON.parse(await readFile(path.join(dataDir, "culpa-reviews.json"), "utf8")); } catch { /* no CULPA cache: no review sections */ }
  const reviews = culpaReviews(cache, people);
  const deptPages = new Set([...courses.values()].filter((course) => course.latestTerm && /^[a-z0-9-]+$/.test(course.slug)).map((course) => course.deptCode || "OTHER"));
  for (let i = 0; i < people.length; i += 200) {
    await Promise.all(people.slice(i, i + 200).map(async (person) => {
      const folder = path.join(output, "instructor", person.slug);
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, "index.html"), instructorPage(person, reviews.get(person.slug), deptPages));
    }));
  }
  await mkdir(path.join(output, "instructors"), { recursive: true });
  await writeFile(path.join(output, "instructors", "index.html"), indexPage(people));
  const ordered = [...people].sort((a, b) => termKey(b.terms[0]) - termKey(a.terms[0]) || b.offerings - a.offerings);
  return {
    pages: people.length,
    withReviews: reviews.size,
    withoutAppProfile: people.filter((person) => !person.appKey).length,
    urls: [`${SITE}/instructors/`, ...ordered.map((person) => `${SITE}/instructor/${person.slug}/`)],
  };
}
