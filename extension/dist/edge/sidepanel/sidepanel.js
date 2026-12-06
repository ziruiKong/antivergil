import { ext, session, onStorageChange } from "../lib/compat.js";
import { applyTheme, h, button, clear, notice } from "../lib/dom.js";
import { icon } from "../lib/icons.js";
import { State, renderResults, renderDetail, renderPlan, renderWeek, renderToday, renderPlanSummary, dataStatus } from "../shared/views.js";
import { search, extractCodes } from "../lib/search.js";
import { INTEGRATION, SITE } from "../lib/api.js";
import { renderAccount } from "../shared/account.js";
import { hasColumbiaAccess, requestColumbiaAccess } from "../lib/compat.js";
import { saveSettings, addToPlan, TERMS } from "../lib/store.js";
import { isVergilUrl, resolveVergilPage, resolvePlanner } from "../lib/vergil.js";
import { titleCase, meetingTime } from "../lib/format.js";
import { conflictsWith, hasSection } from "../lib/plan.js";

const TABS = [
  { id: "search", label: "Search", icon: "search" },
  { id: "plan", label: "Plan", icon: "list-checks" },
  { id: "advisor", label: "Advisor", icon: "graduation-cap" },
  { id: "calendar", label: "Calendar", icon: "calendar" },
  { id: "account", label: "Account", icon: "user" },
];

const state = new State();
const main = document.getElementById("main");
let tab = "search";
let query = "";
let detailCode = null;
let pageContext = null;
/** Active tab on vergil.columbia.edu: { tabId, granted, report } or null. */
let vergil = null;
let followKey = null;

applyTheme();

const tabButtons = TABS.map((t) => h("button", {
  type: "button", class: "tab", role: "tab", id: `tab-${t.id}`, "aria-controls": "main", title: t.label,
  onclick: () => { tab = t.id; detailCode = null; render(); },
}, icon(t.icon, 14), h("span", {}, t.label)));
document.getElementById("tabs").append(...tabButtons);

function openCourse(course) {
  if (!course) return;
  state.viewed(course);
  tab = "search";
  detailCode = course.code;
  render();
  main.scrollIntoView({ block: "start" });
}

function setQuery(value) {
  query = value;
  tab = "search";
  detailCode = null;
  render();
}

/* ---------- Page context ---------- */

/** In the HUD (hud/hud.html, framed on a Vergil tab) the panel follows that tab, not the active one. */
const HUD = document.body.classList.contains("hud");
let hudTabId = null;

async function currentTab() {
  if (HUD) {
    if (hudTabId === null) hudTabId = (await ext.runtime.sendMessage({ type: "hud-tab" }).catch(() => null))?.tabId ?? null;
    return hudTabId === null ? null : ext.tabs.get(hudTabId).catch(() => null);
  }
  const [active] = await ext.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
  return active;
}

async function refreshContext() {
  const active = await currentTab();
  let context = null;
  if (active?.url && /^https?:/.test(active.url)) {
    // Readable when the user granted access (activeTab via toolbar/menu, or optional Columbia access).
    context = { title: active.title || "", url: active.url, source: "tab" };
  } else if (active) {
    const saved = await session.get("pageContext", null);
    if (saved?.tabId === active.id) context = { ...saved, source: "popup" };
  }
  pageContext = state.settings?.pageContext === false ? null : context;
  const before = JSON.stringify(vergil);
  vergil = null;
  if (active?.url && isVergilUrl(active.url)) {
    const granted = await hasColumbiaAccess().catch(() => false);
    const report = granted ? (await session.get("vergilPages", {}))[active.id] || null : null;
    vergil = { tabId: active.id, granted, report };
  }
  if (JSON.stringify(vergil) !== before) {
    follow();
    render();
  } else renderContext();
}

/* ---------- Following vergil.columbia.edu ---------- */

/** Vergil's term matches the catalog the panel has loaded (or the page shows no term). */
const vergilTermMatches = () => !vergil?.report?.term || vergil.report.term === state.term;

function vergilResolved() {
  if (!vergil?.report || !state.data || !vergilTermMatches()) return null;
  return resolveVergilPage(vergil.report, state.data);
}

