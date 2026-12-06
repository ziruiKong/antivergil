// Background service worker (MV3). Stateless: everything lives in chrome.storage.

import { ext, session, hasSidePanel, setOpenPanelOnActionClick } from "../lib/compat.js";
import { getSettings } from "../lib/store.js";
import { loadCourses } from "../lib/courses.js";
import { search } from "../lib/search.js";
import { titleCase } from "../lib/format.js";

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

ext.runtime.onInstalled.addListener(() => { syncContextMenus(); applyActionBehavior(); });
ext.runtime.onStartup.addListener(() => { syncContextMenus(); applyActionBehavior(); });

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
  if (message?.type === "sync-context-menus") {
    syncContextMenus().then(() => sendResponse({ ok: true }));
    return true;
  }
  return false;
});
