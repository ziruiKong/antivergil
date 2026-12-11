// Static, crawlable pages for every Columbia course (/course/<slug>/), department indexes
// (/courses/ and /courses/<dept>/), sitemap.xml and robots.txt. Called by build-site.mjs.
// Pages carry public catalog facts only; enrollment history, forecasts and reviews stay in the app.
import { mkdir, writeFile } from "./build-output.mjs"; // incremental: unchanged pages are not rewritten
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

function coursePage(course, courses, similar, instructorLink) {
  const title = displayTitle(course.title) || course.code;
  const canonical = `${SITE}/course/${course.slug}/`;
  const description = summary(course, title);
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
  <section><h2>About this course</h2><p class="cp-desc">${esc(course.desc || "No catalog description is published for this course.")}</p></section>
  <section class="cp-cta"><p><b>See it live in Antivergil.</b> Enrollment trends, how fast it fills, open-seat alerts, student reviews and a schedule-conflict check are in the app.</p><a class="cp-button" href="${esc(appUrl(course))}">Open ${esc(course.code)} in Antivergil</a></section>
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

export async function writeCoursePages({ output, courses, similar, staticRoutes = [], instructorLink = null, extraUrls = [] }) {
  const all = [...courses.values()].filter((course) => course.latestTerm);
  const pages = all.filter((course) => /^[a-z0-9-]+$/.test(course.slug));
  for (let i = 0; i < pages.length; i += 200) {
    await Promise.all(pages.slice(i, i + 200).map(async (course) => {
      const folder = path.join(output, "course", course.slug);
      await mkdir(folder, { recursive: true });
      await writeFile(path.join(folder, "index.html"), coursePage(course, courses, similar, instructorLink));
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

