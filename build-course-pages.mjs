// Static, crawlable pages for every Columbia course (/course/<slug>/), department indexes
// (/courses/ and /courses/<dept>/), sitemap.xml and robots.txt. Called by build-site.mjs.
// Besides the catalog facts, each course page shows a short "at a glance" teaser built from data only
// Antivergil has: seats taken now and this week's change, how fast past sections filled
// (data/fill-model.json) and the CULPA rating (data/culpa-reviews.json). The full trend, forecast,
// seat alerts and student reviews stay in the app, which the teaser links to.
import { mkdir, writeFile } from "./build-output.mjs"; // incremental: unchanged pages are not rewritten
import { readFile } from "node:fs/promises";
import path from "node:path";
import { displayTitle, termKey } from "./course-corpus.mjs";

export const SITE = "https://antivergil.cc";
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
export const termLabel = (term) => { const [year, season] = String(term).split("-"); return `${season} ${year}`; };

function clock(minutes) {
  if (!Number.isFinite(minutes)) return "";
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const suffix = hour >= 12 ? "pm" : "am";
  return `${((hour + 11) % 12) + 1}:${String(minute).padStart(2, "0")}${suffix}`;
}

function meets(section) {
  if (section.start == null) return "TBA";
  const days = (section.days || []).map((day) => DAYS[day - 1]).filter(Boolean).join("/");
  return [days, `${clock(section.start)}–${clock(section.end)}`].filter(Boolean).join(" ");
}

function cleanLocation(location) {
  if (!location) return "";
  let text = String(location).trim().split(",")[0];
  text = text.replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b.*$/i, "").trim();
  text = text.replace(/\b\d{1,2}:\d{2}\s*(am|pm)?\b.*$/i, "").replace(/\bTime TBA\b.*$/i, "").trim();
  return text || String(location).split(",")[0].trim();
}

function sectionNumber(section) {
  return String(section.classId || "").split("-").pop() || "";
}

function vergilUrl(term, callNumber) {
  const [year, season] = term.split("-");
  const index = { Spring: 1, Summer: 2, Fall: 3 }[season];
  return index && /^\d{4,6}$/.test(String(callNumber || "")) ? `https://vergil.columbia.edu/vergil/class/${year}${index}/${callNumber}` : "https://vergil.columbia.edu/vergil/";
}

function summary(course, title) {
  const desc = course.desc.replace(/\s+/g, " ").trim();
  if (desc) return desc.length > 155 ? `${desc.slice(0, 152).replace(/\s+\S*$/, "")}…` : desc;
  return `${course.code} ${title} at Columbia: sections, meeting times, instructors and the terms it has been offered.`;
}

function appUrl(course) {
  const params = new URLSearchParams({ course: course.code, term: course.latestTerm, coursePath: course.slug });
  return `/board/?${params}`;
}

const SUPPORT_TYPE = /^(RECITATION|LABORATORY|DISCUSSION|LAB)$/i;
const plural = (n, word) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

/** Reads the data the teaser uses. Missing or broken files only drop that part of the teaser. */
export async function loadTeaserData(dataDir) {
  const readJson = async (file) => {
    try { return JSON.parse(await readFile(path.join(dataDir, file), "utf8")); } catch { return null; }
  };
  const [fillModel, culpa] = await Promise.all([readJson("fill-model.json"), readJson("culpa-reviews.json")]);
  return { fillModel, culpa };
}

/** Seats taken across the lecture sections of the latest term, and the change over the last 7 days. */
export function seatSnapshot(course) {
  const lectures = course.sections.filter((section) => !SUPPORT_TYPE.test(section.type || ""));
  const rows = (lectures.length ? lectures : course.sections)
    .filter((section) => Number.isFinite(Number(section.enrolled)) && Number(section.capacity) > 0);
  if (!rows.length) return null;
  let enrolled = 0, capacity = 0, full = 0, week = 0, weekKnown = false, asOf = "";
  for (const section of rows) {
    const taken = Number(section.enrolled), seats = Number(section.capacity);
    enrolled += taken;
    capacity += seats;
    if (taken >= seats) full += 1;
    const series = Array.isArray(section.enrollSeries) ? section.enrollSeries.filter((p) => Array.isArray(p) && Number.isFinite(Number(p[1]))) : [];
    if (series.length) {
      const [lastDate, lastValue] = series.at(-1);
      if (String(lastDate) > asOf) asOf = String(lastDate);
      const cutoff = new Date(Date.parse(`${lastDate}T00:00:00Z`) - 7 * 86400000).toISOString().slice(0, 10);
      const before = [...series].reverse().find(([date]) => String(date) <= cutoff);
      if (before) { week += Number(lastValue) - Number(before[1]); weekKnown = true; }
    }
  }
  return { enrolled, capacity, sections: rows.length, full, week: weekKnown ? week : null, asOf };
}

