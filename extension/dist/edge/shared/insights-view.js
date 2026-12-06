// "Trends & reviews" in the course detail: enrollment this term, past offerings, CULPA reviews,
// instructor history. Each block loads its own public file and shows its own state.

import { h, button, clear, notice } from "../lib/dom.js";
import { icon } from "../lib/icons.js";
import { siteSearchUrl } from "../lib/api.js";
import { meter } from "./views.js";
import {
  loadEnrollmentHistory, loadCourseHistory, loadReviews, loadInstructors, isLoaded,
  enrollmentSeries, recentChange, courseHistory, courseReviews, instructorProfile, sameName,
} from "../lib/insights.js";

const SVG = "http://www.w3.org/2000/svg";

function svg(tag, attrs = {}) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Enrollment line with a dashed capacity line; no axes, values are in the text next to it. */
export function sparkline(series, { width = 240, height = 44 } = {}) {
  const values = series.enrolled;
  const max = Math.max(series.capacity || 0, ...values.filter((v) => v !== null), 1);
  const x = (i) => (values.length > 1 ? (i / (values.length - 1)) * (width - 2) + 1 : width / 2);
  const y = (v) => height - 2 - (v / max) * (height - 4);
  const points = values.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(" ");
  const chart = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: "spark", role: "img", "aria-label": "Enrollment over the registration period" });
  if (series.capacity) chart.append(svg("line", { x1: 0, x2: width, y1: y(series.capacity), y2: y(series.capacity), class: "spark-cap" }));
  chart.append(svg("polyline", { points, class: "spark-line" }));
  const last = values.length - 1 - [...values].reverse().findIndex((v) => v !== null);
  chart.append(svg("circle", { cx: x(last), cy: y(values[last]), r: 2.5, class: "spark-dot" }));
  return chart;
}

const loading = (label) => h("div", { class: "insight-loading" }, h("div", { class: "spinner" }), h("span", { class: "muted" }, label));
const failed = (what, error) => notice("warn", `${what} unavailable`, `${error.message || error} It loads from antivergil.cc.`);
const signed = (n) => (n > 0 ? `+${n}` : String(n));

export function renderInsights(container, state, course) {
  clear(container);
  const enrollment = h("div", { class: "insight" });
  const history = h("div", { class: "insight" });
  const reviews = h("div", { class: "insight" });
  const people = h("div", { class: "insight" });
  container.append(
    h("h2", { class: "section-title" }, icon("history", 12), "Trends & reviews"),
    enrollment, history, reviews, people);
  drawEnrollment(enrollment, state, course);
  drawHistory(history, course);
  drawReviews(reviews, course);
  drawInstructors(people, course);
}

async function drawEnrollment(box, state, course) {
  box.append(h("h3", { class: "insight-title" }, `Enrollment · ${state.term}`), loading("Loading enrollment history…"));
  try {
    const data = await loadEnrollmentHistory(state.term);
    clear(box).append(h("h3", { class: "insight-title" }, `Enrollment · ${state.term}`));
    const total = enrollmentSeries(data, course.sections.map((s) => s.callNumber));
    if (!total) { box.append(h("p", { class: "muted" }, "No enrollment history for this course yet.")); return; }
    const latest = total.enrolled.filter((v) => v !== null).at(-1);
    const week = recentChange(total, 7);
    box.append(
      h("div", { class: "insight-row" },
        sparkline(total),
        h("div", { class: "insight-figures" },
          h("strong", { class: "mono" }, `${latest}${total.capacity ? ` / ${total.capacity}` : ""}`),
          h("span", { class: "muted" }, total.capacity ? `${Math.round((latest / total.capacity) * 100)}% full` : "capacity unknown"),
          week !== null ? h("span", { class: week > 0 ? "up" : week < 0 ? "down" : "muted" }, `${signed(week)} in 7 days`) : null)),
      meter(latest, total.capacity, { label: "Enrollment, all sections" }),
      h("p", { class: "muted small" }, `${total.dates[0]} → ${total.dates.at(-1)}, all sections${data.dropDeadline ? ` · drop deadline ${data.dropDeadline}` : ""}`));
    if (course.sections.length > 1) {
      box.append(h("ul", { class: "insight-list" }, course.sections.map((s) => {
        const one = enrollmentSeries(data, [s.callNumber]);
        if (!one) return h("li", {}, h("span", { class: "mono" }, s.classId), h("span", { class: "muted" }, "no history"));
        const now = one.enrolled.filter((v) => v !== null).at(-1);
        const change = recentChange(one, 7);
        return h("li", {}, h("span", { class: "mono" }, s.classId),
          h("span", {}, `${now}${one.capacity ? ` / ${one.capacity}` : ""}`),
          change !== null && change !== 0 ? h("span", { class: change > 0 ? "up" : "down" }, signed(change)) : null);
      })));
    }
  } catch (error) {
    clear(box).append(failed("Enrollment history", error));
  }
}

