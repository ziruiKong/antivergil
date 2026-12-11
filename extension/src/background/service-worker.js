// Background service worker (MV3). Stateless: everything lives in chrome.storage.

import { ext, session, hasSidePanel, setOpenPanelOnActionClick } from "../lib/compat.js";
import { getSettings, getPlan, addToPlan, removeFromPlan } from "../lib/store.js";
import { getSession, syncTerm } from "../lib/api.js";
import { loadCourses } from "../lib/courses.js";
import { search } from "../lib/search.js";
import { titleCase } from "../lib/format.js";
import { VERGIL_MATCHES, cleanVergilReport, isVergilUrl, annotateVergil } from "../lib/vergil.js";
import { vergilIntel } from "../lib/intel.js";
import { cleanSitePlan, missingFromPlanner, plannerSearchUrl, catalogToVergil, sectionOf } from "../lib/planner-sync.js";
import { loadEnrollmentHistory, loadReviews, loadCourseHistory } from "../lib/insights.js";
import { fetchSeatAlerts } from "../lib/api.js";
import { ALARM as SEAT_ALARM, POLL_MINUTES, cleanFeed, alertsToShow, notificationFor } from "../lib/seat-alerts.js";

const MENU = { search: "vergil-search", scan: "vergil-scan", panel: "vergil-panel" };

async function syncContextMenus() {
  const settings = await getSettings();
  await ext.contextMenus.removeAll();
  if (!settings.contextMenus) return;
  ext.contextMenus.create({ id: MENU.search, title: "Search Antivergil for “%s”", contexts: ["selection"] });
  ext.contextMenus.create({ id: MENU.scan, title: "Find course codes on this page", contexts: ["page"] });
  ext.contextMenus.create({ id: MENU.panel, title: "Open Antivergil side panel", contexts: ["action"] });
}

async function applyActionBehavior() {
  const settings = await getSettings();
  await setOpenPanelOnActionClick(settings.openPanelOnActionClick).catch(() => {});
}

/* ---------- Vergil (vergil.columbia.edu) page following ---------- */

const WATCH_ID = "vergil-watch";

/** Registers the Vergil watcher only while Columbia access is granted and "Follow Vergil" is on. */
async function syncVergilWatcher() {
  const settings = await getSettings();
  const granted = await ext.permissions.contains({ origins: VERGIL_MATCHES }).catch(() => false);
  const registered = (await ext.scripting.getRegisteredContentScripts({ ids: [WATCH_ID] }).catch(() => [])).length > 0;
  const want = granted && settings.followVergil;
  if (want && !registered) {
    await ext.scripting.registerContentScripts([{
      id: WATCH_ID, matches: VERGIL_MATCHES, js: ["content/vergil-watch.js"], runAt: "document_idle", persistAcrossSessions: true,
    }]);
    // Start on Vergil tabs that are already open.
    for (const tab of await ext.tabs.query({ url: VERGIL_MATCHES })) {
      ext.scripting.executeScript({ target: { tabId: tab.id }, files: ["content/vergil-watch.js"] }).catch(() => {});
    }
  } else if (!want && registered) {
    await ext.scripting.unregisterContentScripts({ ids: [WATCH_ID] });
  }
  if (!want) await session.remove("vergilPages");
}

/* ---------- antivergil.cc plan → Vergil's My Planner ---------- */

const SITE_ID = "site-plan";
const SITE_MATCHES = ["https://antivergil.cc/*"];

/** Reads the plan on antivergil.cc tabs while "Use my plan from antivergil.cc" is on. */
async function syncSiteWatcher() {
  const settings = await getSettings();
  const registered = (await ext.scripting.getRegisteredContentScripts({ ids: [SITE_ID] }).catch(() => [])).length > 0;
  if (settings.sitePlan && !registered) {
    await ext.scripting.registerContentScripts([{
      id: SITE_ID, matches: SITE_MATCHES, js: ["content/site-plan.js"], runAt: "document_idle", persistAcrossSessions: true,
    }]);
    for (const tab of await ext.tabs.query({ url: SITE_MATCHES })) {
      ext.scripting.executeScript({ target: { tabId: tab.id }, files: ["content/site-plan.js"] }).catch(() => {});
    }
  } else if (!settings.sitePlan && registered) {
    await ext.scripting.unregisterContentScripts({ ids: [SITE_ID] });
  }
  if (!settings.sitePlan) await ext.storage.local.remove("sitePlan");
}

async function saveSitePlan(plan) {
  const value = { signedIn: plan?.signedIn === true, schedules: cleanSitePlan(plan?.schedules), planner: cleanSitePlan(plan?.planner), at: Date.now() };
  await ext.storage.local.set({ sitePlan: value });
  return value;
}