/** How fast this course's sections filled in past terms of the same season (fill-model.json). */
export function fillHistory(course, fillModel) {
  const season = String(course.latestTerm).split("-")[1];
  const row = fillModel?.seasons?.[season]?.courses?.[course.code];
  const grid = fillModel?.grid;
  if (!Array.isArray(row) || !Array.isArray(grid)) return null;
  const [seen, filled, medianDay, ...curve] = row.map(Number);
  if (!(seen >= 2)) return null;
  return { season, seen, filled, medianDay: filled ? medianDay : null, curve: curve.slice(0, grid.length), grid };
}

/** CULPA rating for the course: average of rated reviews, the count and one short excerpt. */
export function culpaSummary(course, culpa) {
  const entry = culpa?.courses?.[course.code];
  const reviews = (entry?.reviews || []).filter((review) => review && (review.content || review.rating));
  if (!reviews.length) return null;
  const rated = reviews.map((review) => Number(review.rating)).filter((rating) => rating > 0 && rating <= 5);
  const average = rated.length ? Math.round((rated.reduce((sum, r) => sum + r, 0) / rated.length) * 10) / 10 : null;
  const text = String(reviews.find((review) => String(review.content || "").trim().length > 60)?.content || "").replace(/\s+/g, " ").trim();
  const excerpt = text.length > 170 ? `${text.slice(0, 167).replace(/\s+\S*$/, "")}…` : text;
  const count = Math.max(Number(entry.reviewCount) || 0, reviews.length);
  const url = /^\d+$/.test(String(entry.courseId || "")) ? `https://culpa.info/course/${entry.courseId}` : "https://culpa.info/";
  return { average, count, excerpt, url };
}

function daysPhrase(day) {
  if (!Number.isFinite(day)) return "";
  if (day <= 1) return "within a day of registration opening";
  if (day < 14) return `about ${Math.round(day)} days after registration opened`;
  return `about ${Math.round(day / 7)} weeks after registration opened`;
}

/** One sentence for the meta description, so search results show the fill speed. */
export function fillSentence(fill) {
  if (!fill) return "";
  if (!fill.filled) return `None of ${plural(fill.seen, "past " + fill.season + " section")} filled up.`;
  const when = daysPhrase(fill.medianDay);
  return `${fill.filled} of ${plural(fill.seen, "past " + fill.season + " section")} filled${when ? `, typically ${when}` : ""}.`;
}

