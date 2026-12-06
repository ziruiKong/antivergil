import { ext, session, onStorageChange } from "../lib/compat.js";
import { applyTheme, h, button, clear, notice } from "../lib/dom.js";
import { icon } from "../lib/icons.js";
import { State, renderResults, renderDetail, renderPlan, renderWeek, renderToday, renderPlanSummary, dataStatus } from "../shared/views.js";
import { search, extractCodes } from "../lib/search.js";
import { INTEGRATION, probeBackend, describeProbe, getSession, SITE } from "../lib/api.js";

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
let lastProbe = null;
let pageContext = null;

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

async function refreshContext() {
  const [active] = await ext.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
  let context = null;
  if (active?.url && /^https?:/.test(active.url)) {
    // Readable when the user granted access (activeTab via toolbar/menu, or optional Columbia access).
    context = { title: active.title || "", url: active.url, source: "tab" };
  } else if (active) {
    const saved = await session.get("pageContext", null);
    if (saved?.tabId === active.id) context = { ...saved, source: "popup" };
  }
  pageContext = state.settings?.pageContext === false ? null : context;
  renderContext();
}

function renderContext() {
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
  box.append(icon("globe", 16),
    h("div", { class: "context-text" }, h("span", { class: "context-title" }, pageContext.title || host), h("span", { class: "context-host" }, host)),
    button(null, { icon: "scan-search", size: "sm", variant: "ghost", "aria-label": "Find course codes on this page", onClick: scanPage }),
    codes.length ? h("div", { class: "chips" }, codes.slice(0, 6).map((code) => h("button", { type: "button", class: "chip", onclick: () => setQuery(code) }, code))) : null);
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
    renderDetail(view, state, state.data.byCode.get(detailCode), { onBack: () => { detailCode = null; render(); } });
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
  view.append(h("label", { class: "search-field" }, icon("search", 18), h("span", { class: "sr-only" }, "Search courses"), input), results);
  draw();
  queueMicrotask(() => {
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
  const view = h("div", { class: "view" });
  const probeBox = h("div", { class: "card", style: "padding:var(--space-3);display:grid;gap:var(--space-2)" });
  const drawProbe = () => {
    clear(probeBox).append(
      h("div", { class: "section-head" }, h("h2", { class: "section-title" }, "Backend connection"),
        button("Check", { size: "sm", icon: "refresh-cw", onClick: async (event) => {
          event.currentTarget.disabled = true;
          lastProbe = await probeBackend();
          drawProbe();
        } })),
      h("p", { style: "margin:0;font-size:var(--text-sm)" }, describeProbe(lastProbe)),
      h("p", { class: "muted", style: "margin:0;font-size:var(--text-xs)" }, "Sends one unauthenticated request to antivergil-schedule.netlify.app. No personal data."));
  };
  drawProbe();
  getSession().then((s) => {
    view.prepend(s
      ? notice("info", "Signed in", s.user?.email || "")
      : notice("blocked", INTEGRATION.signIn.title, INTEGRATION.signIn.detail));
  });
  view.append(
    probeBox,
    notice("info", "Membership", "Membership and points are checked by the Vergil server after sign-in. The extension never unlocks features on its own."),
    h("div", { class: "actions" },
      h("a", { class: "btn", href: SITE, target: "_blank", rel: "noopener" }, icon("external-link", 14), h("span", {}, "Open antivergil.cc")),
      button("Settings", { icon: "settings", onClick: () => ext.runtime.openOptionsPage() })));
  return view;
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
  if (area === "session" && changes.pageContext) refreshContext();
});
ext.tabs.onActivated.addListener(() => refreshContext());
ext.tabs.onUpdated.addListener((id, info) => { if (info.title || info.url) refreshContext(); });

state.subscribe(render);
await state.init();
await takePendingQuery();
await refreshContext();