/** Plan courses (antivergil.cc + this extension) that the Vergil page's My Planner does not have yet. */
async function plannerOffer(report) {
  const settings = await getSettings();
  if (!settings.plannerSync || !report?.term || !report.plannerShown) return null;
  const site = settings.sitePlan ? (await ext.storage.local.get("sitePlan")).sitePlan || null : null;
  const fromSite = site?.schedules?.[report.term] || [];
  const fromSemesters = site?.planner?.[report.term] || []; // Planner semesters on antivergil.cc
  const fromExtension = (await getPlan(report.term)).sections;
  const items = missingFromPlanner(report.planner, fromSite, fromSemesters, fromExtension)
    .map((item) => ({ ...item, url: plannerSearchUrl(item, report.term) }))
    .filter((item) => item.url);
  return { term: report.term, items, siteSeen: Boolean(site), siteSignedIn: Boolean(site?.signedIn) };
}

// One run per tab, kept in memory-only session storage: { term, items, index, results: [{ ok, error }] }.
async function plannerRuns() { return session.get("plannerRuns", {}); }
async function setPlannerRun(tabId, run) {
  const runs = await plannerRuns();
  if (run) runs[tabId] = run; else delete runs[tabId];
  await session.set("plannerRuns", runs);
  return run;
}
function cleanRunItems(items) {
  return (Array.isArray(items) ? items : []).slice(0, 30).map((item) => {
    const vergilCode = catalogToVergil(item?.code);
    const section = sectionOf(item?.classId);
    return vergilCode === item?.vergilCode && section === item?.section ? { code: item.code, vergilCode, section, classId: item.classId } : null;
  }).filter(Boolean);
}

async function saveVergilReport(tabId, report) {
  const pages = await session.get("vergilPages", {});
  if (report) pages[tabId] = { ...report, at: Date.now() };
  else delete pages[tabId];
  await session.set("vergilPages", pages);
}

/** Hints for the Vergil page, or null when they are off or the catalog can't be loaded. */
async function vergilHints(report) {
  const settings = await getSettings();
  if (!report || !settings.vergilHints) return null;
  const data = await loadCourses(settings.term).catch(() => null);
  if (!data) return null;
  return annotateVergil(report, data, await getPlan(settings.term));
}

/**
 * Seats, trend, CULPA and past offerings for what is on the Vergil page. Each public file is
 * optional: if one fails to load, its readouts are left out.
 */
async function vergilReadouts(report) {
  const settings = await getSettings();
  if (!report || !settings.vergilHints) return null;
  if (report.term && report.term !== settings.term) return null;
  const data = await loadCourses(settings.term).catch(() => null);
  if (!data) return null;
  const [enrollment, reviews, history] = await Promise.all([
    loadEnrollmentHistory(settings.term).catch(() => null),
    loadReviews().catch(() => null),
    loadCourseHistory().catch(() => null),
  ]);
  return vergilIntel(report, data, { enrollment, reviews, history });
}

/**
 * Toolbar badge on Vergil tabs, so it is obvious the extension is active there:
 * a red count of My Planner classes that overlap something, otherwise "ON".
 */
function setVergilBadge(tabId, hints) {
  const conflicts = hints && !hints.mismatch
    ? Object.values(hints.planner || {}).filter((p) => p.clashes?.length).length
    : 0;
  const text = conflicts ? String(Math.min(conflicts, 99)) : "ON";
  const title = conflicts
    ? `Antivergil: ${conflicts} ${conflicts === 1 ? "class" : "classes"} in My Planner overlap another class`
    : "Antivergil: active on this Vergil page";
  ext.action.setBadgeText({ tabId, text }).catch(() => {});
  ext.action.setBadgeBackgroundColor({ tabId, color: conflicts ? "#B54A4A" : "#6588B5" }).catch(() => {});
  ext.action.setBadgeTextColor?.({ tabId, color: "#FFFFFF" })?.catch?.(() => {});
  ext.action.setTitle({ tabId, title }).catch(() => {});
}

function clearVergilBadge(tabId) {
  ext.action.setBadgeText({ tabId, text: "" }).catch(() => {});
  ext.action.setTitle({ tabId, title: "Antivergil" }).catch(() => {});
}

/** "+ Antivergil plan" on a Vergil section row. Adds to the personal plan only, never registers. */
async function planFromVergil(callNumber, add) {
  const settings = await getSettings();
  const data = await loadCourses(settings.term);
  const section = data.sections.find((s) => s.callNumber === callNumber);
  if (!section) return { ok: false, error: "Not in Antivergil" };
  if (add) await addToPlan(settings.term, section);
  else await removeFromPlan(settings.term, section);
  if (await getSession()) syncTerm(settings.term).catch(() => {}); // status is stored by syncTerm
  return { ok: true };
}