// Median fill (percent of seats) on each day of past registrations: a small inline chart.
function fillChart(fill) {
  const points = fill.curve.map((value, i) => [i, Math.max(0, Math.min(100, Number(value) || 0))]);
  if (points.length < 2 || !points.some(([, v]) => v > 0)) return "";
  const W = 260, H = 64, pad = 4;
  const x = (i) => pad + (i / (points.length - 1)) * (W - pad * 2);
  const y = (v) => H - pad - (v / 100) * (H - pad * 2);
  const line = points.map(([i, v]) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${x(0).toFixed(1)},${y(0)} ${line} ${x(points.length - 1).toFixed(1)},${y(0)}`;
  const lastDay = fill.grid[points.length - 1];
  return `<figure class="cp-spark">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Median share of seats taken over the first ${Math.round(lastDay / 7)} weeks of past ${esc(fill.season)} registrations">
        <line x1="${pad}" x2="${W - pad}" y1="${y(100)}" y2="${y(100)}" class="cp-spark-full"/>
        <polygon points="${area}" class="cp-spark-area"/>
        <polyline points="${line}" class="cp-spark-line"/>
      </svg>
      <figcaption><span>Registration opens</span><span>Week ${Math.round(lastDay / 7)}</span></figcaption>
    </figure>`;
}

/** The "at a glance" block: seats, fill speed, rating and the links into the app. */
export function teaserHtml(course, { seats, fill, culpa }, href) {
  const cards = [];
  if (seats) {
    const pct = Math.round((seats.enrolled / seats.capacity) * 100);
    const week = seats.week == null ? "" : seats.week === 0 ? "No change this week" : `${seats.week > 0 ? "+" : "−"}${Math.abs(seats.week).toLocaleString("en-US")} this week`;
    cards.push(`<div class="cp-glance-card">
      <p class="cp-glance-label">${seats.final ? `Final enrollment · ${esc(termLabel(course.latestTerm))}` : `${esc(termLabel(course.latestTerm))} seats`}</p>
      <p class="cp-glance-value">${pct >= 100 ? `Full${pct > 100 ? " <small>over capacity</small>" : ""}` : `${pct}% <small>taken</small>`}</p>
      <div class="cp-meter" aria-hidden="true"><span style="width:${Math.min(100, pct)}%"></span></div>
      <p class="cp-glance-note">${seats.enrolled.toLocaleString("en-US")} of ${seats.capacity.toLocaleString("en-US")} across ${plural(seats.sections, "section")}${seats.full ? ` · ${seats.full} full` : ""}${week ? ` · ${esc(week)}` : ""}${seats.asOf ? ` · as of ${esc(seats.asOf)}` : ""}</p>
    </div>`);
  }
  if (fill) {
    const value = fill.filled ? `${Math.round((fill.filled / fill.seen) * 100)}% <small>of sections filled</small>` : `Rarely <small>fills</small>`;
    cards.push(`<div class="cp-glance-card cp-glance-wide">
      <p class="cp-glance-label">How fast it fills · past ${esc(fill.season)} terms</p>
      <p class="cp-glance-value">${value}</p>
      <p class="cp-glance-note">${esc(fillSentence(fill))}</p>
      ${fillChart(fill)}
    </div>`);
  }
  if (culpa) {
    cards.push(`<div class="cp-glance-card">
      <p class="cp-glance-label">CULPA</p>
      <p class="cp-glance-value">${culpa.average != null ? `${culpa.average.toFixed(1)} <small>/ 5</small>` : `${culpa.count} <small>reviews</small>`}</p>
      <p class="cp-glance-note">${plural(culpa.count, "review")} · <a href="${esc(culpa.url)}" rel="nofollow noopener" target="_blank">culpa.info</a></p>
      ${culpa.excerpt ? `<blockquote class="cp-quote">“${esc(culpa.excerpt)}”</blockquote>` : ""}
    </div>`);
  }
  const lede = seats && seats.full && !seats.final
    ? `Some sections are full. Antivergil can tell you when a seat opens.`
    : !seats?.final && fill && fill.filled && fill.filled / fill.seen >= 0.5
      ? `This course usually fills. Get an alert before the seats are gone.`
      : `Follow the enrollment trend, the fill forecast and seat changes in Antivergil.`;
  return `<section class="cp-glance" aria-labelledby="cp-glance-h">
    <h2 id="cp-glance-h">At a glance</h2>
    ${cards.length ? `<div class="cp-glance-grid">${cards.join("")}</div>` : ""}
    <div class="cp-cta"><p><b>${esc(lede)}</b> The full enrollment curve, this term's forecast, open-seat alerts, student reviews and a schedule-conflict check are in the app.</p><a class="cp-button" href="${esc(href)}">${seats?.final ? `Open ${esc(course.code)} in Antivergil` : "Alert me about seats"}</a></div>
  </section>`;
}

export function deptSlug(deptCode) {
  return String(deptCode || "other").toLowerCase().replace(/[^a-z0-9]+/g, "-") || "other";
}

export function shell({ title, description, canonical, body, jsonLd, redirect = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Antivergil">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/assets/favicon.png">
<link rel="stylesheet" href="/course-page.css">
${jsonLd.map((data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`).join("\n")}
${redirect}
</head>
<body>
<header class="cp-top"><a class="cp-brand" href="/lobby/">Antivergil</a><nav><a href="/courses/">All departments</a><a href="/instructors/">Instructors</a><a href="/browse/">Browse</a><a href="/plan/">Plan</a></nav></header>
<main class="cp-main">
${body}
</main>
<footer class="cp-foot">
<p>Antivergil is an independent student project, not affiliated with or endorsed by Columbia University. Course data comes from the public Columbia Directory of Classes and may lag behind Vergil; confirm details before you register.</p>
<p><a href="/about/">About</a> · <a href="/privacy/">Privacy</a> · <a href="/contact/">Contact</a></p>
</footer>
</body>
</html>
`;
}

// People who reload a course or instructor URL inside the app, or reach it from an in-app link, go
// back to the interactive view; visitors from search engines, shared links and the other static pages
// read this page. `signedInOnly` skips the hand-off for signed-out visitors (views behind sign-in).
const STATIC_PAGES = /^\/(course|courses|instructors)\/|^\/instructor\/[^/]+\//;
export function appHandoff(target, { keep = [], signedInOnly = false } = {}) {
  const [base, query = ""] = target.split("?");
  const signedIn = signedInOnly
    ? `var u=null;try{u=JSON.parse(localStorage.getItem("cu-auth-user")||"null");}catch(e){}if(!(u&&u.email)&&!/(^|; )antivergil-auth=/.test(document.cookie))return;`
    : "";
  return `<script>(function(){try{${signedIn}var nav=performance.getEntriesByType("navigation")[0];var ref=document.referrer&&new URL(document.referrer);var fromApp=ref&&ref.origin===location.origin&&!${STATIC_PAGES}.test(ref.pathname);if((nav&&nav.type==="reload")||fromApp){var p=new URLSearchParams(${JSON.stringify(query)});var q=new URLSearchParams(location.search);${JSON.stringify(keep)}.forEach(function(k){if(q.has(k))p.set(k,q.get(k));});location.replace(${JSON.stringify(base)}+"?"+p);}}catch(e){}})();</script>`;
}
const APP_HANDOFF = (target) => appHandoff(target, { keep: ["term", "section", "school"] });

export function coursePage(course, courses, similar, instructorLink, teaserData = {}) {
  const title = displayTitle(course.title) || course.code;
  const canonical = `${SITE}/course/${course.slug}/`;
  const seats = seatSnapshot(course);
  if (seats && course.latestKey < (teaserData.liveFromKey ?? 0)) { seats.final = true; seats.week = null; seats.asOf = ""; }
  const glance = {
    seats,
    fill: fillHistory(course, teaserData.fillModel),
    culpa: culpaSummary(course, teaserData.culpa),
  };
  // Search results lead with the fill speed when there is one: the fact the catalog does not have.
  const fillFact = fillSentence(glance.fill);
  const catalogSummary = summary(course, title);
  const description = fillFact
    ? (() => { const text = `${course.code}: ${fillFact} ${catalogSummary}`; return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, "")}…` : text; })()
    : catalogSummary;
  const terms = [...course.terms].sort((a, b) => termKey(b) - termKey(a));
  const lectures = course.sections.filter((section) => !/^(RECITATION|LABORATORY|DISCUSSION|LAB)$/i.test(section.type || ""));
  const shown = (lectures.length ? lectures : course.sections).slice(0, 30);
  const instructors = [...course.instructors].sort((a, b) => b[1] - a[1]).map(([name]) => name).slice(0, 12);
  const related = (similar.get(course.code) || []).map((item) => ({ ...item, course: courses.get(item.code) })).filter((item) => item.course);
  const sectionRows = shown.map((section) => `<tr>
      <td>${esc(sectionNumber(section) || "—")}</td>
      <td>${esc(section.instructor || "TBA")}</td>
      <td>${esc(meets(section))}</td>
      <td>${esc(cleanLocation(section.location) || "TBA")}</td>
      <td>${esc([section.type, section.method].filter(Boolean).map((v) => String(v).charAt(0) + String(v).slice(1).toLowerCase()).join(" · ") || "—")}</td>
      <td><a href="${esc(vergilUrl(course.latestTerm, section.callNumber))}" rel="nofollow noopener" target="_blank">Vergil</a></td>
    </tr>`).join("");
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Course",
      name: `${course.code} ${title}`,
      courseCode: course.code,
      description: course.desc || description,
      url: canonical,
      provider: { "@type": "CollegeOrUniversity", name: "Columbia University", sameAs: "https://www.columbia.edu/" },
      ...(course.points != null ? { numberOfCredits: String(course.points) } : {}),
      hasCourseInstance: shown.slice(0, 8).map((section) => ({
        "@type": "CourseInstance",
        courseMode: /online/i.test(section.method || "") ? "Online" : "Onsite",
        name: `${course.code} section ${sectionNumber(section)} · ${termLabel(course.latestTerm)}`,
        ...(section.instructor ? { instructor: { "@type": "Person", name: section.instructor } } : {}),
        ...(cleanLocation(section.location) ? { location: cleanLocation(section.location) } : {}),
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Courses", item: `${SITE}/courses/` },
        { "@type": "ListItem", position: 2, name: course.dept || course.deptCode || "Other", item: `${SITE}/courses/${deptSlug(course.deptCode)}/` },
        { "@type": "ListItem", position: 3, name: `${course.code} ${title}`, item: canonical },
      ],
    },
  ];
  const body = `<nav class="cp-crumbs" aria-label="Breadcrumb"><a href="/courses/">Courses</a> › <a href="/courses/${esc(deptSlug(course.deptCode))}/">${esc(course.dept || course.deptCode || "Other")}</a></nav>
<article class="cp-course">
  <p class="cp-code">${esc(course.code)}</p>
  <h1>${esc(title)}</h1>
  <dl class="cp-facts">
    <div><dt>Department</dt><dd>${esc(course.dept || course.deptCode || "—")}</dd></div>
    <div><dt>Credits</dt><dd>${esc(course.points ?? "—")}</dd></div>
    <div><dt>Latest term</dt><dd>${esc(termLabel(course.latestTerm))}</dd></div>
    <div><dt>Offered</dt><dd>${terms.length} term${terms.length === 1 ? "" : "s"} since ${esc(termLabel(terms.at(-1)))}</dd></div>
  </dl>
  ${teaserHtml(course, glance, appUrl(course))}
  <section><h2>About this course</h2><p class="cp-desc">${esc(course.desc || "No catalog description is published for this course.")}</p></section>
  <section><h2>${esc(termLabel(course.latestTerm))} sections</h2>
    <div class="cp-table"><table><thead><tr><th>Section</th><th>Instructor</th><th>Meets</th><th>Location</th><th>Format</th><th></th></tr></thead><tbody>${sectionRows}</tbody></table></div>
    ${course.sections.length > shown.length ? `<p class="cp-note">${course.sections.length - shown.length} more sections (recitations, labs or extra sections) are listed in the app.</p>` : ""}
  </section>
  ${instructors.length ? `<section><h2>Instructors</h2><p class="cp-tags">${instructors.map((name) => { const slug = instructorLink?.(name); return slug ? `<a href="/instructor/${esc(slug)}/">${esc(name)}</a>` : `<span>${esc(name)}</span>`; }).join("")}</p></section>` : ""}
  <section><h2>Terms offered</h2><p class="cp-tags">${terms.map((term) => `<span>${esc(termLabel(term))}</span>`).join("")}</p></section>
  ${related.length ? `<section><h2>Similar courses</h2><ul class="cp-related">${related.map(({ course: other, crossListed }) => `<li><a href="/course/${esc(other.slug)}/"><b>${esc(other.code)}</b> ${esc(displayTitle(other.title))}</a>${crossListed ? " <small>cross-listed</small>" : ""}<small>${esc(termLabel(other.latestTerm))}</small></li>`).join("")}</ul><p class="cp-note">Matched on course descriptions and titles.</p></section>` : ""}
</article>`;
  return shell({ title: `${course.code} ${title} · Columbia course · Antivergil`, description, canonical, body, jsonLd, redirect: APP_HANDOFF(appUrl(course)) });
}