/** Opens the course expanded on Vergil, once per newly expanded course/section. */
function follow() {
  if (!state.settings?.followVergil) return;
  const focus = vergil?.report?.focus;
  if (!focus) { followKey = null; return; }
  const resolved = vergilResolved();
  if (!resolved) return; // wait for data / matching term
  const key = `${vergil.tabId}|${focus.code}|${focus.callNumber}`;
  if (key === followKey) return;
  followKey = key;
  if (resolved.focus?.course && tab === "search" && !query.trim()) {
    detailCode = resolved.focus.course.code;
    state.viewed(resolved.focus.course);
  }
}

/** Vergil's My Planner as read from the page: conflicts among its classes and with the Antivergil plan. */
function plannerBlock() {
  const entries = resolvePlanner(vergil.report, state.data);
  if (!entries.length) return [];
  const found = entries.filter((e) => e.section);
  const items = [...state.planItems(), ...found.filter((e) => !hasSection(state.plan, e.section)).map((e) => ({ section: e.section }))];
  const missing = found.filter((e) => !hasSection(state.plan, e.section));
  const rows = entries.map((e) => {
    const clashes = e.section ? [...new Set(conflictsWith(items, e.section).map((s) => s.code))] : [];
    return h("li", { class: "planner-row" },
      e.course
        ? h("button", { type: "button", class: "link-button mono", onclick: () => openCourse(e.course) }, e.course.code)
        : h("span", { class: "mono muted" }, e.vergilCode),
      h("span", { class: "muted" }, e.sectionNumber ? `§${e.sectionNumber}` : ""),
      e.section ? h("span", { class: "muted" }, meetingTime(e.section)) : h("span", { class: "muted" }, e.course ? "Section not in Antivergil" : "Not in Antivergil"),
      clashes.length ? h("span", { class: "badge badge-danger", title: `Overlaps ${clashes.join(", ")}` }, `Overlaps ${clashes[0]}${clashes.length > 1 ? ` +${clashes.length - 1}` : ""}`)
        : e.section && hasSection(state.plan, e.section) ? h("span", { class: "badge badge-accent" }, "In plan") : null);
  });
  return [
    h("div", { class: "section-head" }, h("h2", { class: "section-title" }, `My Planner on Vergil (${entries.length})`),
      missing.length ? button(`Copy ${missing.length} to Antivergil plan`, { size: "sm", variant: "ghost", icon: "plus", onClick: async () => {
        for (const e of missing) await addToPlan(state.term, e.section);
        await state.refreshLocal();
        state.emit();
        state.sync();
      } }) : null),
    h("ul", { class: "planner-list" }, rows),
  ];
}