/* ---------- seat alerts from antivergil.cc ---------- */

const canNotify = () => ext.permissions.contains({ permissions: ["notifications"] }).catch(() => false);

/** The poll alarm exists only while the setting is on and notifications are allowed. */
async function syncSeatAlarm() {
  const settings = await getSettings();
  const want = settings.seatAlerts && await canNotify();
  const existing = await ext.alarms.get(SEAT_ALARM).catch(() => null);
  if (want && !existing) ext.alarms.create(SEAT_ALARM, { delayInMinutes: 1, periodInMinutes: POLL_MINUTES });
  if (!want && existing) await ext.alarms.clear(SEAT_ALARM);
  if (!want) await ext.storage.local.remove("seatAlertsLastId");
  return want;
}

async function pollSeatAlerts() {
  if (!(await syncSeatAlarm())) return { shown: 0 };
  const { seatAlertsLastId: lastId = null } = await ext.storage.local.get("seatAlertsLastId");
  const data = await fetchSeatAlerts(lastId ?? 0).catch(() => null);
  if (!data) return { shown: 0, signedOut: !(await getSession()) };
  const { show, lastId: next } = alertsToShow(cleanFeed(data), lastId);
  const urls = await session.get("seatAlertUrls", {});
  for (const alert of show) {
    const id = `seat:${alert.id}`;
    urls[id] = alert.url;
    await ext.notifications.create(id, notificationFor(alert)).catch(() => {});
  }
  await session.set("seatAlertUrls", urls);
  await ext.storage.local.set({ seatAlertsLastId: next });
  return { shown: show.length };
}

ext.alarms.onAlarm.addListener((alarm) => { if (alarm.name === SEAT_ALARM) pollSeatAlerts(); });
ext.notifications?.onClicked?.addListener(async (id) => {
  if (!id.startsWith("seat:")) return;
  const urls = await session.get("seatAlertUrls", {});
  ext.tabs.create({ url: urls[id] || "https://antivergil.cc/" });
  ext.notifications.clear(id);
});

ext.permissions.onAdded.addListener(() => { syncVergilWatcher(); syncSeatAlarm(); });
ext.permissions.onRemoved.addListener(() => { syncVergilWatcher(); syncSeatAlarm(); });
ext.tabs.onRemoved.addListener((tabId) => { saveVergilReport(tabId, null); setPlannerRun(tabId, null); });
ext.tabs.onUpdated.addListener((tabId, info) => {
  if (info.url && !isVergilUrl(info.url)) { saveVergilReport(tabId, null); clearVergilBadge(tabId); }
});

ext.runtime.onInstalled.addListener(() => { syncContextMenus(); applyActionBehavior(); syncVergilWatcher(); syncSiteWatcher(); syncSeatAlarm(); });
ext.runtime.onStartup.addListener(() => { syncContextMenus(); applyActionBehavior(); syncVergilWatcher(); syncSiteWatcher(); syncSeatAlarm(); });

function openPanelFromGesture(tab) {
  // sidePanel.open must be called synchronously inside the user gesture, before any await.
  if (hasSidePanel() && tab?.windowId !== undefined) {
    return ext.sidePanel.open({ windowId: tab.windowId }).then(() => true, () => false);
  }
  return ext.tabs.create({ url: ext.runtime.getURL("sidepanel/sidepanel.html") }).then(() => true);
}

function rememberTab(tab) {
  if (tab?.url && /^https?:/.test(tab.url)) {
    return session.set("pageContext", { tabId: tab.id, title: tab.title || "", url: tab.url, at: Date.now() });
  }
  return Promise.resolve();
}

ext.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU.search) {
    const opened = openPanelFromGesture(tab);
    const query = String(info.selectionText || "").replace(/\s+/g, " ").trim().slice(0, 120);
    session.set("pendingQuery", { query, at: Date.now() });
    rememberTab(tab);
    return opened;
  }
  if (info.menuItemId === MENU.panel) {
    openPanelFromGesture(tab);
    rememberTab(tab);
    return undefined;
  }
  if (info.menuItemId === MENU.scan && tab?.id !== undefined) {
    rememberTab(tab);
    // activeTab was granted by this menu click.
    return ext.scripting.executeScript({ target: { tabId: tab.id }, files: ["content/overlay.js"] }).catch(() => {});
  }
  return undefined;
});

