import { ext, openSidePanel, session, activeTab } from "../lib/compat.js";
import { applyTheme, button, clear } from "../lib/dom.js";
import { icon } from "../lib/icons.js";
import { State, renderResults, renderDetail, renderPlanSummary, renderToday, renderBriefList, dataStatus } from "../shared/views.js";
import { search } from "../lib/search.js";

const $ = (id) => document.getElementById(id);
const state = new State();
let windowId;
let tabId;
let view = { name: "home" };

applyTheme();
$("search-icon").append(icon("search", 18));

const openPanel = (query) => {
  // Called directly from a click so the browser sees a user gesture.
  if (query) session.set("pendingQuery", { query, at: Date.now() });
  openSidePanel({ windowId }).then(() => window.close());
};

$("top-actions").append(
  button(null, { icon: "scan-search", variant: "ghost", "aria-label": "Find course codes on this page", onClick: scanPage }),
  button(null, { icon: "panel-right", variant: "ghost", "aria-label": "Open side panel", onClick: () => openPanel($("q").value.trim()) }),
  button(null, { icon: "settings", variant: "ghost", "aria-label": "Settings", onClick: () => ext.runtime.openOptionsPage() }),
);

async function scanPage() {
  if (tabId === undefined) return;
  try {
    await ext.scripting.executeScript({ target: { tabId }, files: ["content/overlay.js"] });
    window.close();
  } catch (error) {
    const box = $("status");
    clear(box).append(dataStatusMessage(`This page can't be scanned (${error.message}). Browser pages and the web store are off limits to extensions.`));
  }
}

function dataStatusMessage(text) {
  const el = document.createElement("div");
  el.className = "notice notice-warn";
  el.append(icon("triangle-alert", 16), Object.assign(document.createElement("div"), { textContent: text }));
  return el;
}

function openCourse(course) {
  if (!course) return;
  state.viewed(course);
  view = { name: "detail", code: course.code, from: view.name === "detail" ? view.from : view.name };
  render();
}

function render() {
  const query = $("q").value.trim();
  $("term").textContent = state.term;
  $("results").hidden = view.name !== "results";
  $("detail").hidden = view.name !== "detail";
  $("home").hidden = view.name !== "home";
  if (view.name === "results") renderResults($("results"), state, query, { onOpen: openCourse, compact: true });
  if (view.name === "detail") {
    const course = state.data?.byCode.get(view.code);
    if (!course) { view = { name: query ? "results" : "home" }; render(); return; }
    renderDetail($("detail"), state, course, {
      compact: true,
      onBack: () => { view = { name: view.from || "home" }; render(); },
    });
  }
  if (view.name === "home") {
    clear($("status"));
    const status = dataStatus(state);
    if (status) $("status").append(status);
    renderToday($("today"), state, { onOpen: openCourse });
    renderPlanSummary($("plan"), state, { onOpenPlan: () => openPanel("") });
    renderBriefList($("recent"), "Recently viewed", "history", state.recent, state, { onOpen: openCourse, emptyText: "Courses you open appear here." });
    renderBriefList($("favorites"), "Favorites", "star", state.favorites, state, { onOpen: openCourse, emptyText: "Star a course to keep it here." });
  }
}

let timer;
$("q").addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    view = { name: $("q").value.trim() ? "results" : "home" };
    render();
  }, 90);
});
$("q").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !state.data) return;
  const { exact, related } = search(state.data.courses, $("q").value);
  const first = exact[0] || related[0];
  if (first) openCourse(first);
});

state.subscribe(render);
// The popup was opened by a toolbar click, so activeTab lets us read this tab's title and URL.
const tab = await activeTab().catch(() => null);
if (tab) { tabId = tab.id; windowId = tab.windowId; }
await state.init();
render();
if (tab && state.settings.pageContext && /^https?:/.test(tab.url || "")) {
  session.set("pageContext", { tabId: tab.id, title: tab.title || "", url: tab.url, at: Date.now() });
}
