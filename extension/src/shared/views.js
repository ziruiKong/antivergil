// Views shared by the popup and the side panel.

import { h, button, clear, notice } from "../lib/dom.js";
import { icon } from "../lib/icons.js";
import { loadCourses } from "../lib/courses.js";
import { onStorageChange } from "../lib/compat.js";
import { getSettings, getPlan, getRecent, getFavorites, addToPlan, removeFromPlan, toggleFavorite, pushRecent, KEYS } from "../lib/store.js";
import { resolvePlan, credits, findConflicts, conflictsWith, untimed, sectionsOn, hasSection, layoutDay } from "../lib/plan.js";
import { search } from "../lib/search.js";
import { meetingTime, courseCredits, creditsLabel, enrollment, orUnknown, titleCase, DAY_SHORT, clock, timeAgo, UNKNOWN } from "../lib/format.js";
import { INTEGRATION, siteSearchUrl, getSession, getSyncStatus, syncTerm } from "../lib/api.js";
import { renderInsights } from "./insights-view.js";

/** Holds the loaded term data + local plan, and re-emits when storage changes in any page. */
export class State {
  constructor() {
    this.listeners = new Set();
    this.data = null;
    this.error = null;
  }

  async init() {
    this.settings = await getSettings();
    await this.refreshLocal();
    onStorageChange(async (changes, area) => {
      if (area !== "local") return;
      if (changes[KEYS.settings]) {
        const before = this.settings.term;
        this.settings = await getSettings();
        if (before !== this.settings.term) await this.loadData();
      }
      if (changes[KEYS.plans] || changes[KEYS.recent] || changes[KEYS.favorites] || changes.vergilSession || changes.syncStatus) await this.refreshLocal();
      if (changes.vergilSession?.newValue && !changes.vergilSession.oldValue) this.sync();
      this.emit();
    });
    this.sync();
    await this.loadData();
  }

  /** Pushes/pulls the current term's plan when an account is connected; no-op otherwise. */
  async sync() {
    if (!this.session) return;
    this.syncing = true;
    this.emit();
    await syncTerm(this.term).catch(() => {}); // status is stored by syncTerm
    this.syncing = false;
    await this.refreshLocal();
    this.emit();
  }

  async loadData(force = false) {
    this.loading = true;
    this.emit();
    try {
      this.data = await loadCourses(this.settings.term, { force });
      this.error = null;
    } catch (error) {
      this.data = null;
      this.error = error.message;
    }
    this.loading = false;
    this.emit();
  }

  async refreshLocal() {
    this.plan = await getPlan(this.settings.term);
    this.recent = await getRecent();
    this.favorites = await getFavorites();
    this.session = await getSession();
    this.syncStatus = await getSyncStatus(this.settings.term);
  }

  get term() { return this.settings.term; }

  planItems() {
    return this.data ? resolvePlan(this.plan, this.data.byKey) : this.plan.sections.map((entry) => ({ entry, section: null, missing: true }));
  }

  isFavorite(code) { return this.favorites.some((f) => f.code === code); }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) fn(this); }

  async add(section) { await addToPlan(this.term, section); await this.refreshLocal(); this.emit(); this.sync(); }
  async remove(section) { await removeFromPlan(this.term, section); await this.refreshLocal(); this.emit(); this.sync(); }
  async favorite(course) { await toggleFavorite(course); await this.refreshLocal(); this.emit(); }
  async viewed(course) { await pushRecent(course); await this.refreshLocal(); }
}

export function dataStatus(state) {
  if (state.loading && !state.data) return h("div", { class: "notice notice-info" }, h("div", { class: "spinner" }), h("div", {}, h("strong", {}, "Loading course data…"), h("p", {}, `${state.term} from antivergil.cc`)));
  if (state.error) return notice("danger", "Course data unavailable", `${state.error} Search works again once antivergil.cc can be reached.`, "triangle-alert");
  if (state.data?.stale) return notice("warn", "Showing saved course data", `Last updated ${timeAgo(state.data.fetchedAt)}. ${state.data.error}`);
  return null;
}