function vergilCard({ compact = false } = {}) {
  if (!vergil) return null;
  const card = h("section", { class: "card vergil-card", "aria-label": "Vergil page" });
  const report = vergil.report;
  card.append(h("div", { class: "vergil-head" }, icon("map-pin", 14), h("span", {}, "On Vergil"),
    report?.term ? h("span", { class: "muted" }, `· ${report.term}`) : null));
  if (!vergil.granted) {
    card.append(h("p", { class: "muted" }, "Allow access to Columbia websites and this panel follows the course you open on Vergil: times, sections, conflicts with your plan."),
      h("div", { class: "actions" }, button("Allow Columbia access", { size: "sm", variant: "primary", icon: "lock", onClick: async () => {
        const ok = await requestColumbiaAccess().catch(() => false);
        if (ok) await ext.runtime.sendMessage({ type: "sync-vergil-watcher" }).catch(() => {});
        refreshContext();
      } })));
    return card;
  }
  if (!state.settings.followVergil) {
    card.append(h("p", { class: "muted" }, "Following Vergil pages is off."),
      h("div", { class: "actions" }, button("Turn on", { size: "sm", icon: "refresh-cw", onClick: async () => {
        await saveSettings({ followVergil: true });
        await ext.runtime.sendMessage({ type: "sync-vergil-watcher" }).catch(() => {});
      } })));
    return card;
  }
  if (!report) {
    card.append(h("p", { class: "muted" }, "Waiting for the Vergil page. Search for a course there and expand it; if nothing shows up, reload the Vergil tab once."));
    return card;
  }
  if (!vergilTermMatches()) {
    const known = TERMS.includes(report.term);
    card.append(notice("warn", `Vergil shows ${report.term}`, known
      ? `This panel uses ${state.term}.`
      : `Antivergil has no ${report.term} data, so these courses can't be matched.`),
    known ? h("div", { class: "actions" }, button(`Switch to ${report.term}`, { size: "sm", variant: "primary", onClick: () => saveSettings({ term: report.term }) })) : null);
    return card;
  }
  const resolved = vergilResolved();
  if (!resolved) { card.append(h("p", { class: "muted" }, "Loading course data…")); return card; }
  const focus = resolved.focus;
  if (focus) {
    const where = [focus.sectionNumber && `Section ${focus.sectionNumber}`, focus.callNumber && `call no. ${focus.callNumber}`].filter(Boolean).join(" · ");
    card.append(h("div", { class: "vergil-focus" },
      focus.course
        ? (detailCode === focus.course.code
          ? h("span", {}, h("span", { class: "row-code" }, focus.course.code), " ", titleCase(focus.course.title))
          : h("button", { type: "button", class: "chip", onclick: () => openCourse(focus.course) }, `Show ${focus.course.code}`))
        : h("span", {}, h("span", { class: "row-code" }, focus.vergilCode), h("span", { class: "muted" }, ` is not in the Antivergil ${state.term} catalog.`)),
      where ? h("span", { class: "muted" }, `Open on Vergil: ${where}`) : null));
  } else if (!compact) {
    card.append(h("p", { class: "muted" }, "Expand a course on Vergil to see it here."));
  }
  if (!compact) card.append(...plannerBlock());
  if (!compact && resolved.visible.length) {
    card.append(h("div", { class: "chips" }, resolved.visible.slice(0, 20).map((item) => item.course
      ? h("button", { type: "button", class: "chip", title: titleCase(item.course.title), onclick: () => openCourse(item.course) }, item.course.code)
      : h("button", { type: "button", class: "chip", disabled: true, title: `Not in the Antivergil ${state.term} catalog` }, item.vergilCode))));
  }
  return card;
}

function renderContext() {
  if (HUD) return; // the HUD sits on the page itself; no page-context bar
  const box = clear(document.getElementById("context"));
  if (state.settings?.pageContext === false) {
    box.append(icon("globe", 16), h("div", { class: "context-text" }, h("span", { class: "context-host" }, "Page context is off (Settings → Browser integration).")));
    return;
  }
  if (!pageContext) {
    box.append(icon("globe", 16), h("div", { class: "context-text" },
      h("span", { class: "context-title" }, "No page context"),
      h("span", { class: "context-host" }, "Click the Vergil toolbar icon on a page to share its title here.")));
    return;
  }
  const host = new URL(pageContext.url).hostname;
  const codes = state.data ? extractCodes(pageContext.title).filter((code) => search(state.data.courses, code).exact.length) : [];
  box.append(...[icon("globe", 16),
    h("div", { class: "context-text" }, h("span", { class: "context-title" }, pageContext.title || host), h("span", { class: "context-host" }, host)),
    button(null, { icon: "scan-search", size: "sm", variant: "ghost", "aria-label": "Find course codes on this page", onClick: scanPage }),
    codes.length ? h("div", { class: "chips" }, codes.slice(0, 6).map((code) => h("button", { type: "button", class: "chip", onclick: () => setQuery(code) }, code))) : null].filter(Boolean));
}

async function scanPage() {
  const [active] = await ext.tabs.query({ active: true, lastFocusedWindow: true });
  try {
    await ext.scripting.executeScript({ target: { tabId: active.id }, files: ["content/overlay.js"] });
  } catch {
    main.prepend(notice("warn", "Can't scan this page yet", "Use the toolbar icon or right-click → “Find course codes on this page” to give Vergil access to this tab."));
  }
}

/* ---------- Views ---------- */

