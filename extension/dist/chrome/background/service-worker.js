// Background service worker (MV3). Stateless: everything lives in chrome.storage.

import { ext, session, hasSidePanel, setOpenPanelOnActionClick } from "../lib/compat.js";
import { getSettings } from "../lib/store.js";
import { loadCourses } from "../lib/courses.js";
import { search } from "../lib/search.js";
import { titleCase } from "../lib/format.js";
import { VERGIL_MATCHES, cleanVergilReport, isVergilUrl } from "../lib/vergil.js";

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

ext.permissions.onAdded.addListener(() => syncVergilWatcher());
ext.permissions.onRemoved.addListener(() => syncVergilWatcher());
ext.tabs.onRemoved.addListener((tabId) => saveVergilReport(tabId, null));
ext.tabs.onUpdated.addListener((tabId, info) => {
  if (info.url && !isVergilUrl(info.url)) saveVergilReport(tabId, null);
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
  if (message?.type === "vergil-page" && sender.tab?.id !== undefined && isVergilUrl(sender.tab.url || sender.url)) {
    const report = cleanVergilReport(message.report);
    saveVergilReport(sender.tab.id, report).then(() => sendResponse({ ok: true }));
    return true;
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