export function courseRow(course, { onOpen, side } = {}) {
  const sections = course.sections?.length ?? 0;
  const meta = [
    course.instructors?.length ? course.instructors.slice(0, 2).join(", ") + (course.instructors.length > 2 ? ` +${course.instructors.length - 2}` : "") : "Instructor unknown",
    sections ? `${sections} ${sections === 1 ? "section" : "sections"}` : null,
  ].filter(Boolean).join(" · ");
  return h("li", {}, h("button", { type: "button", class: "row", onclick: () => onOpen(course) },
    h("span", { class: "row-main" },
      h("span", { class: "row-code" }, course.code),
      h("span", { class: "row-title" }, titleCase(course.title)),
      h("span", { class: "row-meta" }, meta)),
    h("span", { class: "row-side" }, side ?? h("span", { class: "mono" }, courseCredits(course)), icon("chevron-right", 14))));
}

/** Search results with exact matches first and related courses in their own section. */
export function renderResults(container, state, query, { onOpen, compact = false } = {}) {
  clear(container);
  const status = dataStatus(state);
  if (status) container.append(status);
  if (!state.data) return;
  const result = search(state.data.courses, query, compact ? { exactLimit: 8, relatedLimit: 6 } : {});
  if (result.kind === "empty") return;
  const total = result.exact.length + result.related.length;
  if (!total) {
    container.append(h("div", { class: "card empty" }, `No ${state.term} courses match “${query}”.`));
    return;
  }
  if (result.exact.length) {
    container.append(h("section", { class: "section" },
      h("h2", { class: "section-title" }, result.kind === "code" ? "Exact match" : "Best matches"),
      h("ul", { class: "list card" }, result.exact.map((c) => courseRow(c, { onOpen })))));
  } else if (result.kind === "code") {
    container.append(h("div", { class: "card empty" }, `No ${state.term} course is numbered “${query}”.`));
  }
  if (result.related.length) {
    container.append(h("section", { class: "section" },
      h("h2", { class: "section-title" }, result.kind === "code" ? "Related courses" : "Other results"),
      h("ul", { class: "list card" }, result.related.map((c) => courseRow(c, { onOpen })))));
  }
}

const fact = (label, value) => {
  const unknown = value === UNKNOWN || value === null || value === undefined || value === "";
  return [h("dt", {}, label), h("dd", { class: unknown ? "unknown" : "" }, unknown ? UNKNOWN : value)];
};

export function renderDetail(container, state, course, { onBack, compact = false, highlightCall = null, insights = !compact } = {}) {
  clear(container);
  const fav = state.isFavorite(course.code);
  const items = state.planItems();
  // The section open on Vergil goes first.
  const sections = highlightCall
    ? [...course.sections].sort((a, b) => (b.callNumber === highlightCall) - (a.callNumber === highlightCall))
    : course.sections;
  container.append(h("article", { class: "detail" },
    h("div", { class: "actions" },
      onBack ? button("Back", { icon: "chevron-left", variant: "ghost", size: "sm", onClick: onBack }) : null,
      h("span", { style: "flex:1" }),
      button(null, { icon: "star", variant: "ghost", size: "sm", "aria-label": fav ? "Remove from favorites" : "Add to favorites", "aria-pressed": String(fav), onClick: () => state.favorite(course) }),
      h("a", { class: "btn btn-ghost btn-sm", href: siteSearchUrl(course.code), target: "_blank", rel: "noopener" }, icon("external-link", 14), h("span", {}, "antivergil.cc"))),
    h("header", { class: "detail-head" },
      h("span", { class: "detail-code" }, course.code),
      h("h1", { class: "detail-title" }, titleCase(course.title)),
      h("span", { class: "muted" }, `${orUnknown(course.dept)} · ${courseCredits(course)} · ${state.term}`)),
    course.desc ? h("p", { class: "desc" }, compact && course.desc.length > 360 ? course.desc.slice(0, 360) + "…" : course.desc)
      : h("p", { class: "desc muted" }, "Description: Unknown"),
    h("section", { class: "section" },
      h("h2", { class: "section-title" }, `Sections (${course.sections.length})`),
      sections.map((section) => sectionCard(state, section, { items, onVergil: Boolean(highlightCall) && section.callNumber === highlightCall }))),
    insights ? h("section", { class: "section insights", "data-code": course.code }) : null));
  const box = container.querySelector(".insights");
  if (box) renderInsights(box, state, course);
}