function searchView() {
  const view = h("div", { class: "view" });
  if (detailCode && state.data?.byCode.get(detailCode)) {
    const focus = vergilResolved()?.focus;
    const highlightCall = focus?.course?.code === detailCode ? focus.callNumber : null;
    const detail = h("div", { class: "view" });
    renderDetail(detail, state, state.data.byCode.get(detailCode), { highlightCall, onBack: () => { detailCode = null; render(); } });
    view.append(...[vergilCard({ compact: true }), detail].filter(Boolean));
    return view;
  }
  const input = h("input", { type: "search", placeholder: "Search courses, e.g. QMSS 5015", autocomplete: "off", spellcheck: "false", value: query });
  const results = h("div", { class: "view" });
  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { query = input.value; draw(); }, 90);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || !state.data) return;
    const { exact, related } = search(state.data.courses, input.value);
    openCourse(exact[0] || related[0]);
  });
  const draw = () => {
    if (query.trim()) { renderResults(results, state, query, { onOpen: openCourse }); return; }
    clear(results);
    const status = dataStatus(state);
    if (status) results.append(status);
    const today = h("section", { class: "section" });
    const summary = h("section", { class: "section" });
    renderToday(today, state, { onOpen: openCourse });
    renderPlanSummary(summary, state, { onOpenPlan: () => { tab = "plan"; render(); } });
    results.append(today, summary);
  };
  view.append(...[vergilCard(), h("label", { class: "search-field" }, icon("search", 18), h("span", { class: "sr-only" }, "Search courses"), input), results].filter(Boolean));
  draw();
  queueMicrotask(() => {
    if (vergil) return; // don't pull focus away from the Vergil page
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
  return view;
}

function planView() {
  const view = h("div", { class: "view" });
  renderPlan(view, state, { onOpen: openCourse });
  return view;
}

function calendarView() {
  const view = h("div", { class: "view" });
  renderWeek(view, state);
  return view;
}

function advisorView() {
  return h("div", { class: "view" },
    notice("blocked", INTEGRATION.advisor.title, INTEGRATION.advisor.detail),
    h("div", { class: "advisor-input" },
      h("input", { type: "text", disabled: true, placeholder: "Ask about courses (needs sign-in)", "aria-label": "Advisor question (unavailable)" }),
      button("Ask", { variant: "primary", disabled: true })),
    h("p", { class: "muted", style: "margin:0;font-size:var(--text-sm)" }, "Until sign-in works, use Advisor on ", h("a", { href: SITE, target: "_blank", rel: "noopener" }, "antivergil.cc"), "."));
}

function accountView() {
  const account = h("div", { class: "view" });
  renderAccount(account);
  return h("div", { class: "view" }, account,
    h("div", { class: "actions" }, button("Settings", { icon: "settings", onClick: () => ext.runtime.openOptionsPage() })));
}

const VIEWS = { search: searchView, plan: planView, advisor: advisorView, calendar: calendarView, account: accountView };

function render() {
  if (!state.settings) return;
  for (const [i, t] of TABS.entries()) tabButtons[i].setAttribute("aria-selected", String(t.id === tab));
  clear(main).append(VIEWS[tab]());
  renderContext();
}

/* ---------- Wiring ---------- */

async function takePendingQuery() {
  const pending = await session.get("pendingQuery", null);
  if (!pending) return;
  await session.remove("pendingQuery");
  if (Date.now() - pending.at < 60000 && pending.query) setQuery(String(pending.query).slice(0, 120));
}

onStorageChange((changes, area) => {
  if (area === "session" && changes.pendingQuery?.newValue) takePendingQuery();
  if (area === "session" && (changes.pageContext || changes.vergilPages)) refreshContext();
  if (area === "local" && changes.settings) refreshContext();
});
if (!HUD) ext.tabs.onActivated.addListener(() => refreshContext());
ext.tabs.onUpdated.addListener((id, info) => { if ((info.title || info.url) && (!HUD || id === hudTabId)) refreshContext(); });

state.subscribe(() => { follow(); render(); });
await state.init();
await takePendingQuery();
await refreshContext();