function departmentPage(deptCode, deptName, list) {
  const canonical = `${SITE}/courses/${deptSlug(deptCode)}/`;
  const name = deptName || deptCode;
  const rows = list.map((course) => `<li><a href="/course/${esc(course.slug)}/"><b>${esc(course.code)}</b> ${esc(displayTitle(course.title))}</a><small>${esc(termLabel(course.latestTerm))}</small></li>`).join("");
  const body = `<nav class="cp-crumbs" aria-label="Breadcrumb"><a href="/courses/">Courses</a></nav>
<h1>${esc(name)}</h1>
<p class="cp-lede">${list.length} Columbia ${esc(deptCode)} courses in the catalog since 2015, most recently offered first.</p>
<ul class="cp-list">${rows}</ul>`;
  return shell({
    title: `${name} courses · Columbia · Antivergil`,
    description: `All ${list.length} ${name} (${deptCode}) courses at Columbia with sections, instructors and terms offered.`,
    canonical,
    body,
    jsonLd: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: `${name} courses`, url: canonical }],
  });
}

function indexPage(departments) {
  const canonical = `${SITE}/courses/`;
  const body = `<h1>Columbia courses by department</h1>
<p class="cp-lede">Every course in the Columbia Directory of Classes since 2015, grouped by department.</p>
<ul class="cp-depts">${departments.map(({ code, name, count }) => `<li><a href="/courses/${esc(deptSlug(code))}/"><b>${esc(code)}</b> ${esc(name)}</a><small>${count}</small></li>`).join("")}</ul>`;
  return shell({
    title: "Columbia courses by department · Antivergil",
    description: "Browse every Columbia course since 2015 by department: descriptions, sections, instructors and terms offered.",
    canonical,
    body,
    jsonLd: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Columbia courses by department", url: canonical }],
  });
}