/** Segmented fill bar for enrolled / capacity; null when either number is unknown. */
export function meter(enrolled, capacity, { label = "Enrollment" } = {}) {
  if (typeof enrolled !== "number" || typeof capacity !== "number" || capacity <= 0) return null;
  const pct = Math.min(100, Math.round((enrolled / capacity) * 100));
  const tone = pct >= 100 ? " meter-full" : pct >= 85 ? " meter-high" : "";
  return h("div", { class: "meter" + tone, role: "meter", "aria-label": label, "aria-valuemin": "0", "aria-valuemax": String(capacity), "aria-valuenow": String(enrolled) },
    h("span", { class: "meter-track" }, h("span", { class: "meter-fill", style: `width:${pct}%` })),
    h("span", { class: "meter-pct mono" }, `${pct}%`));
}

function sectionCard(state, section, { items = state.planItems(), onVergil = false } = {}) {
  const inPlan = hasSection(state.plan, section);
  const clashes = conflictsWith(items, section);
  const action = inPlan
    ? button("Remove", { icon: "x", size: "sm", variant: "danger", onClick: () => state.remove(section) })
    : button("Add to Plan", { icon: "plus", size: "sm", variant: "primary", onClick: () => state.add(section).catch((e) => alert(e.message)) });
  return h("div", { class: "card section-card" + (onVergil ? " section-card-current" : "") },
    h("div", { class: "section-card-head" },
      h("span", {}, h("span", { class: "mono" }, section.classId), " ", section.type ? h("span", { class: "badge" }, section.type.toLowerCase()) : null,
        onVergil ? h("span", { class: "badge badge-accent" }, icon("map-pin", 12), "Open on Vergil") : null,
        inPlan ? h("span", { class: "badge badge-accent" }, icon("check", 12), "In plan") : null),
      action),
    clashes.length ? h("p", { class: "clash" }, icon("triangle-alert", 12),
      `Overlaps ${clashes.slice(0, 3).map((s) => s.code).join(", ")}${clashes.length > 3 ? ` +${clashes.length - 3}` : ""} in your plan`) : null,
    meter(section.enrolled, section.capacity),
    h("dl", { class: "facts" },
      fact("Time", meetingTime(section)),
      fact("Instructor", section.instructor),
      fact("Location", section.location),
      fact("Credits", creditsLabel(section.points)),
      fact("Method", section.method),
      fact("Enrolled", enrollment(section) + (section.enrollLastDate && section.enrolled !== null ? ` (as of ${section.enrollLastDate})` : "")),
      fact("Call no.", section.callNumber),
      section.link ? [h("dt", {}, "Source"), h("dd", {}, h("a", { href: section.link, target: "_blank", rel: "noopener" }, "Directory of Classes"))] : null));
}

export function planStats(state) {
  const items = state.planItems();
  const sum = credits(items);
  const conflicts = findConflicts(items);
  return { items, sum, conflicts };
}

export function renderPlanSummary(container, state, { onOpenPlan } = {}) {
  const { items, sum, conflicts } = planStats(state);
  clear(container);
  container.append(
    h("div", { class: "section-head" },
      h("h2", { class: "section-title" }, icon("list-checks", 12), `Plan · ${state.term}`),
      onOpenPlan ? button("Open", { size: "sm", variant: "ghost", icon: "panel-right", onClick: onOpenPlan }) : null),
    h("div", { class: "stats" },
      stat(items.length, items.length === 1 ? "section" : "sections"),
      stat(sum.total, "credits" + (sum.unknown ? ` (+${sum.unknown} unknown)` : "")),
      stat(conflicts.length, conflicts.length === 1 ? "conflict" : "conflicts", conflicts.length > 0)));
}

const stat = (value, label, danger = false) => h("div", { class: `stat${danger ? " stat-danger" : ""}` },
  h("div", { class: "stat-value" }, String(value)), h("div", { class: "stat-label" }, label));