async function drawHistory(box, course) {
  box.append(h("h3", { class: "insight-title" }, "Past offerings"), loading("Loading course history…"));
  try {
    const info = courseHistory(await loadCourseHistory(), course.code);
    clear(box).append(h("h3", { class: "insight-title" }, "Past offerings"));
    if (!info) { box.append(h("p", { class: "muted" }, "No earlier offerings on record.")); return; }
    box.append(
      h("p", {}, `Offered in ${info.terms.length} of the last ${info.totalTerms} terms`, info.terms.length ? h("span", { class: "muted" }, ` · first ${info.terms[0]}, latest ${info.terms.at(-1)}`) : null),
      info.instructors.length ? h("p", { class: "muted small" }, `Taught by ${info.instructors.slice(0, 8).join(", ")}${info.instructors.length > 8 ? ` +${info.instructors.length - 8}` : ""}`) : null);
  } catch (error) {
    clear(box).append(failed("Course history", error));
  }
}

async function drawReviews(box, course) {
  box.append(h("h3", { class: "insight-title" }, "CULPA reviews"), loading("Loading reviews…"));
  try {
    const info = courseReviews(await loadReviews(), course.code);
    clear(box).append(h("h3", { class: "insight-title" }, "CULPA reviews"));
    if (!info || !info.count) {
      box.append(h("p", { class: "muted" }, "No CULPA reviews for this course in Antivergil's cache."));
      return;
    }
    box.append(
      h("p", {}, info.average !== null ? h("strong", { class: "mono" }, `${info.average} / 5`) : h("strong", {}, "No rating"),
        h("span", { class: "muted" }, ` · ${info.count} ${info.count === 1 ? "review" : "reviews"}${info.latest ? ` · latest ${info.latest}` : ""}`)),
      info.professors.length ? h("ul", { class: "insight-list" }, info.professors.slice(0, 6).map((p) =>
        h("li", {}, h("span", {}, p.name), h("span", { class: "mono" }, `${p.average} / 5`), h("span", { class: "muted" }, `${p.count}`)))) : null,
      h("a", { href: siteSearchUrl(course.code), target: "_blank", rel: "noopener", class: "small" }, "Read the reviews on antivergil.cc"));
  } catch (error) {
    clear(box).append(failed("Reviews", error));
  }
}

function drawInstructors(box, course) {
  const names = [...new Set(course.sections.map((s) => s.instructor).filter(Boolean))];
  box.append(h("h3", { class: "insight-title" }, "Instructors"));
  if (!names.length) { box.append(h("p", { class: "muted" }, "Instructor: Unknown")); return; }
  const show = async () => {
    clear(box).append(h("h3", { class: "insight-title" }, "Instructors"), loading("Loading instructor history (about 14 MB, once per session)…"));
    try {
      const [index, cache] = await Promise.all([loadInstructors(), loadReviews().catch(() => null)]);
      const reviews = courseReviews(cache, course.code);
      clear(box).append(h("h3", { class: "insight-title" }, "Instructors"));
      for (const name of names.slice(0, 6)) {
        const forCourse = reviews?.professors.find((p) => sameName(p.name, name)) || null;
        box.append(instructorCard(instructorProfile(index, name), name, course.code, forCourse));
      }
    } catch (error) {
      clear(box).append(h("h3", { class: "insight-title" }, "Instructors"), failed("Instructor history", error));
    }
  };
  if (isLoaded("instructors")) { show(); return; }
  box.append(h("p", { class: "muted small" }, names.join(", ")),
    button("Show instructor history", { size: "sm", icon: "user", onClick: show }),
    h("p", { class: "muted small" }, "Past courses, enrollment and drop rates. Downloads about 14 MB from antivergil.cc."));
}

function instructorCard(profile, name, code, forCourse) {
  // Overall CULPA rating if the index has one; otherwise this course's reviews of this professor.
  const rating = profile?.rating
    ? h("span", { class: "badge badge-accent", title: "CULPA, all courses" }, `CULPA ${profile.rating.average} / 5 (${profile.rating.count})`)
    : forCourse
      ? h("span", { class: "badge badge-accent", title: "CULPA reviews of this course" }, `CULPA ${forCourse.average} / 5 (${forCourse.count}, this course)`)
      : h("span", { class: "badge" }, "No CULPA rating");
  if (!profile) return h("div", { class: "insight-person" }, h("div", { class: "insight-person-head" }, h("strong", {}, name), rating), h("p", { class: "muted small" }, "No history on record."));
  const here = profile.offerings.filter((o) => o.code === code).slice(0, 6);
  return h("div", { class: "insight-person" },
    h("div", { class: "insight-person-head" }, h("strong", {}, profile.name), rating),
    h("p", { class: "muted small" }, [
      `${profile.terms} ${profile.terms === 1 ? "term" : "terms"} on record`,
      profile.averageDropRate !== null ? `average drop rate ${Math.round(profile.averageDropRate * 100)}%` : null,
      profile.departments[0] || null,
    ].filter(Boolean).join(" · ")),
    here.length ? h("ul", { class: "insight-list" }, here.map((o) => h("li", {},
      h("span", { class: "mono" }, o.term),
      h("span", {}, o.enrolled !== null ? `${o.enrolled}${o.capacity ? ` / ${o.capacity}` : ""}` : "enrollment unknown"),
      o.dropRate !== null ? h("span", { class: "muted" }, `drop ${Math.round(o.dropRate * 100)}%`) : null))) : null);
}