export async function writeCoursePages({ output, courses, similar, staticRoutes = [], instructorLink = null, extraUrls = [], teaserData = {} }) {
  const all = [...courses.values()].filter((course) => course.latestTerm);
  const pages = all.filter((course) => /^[a-z0-9-]+$/.test(course.slug));
  // Seats are "live" for the two newest terms in the catalog (e.g. Spring and Summer 2027); older
  // courses show their final enrollment instead.
  const newestKeys = [...new Set(all.map((course) => course.latestKey))].sort((a, b) => b - a);
  teaserData = { liveFromKey: newestKeys[1] ?? newestKeys[0] ?? 0, ...teaserData };
  for (let i = 0; i < pages.length; i += 200) {
    await Promise.all(pages.slice(i, i + 200).map(async (course) => {
      const folder = path.join(output, "course", course.slug);
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, "index.html"), coursePage(course, courses, similar, instructorLink, teaserData));
    }));
  }

  const byDept = new Map();
  for (const course of pages) {
    const key = course.deptCode || "OTHER";
    if (!byDept.has(key)) byDept.set(key, { code: key, name: "", names: new Map(), list: [] });
    const dept = byDept.get(key);
    const name = String(course.dept || "").replace(/\s*\([A-Z]+\)\s*$/, "");
    if (name) dept.names.set(name, (dept.names.get(name) || 0) + 1);
    dept.list.push(course);
  }
  for (const dept of byDept.values()) dept.name = [...dept.names].sort((a, b) => b[1] - a[1])[0]?.[0] || dept.code;
  const departments = [...byDept.values()].sort((a, b) => a.code.localeCompare(b.code));
  for (const dept of departments) {
    dept.list.sort((a, b) => b.latestKey - a.latestKey || a.code.localeCompare(b.code));
    const folder = path.join(output, "courses", deptSlug(dept.code));
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, "index.html"), departmentPage(dept.code, dept.name || dept.code, dept.list));
  }
  await mkdir(path.join(output, "courses"), { recursive: true });
  await writeFile(path.join(output, "courses", "index.html"), indexPage(departments.map((dept) => ({ code: dept.code, name: dept.name || dept.code, count: dept.list.length }))));

  // Sitemap: public pages, departments, then courses (recent first). Well under the 50,000 URL limit.
  const urls = [
    ...staticRoutes.map((route) => `${SITE}/${route ? `${route}/` : ""}`),
    `${SITE}/courses/`,
    ...departments.map((dept) => `${SITE}/courses/${deptSlug(dept.code)}/`),
    ...pages.sort((a, b) => b.latestKey - a.latestKey).map((course) => `${SITE}/course/${course.slug}/`),
    ...extraUrls,
  ];
  const today = new Date().toISOString().slice(0, 10);
  await writeFile(path.join(output, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `<url><loc>${esc(url)}</loc><lastmod>${today}</lastmod></url>`).join("\n")}
</urlset>
`);
  await writeFile(path.join(output, "robots.txt"), `User-agent: *
Allow: /
Disallow: /profile/
Disallow: /account/
Disallow: /points/
Disallow: /onboarding/
Disallow: /extension-link/

Sitemap: ${SITE}/sitemap.xml
`);
  return { courses: pages.length, departments: departments.length, urls: urls.length };
}