export function renderToday(container, state, { onOpen, date = new Date() } = {}) {
  clear(container);
  const today = sectionsOn(state.planItems(), date);
  container.append(h("h2", { class: "section-title" }, icon("clock", 12), `Today · ${DAY_SHORT[date.getDay() === 0 ? 7 : date.getDay()]}`));
  if (!today.length) {
    container.append(h("div", { class: "card empty" }, state.plan.sections.length ? "No planned classes today." : "Add courses to your plan to see today's classes."));
    return;
  }
  container.append(h("ul", { class: "list card" }, today.map(({ section }) => h("li", {},
    h("button", { type: "button", class: "row", onclick: () => onOpen(state.data.byCode.get(section.code)) },
      h("span", { class: "row-main" }, h("span", { class: "row-code" }, section.code), h("span", { class: "row-meta" }, orUnknown(section.location))),
      h("span", { class: "row-side mono" }, `${section.startLabel || clock(section.start)}–${section.endLabel || clock(section.end)}`))))));
}

export function renderBriefList(container, title, iconName, list, state, { onOpen, emptyText }) {
  clear(container);
  container.append(h("h2", { class: "section-title" }, icon(iconName, 12), title));
  if (!list.length) { container.append(h("div", { class: "card empty" }, emptyText)); return; }
  container.append(h("ul", { class: "list card" }, list.slice(0, 5).map((item) => {
    const course = state.data?.byCode.get(item.code);
    return h("li", {}, h("button", {
      type: "button", class: "row", disabled: course ? null : true,
      title: course ? null : `Not offered in ${state.term}`,
      onclick: () => course && onOpen(course),
    }, h("span", { class: "row-main" }, h("span", { class: "row-code" }, item.code), h("span", { class: "row-title muted" }, titleCase(item.title))),
    h("span", { class: "row-side" }, course ? icon("chevron-right", 14) : h("span", { class: "badge" }, "not this term"))));
  })));
}

export function syncNotice(state) {
  if (!state.session) return notice("blocked", INTEGRATION.sync.title, INTEGRATION.sync.detail, "cloud-off");
  const status = state.syncStatus;
  const retry = button("Sync now", { size: "sm", icon: "refresh-cw", disabled: state.syncing || null, onClick: () => state.sync() });
  if (state.syncing) return h("div", { class: "notice notice-info" }, h("div", { class: "spinner" }), h("div", {}, h("strong", {}, "Syncing with antivergil.cc…")));
  if (status && !status.ok) {
    return h("div", { class: "section" }, notice("warn", "Plan sync failed", `${status.message} Your changes are kept in this browser.`), h("div", { class: "actions" }, retry));
  }
  return h("div", { class: "section-head" },
    h("span", { class: "muted", style: "font-size:var(--text-sm);display:flex;gap:6px;align-items:center" }, icon("check", 14),
      status ? `Synced with antivergil.cc ${timeAgo(status.at)}` : "Connected to antivergil.cc"),
    retry);
}

