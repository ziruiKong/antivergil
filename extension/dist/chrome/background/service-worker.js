// Background service worker (MV3). Stateless: everything lives in chrome.storage.

import { ext, session, hasSidePanel, setOpenPanelOnActionClick } from "../lib/compat.js";
import { getSettings, getPlan, addToPlan, removeFromPlan } from "../lib/store.js";
import { getSession, syncTerm } from "../lib/api.js";
import { loadCourses } from "../lib/courses.js";
import { search } from "../lib/search.js";
import { titleCase } from "../lib/format.js";
import { VERGIL_MATCHES, cleanVergilReport, isVergilUrl, annotateVergil } from "../lib/vergil.js";
import { vergilIntel } from "../lib/intel.js";
import { loadEnrollmentHistory, loadReviews, loadCourseHistory } from "../lib/insights.js";

const MENU = { search: "vergil-search", scan: "vergil-scan", panel: "vergil-panel" };

async function syncContextMenus() {
  const settings = await getSettings();
  await ext.contextMenus.removeAll();
  if (!settings.contextMenus) return;
  ext.contextMenus.create({ id: MENU.search, title: "Search Vergil for “%s”", contexts: ["selection"] });
  ext.contextMenus.create({ id: MENU.scan, title: "Find course codes on this page", contexts: ["page"] });
  ext.contextMenus.create({ id: MENU.panel, title: "Open Vergil side panel", contexts: ["action"] });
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
    ? `Vergil Extension: ${conflicts} ${conflicts === 1 ? "class" : "classes"} in My Planner overlap another class`
    : "Vergil Extension: active on this Vergil page";
  ext.action.setBadgeText({ tabId, text }).catch(() => {});
  ext.action.setBadgeBackgroundColor({ tabId, color: conflicts ? "#B54A4A" : "#6588B5" }).catch(() => {});
  ext.action.setBadgeTextColor?.({ tabId, color: "#FFFFFF" })?.catch?.(() => {});
  ext.action.setTitle({ tabId, title }).catch(() => {});
}

function clearVergilBadge(tabId) {
  ext.action.setBadgeText({ tabId, text: "" }).catch(() => {});
  ext.action.setTitle({ tabId, title: "Vergil" }).catch(() => {});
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

ext.permissions.onAdded.addListener(() => syncVergilWatcher());
ext.permissions.onRemoved.addListener(() => syncVergilWatcher());
ext.tabs.onRemoved.addListener((tabId) => saveVergilReport(tabId, null));
ext.tabs.onUpdated.addListener((tabId, info) => {
  if (info.url && !isVergilUrl(info.url)) { saveVergilReport(tabId, null); clearVergilBadge(tabId); }
});

ext.runtime.onInstalled.addListener(() => { syncContextMenus(); applyActionBehavior(); syncVergilWatcher(); });
ext.runtime.onStartup.addListener(() => { syncContextMenus(); applyActionBehavior(); syncVergilWatcher(); });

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
    syncVergilWatcher().then(() => sendResponse({ ok: true }), (error) => sendResponse({ error: error.message }));
    return true;
  }
  if (message?.type === "sync-context-menus") {
    syncContextMenus().then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});