async function matchCodes(codes) {
  const settings = await getSettings();
  const data = await loadCourses(settings.term);
  const out = [];
  const seen = new Set();
  for (const code of codes.slice(0, 60)) {
    for (const course of search(data.courses, code).exact.slice(0, 3)) {
      if (seen.has(course.code)) continue;
      seen.add(course.code);
      out.push({ code: course.code, found: code, title: titleCase(course.title), sections: course.sections.length });
    }
  }
  return { term: settings.term, matches: out };
}

ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== ext.runtime.id) return false;
  if (message?.type === "match-codes" && Array.isArray(message.codes)) {
    matchCodes(message.codes.map(String)).then(sendResponse, (error) => sendResponse({ error: error.message }));
    return true;
  }
  if (message?.type === "open-side-panel") {
    const tab = sender.tab;
    const opened = hasSidePanel() && tab
      ? ext.sidePanel.open({ tabId: tab.id }).then(() => true, () => false)
      : Promise.resolve(false);
    session.set("pendingQuery", { query: String(message.query || "").slice(0, 120), at: Date.now() });
    rememberTab(tab);
    opened.then((ok) => sendResponse({ opened: ok }));
    return true;
  }
  const fromVergil = sender.tab?.id !== undefined && isVergilUrl(sender.tab.url || sender.url);
  if (message?.type === "vergil-page" && fromVergil) {
    const report = cleanVergilReport(message.report);
    const tabId = sender.tab.id;
    saveVergilReport(tabId, report)
      .then(() => vergilHints(report))
      .then((hints) => { setVergilBadge(tabId, hints); sendResponse({ ok: true, hints }); },
        () => { setVergilBadge(tabId, null); sendResponse({ ok: true, hints: null }); });
    return true;
  }
  if (message?.type === "site-plan" && sender.tab && /^https:\/\/antivergil\.cc\//.test(sender.tab.url || sender.url || "")) {
    getSettings().then((s) => (s.sitePlan ? saveSitePlan(message.plan) : null)).then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  if (message?.type === "planner-offer" && fromVergil) {
    plannerOffer(cleanVergilReport(message.report)).then((offer) => sendResponse({ ok: true, offer }), () => sendResponse({ ok: true, offer: null }));
    return true;
  }
  if (message?.type === "planner-sync-start" && fromVergil) {
    const term = /^\d{4}-(Spring|Summer|Fall)$/.test(message.term || "") ? message.term : null;
    const items = cleanRunItems(message.items).map((item) => ({ ...item, url: plannerSearchUrl(item, term) }));
    const run = term && items.length ? { term, items, index: 0, results: [] } : null;
    setPlannerRun(sender.tab.id, run).then((r) => sendResponse({ ok: Boolean(r), run: r }));
    return true;
  }
  if (message?.type === "planner-sync-state" && fromVergil) {
    plannerRuns().then((runs) => sendResponse({ run: runs[sender.tab.id] || null }));
    return true;
  }
  if (message?.type === "planner-sync-step" && fromVergil) {
    plannerRuns().then(async (runs) => {
      const run = runs[sender.tab.id];
      if (!run || run.index >= run.items.length) return sendResponse({ run: run || null });
      run.results.push({ ok: message.ok === true, error: message.ok ? null : String(message.error || "Failed").slice(0, 160) });
      run.index += 1;
      sendResponse({ run: await setPlannerRun(sender.tab.id, run) });
    });
    return true;
  }
  if (message?.type === "planner-sync-stop" && fromVergil) {
    plannerRuns().then(async (runs) => {
      const run = runs[sender.tab.id];
      if (run && message.clear) await setPlannerRun(sender.tab.id, null);
      else if (run) { run.items = run.items.slice(0, run.index); await setPlannerRun(sender.tab.id, run); }
      sendResponse({ run: message.clear ? null : run || null });
    });
    return true;
  }
  if (message?.type === "vergil-intel" && fromVergil) {
    vergilReadouts(cleanVergilReport(message.report)).then((intel) => sendResponse({ ok: true, intel }), () => sendResponse({ ok: true, intel: null }));
    return true;
  }
  if (message?.type === "vergil-plan" && fromVergil && /^\d{5}$/.test(message.callNumber || "")) {
    planFromVergil(message.callNumber, Boolean(message.add)).then(sendResponse, (error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === "hud-tab") {
    // Asked by hud/hud.html framed inside a Vergil tab: which tab am I in?
    sendResponse({ tabId: fromVergil ? sender.tab.id : null });
    return false;
  }
  if (message?.type === "sync-vergil-watcher") {
    Promise.all([syncVergilWatcher(), syncSiteWatcher()]).then(() => sendResponse({ ok: true }), (error) => sendResponse({ error: error.message }));
    return true;
  }
  if (message?.type === "seat-alerts-sync") {
    syncSeatAlarm().then((on) => (on && message.poll ? pollSeatAlerts() : null)).then(() => sendResponse({ ok: true }), (error) => sendResponse({ error: error.message }));
    return true;
  }
  if (message?.type === "sync-context-menus") {
    syncContextMenus().then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});