/** Full plan view (side panel). */
export function renderPlan(container, state, { onOpen }) {
  clear(container);
  const { items, sum, conflicts } = planStats(state);
  const status = dataStatus(state);
  if (status) container.append(status);
  container.append(syncNotice(state));
  const summary = h("div", { class: "section" });
  renderPlanSummary(summary, state);
  container.append(summary);
  if (conflicts.length) {
    container.append(notice("danger", `${conflicts.length} time ${conflicts.length === 1 ? "conflict" : "conflicts"}`,
      conflicts.map(({ a, b, days }) => `${a.code} and ${b.code} overlap on ${days.map((d) => DAY_SHORT[d]).join(", ")}`).join(". ") + ".", "triangle-alert"));
  }
  if (sum.unknown) container.append(notice("info", "Some credits are unknown", `${sum.unknown} ${sum.unknown === 1 ? "section has" : "sections have"} no credit value in the catalog and ${sum.unknown === 1 ? "is" : "are"} not counted.`));
  const noTime = untimed(items).filter((item) => item.section);
  if (noTime.length) container.append(notice("info", "Some times are unknown", `${noTime.map((i) => i.section.code).join(", ")} ${noTime.length === 1 ? "has" : "have"} no meeting time, so conflicts cannot be checked for ${noTime.length === 1 ? "it" : "them"}.`));
  if (!items.length) {
    container.append(h("div", { class: "card empty" }, "Your plan is empty. Search for a course and choose “Add to Plan”. Adding to a plan does not register you for a class."));
    return;
  }
  const conflictKeys = new Set(conflicts.flatMap(({ a, b }) => [a.classId, b.classId]));
  container.append(h("ul", { class: "list card" }, items.map(({ entry, section, missing }) => h("li", {},
    h("div", { class: "row", style: "cursor:default" },
      h("span", { class: "row-main" },
        h("button", { type: "button", class: "row-code", style: "all:unset;cursor:pointer;font:600 var(--text-md) var(--font-mono)", onclick: () => section && onOpen(state.data.byCode.get(section.code)) }, entry.code),
        h("span", { class: "row-meta" }, missing ? `Section ${entry.classId} is not in the ${state.term} data` : `${meetingTime(section)} · ${creditsLabel(section.points)}`)),
      h("span", { class: "row-side" },
        conflictKeys.has(entry.classId) ? h("span", { class: "badge badge-danger" }, "conflict") : null,
        button(null, { icon: "x", size: "sm", variant: "ghost", "aria-label": `Remove ${entry.code} from plan`, onClick: () => state.remove(entry) })))))));
  container.append(h("p", { class: "muted", style: "font-size:var(--text-xs);margin:0" }, "A plan is a personal list. It does not register you for any class."));
}

/** Weekly grid of the plan (Calendar tab). */
export function renderWeek(container, state) {
  clear(container);
  const { items, conflicts } = planStats(state);
  const timed = items.filter((i) => i.section && i.section.start !== null && i.section.days.length);
  const conflictIds = new Set(conflicts.flatMap(({ a, b }) => [a.classId, b.classId]));
  const weekend = timed.some((i) => i.section.days.some((d) => d > 5));
  const days = weekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
  const startHour = Math.min(9, ...timed.map((i) => Math.floor(i.section.start / 60)));
  const endHour = Math.max(17, ...timed.map((i) => Math.ceil(i.section.end / 60)));
  const pxPerHour = 36;
  const height = (endHour - startHour) * pxPerHour;
  const y = (minutes) => ((minutes - startHour * 60) / 60) * pxPerHour;
  const grid = h("div", { class: "week", style: `grid-template-columns:36px repeat(${days.length}, minmax(0,1fr))` });
  grid.append(h("div"), ...days.map((d) => h("div", { class: "week-head" }, DAY_SHORT[d])));
  const hours = h("div", { class: "week-hours", style: `height:${height}px` });
  for (let hr = startHour; hr <= endHour; hr += 1) hours.append(h("span", { class: "week-hour", style: `top:${y(hr * 60)}px` }, String(((hr + 11) % 12) + 1)));
  grid.append(hours);
  for (const d of days) {
    const col = h("div", { class: "week-col", style: `height:${height}px` });
    for (let hr = startHour; hr <= endHour; hr += 1) col.append(h("div", { class: "week-line", style: `top:${y(hr * 60)}px` }));
    for (const { section, lane, lanes } of layoutDay(timed.filter((i) => i.section.days.includes(d)).map((i) => i.section))) {
      const width = 100 / lanes;
      col.append(h("div", {
        class: `week-block${conflictIds.has(section.classId) ? " conflict" : ""}`,
        style: `top:${y(section.start)}px;height:${Math.max(14, y(section.end) - y(section.start))}px;left:calc(${lane * width}% + 2px);right:auto;width:calc(${width}% - 4px)`,
        title: `${section.code} · ${meetingTime(section)} · ${orUnknown(section.location)}`,
      }, section.code));
    }
    grid.append(col);
  }
  container.append(
    notice("blocked", INTEGRATION.calendar.title, INTEGRATION.calendar.detail, "lock"),
    h("h2", { class: "section-title" }, icon("calendar", 12), `Week · ${state.term} plan`),
    timed.length ? h("div", { class: "card", style: "padding:var(--space-3)" }, grid) : h("div", { class: "card empty" }, "No planned classes with known times."));
}
