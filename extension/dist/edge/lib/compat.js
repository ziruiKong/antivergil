// Browser compatibility layer: one code path for Chrome and Edge (both Chromium, MV3).
// Everything that differs or may be missing is feature-detected here, never sniffed elsewhere.

export const ext = globalThis.chrome;

export function browserName() {
  const brands = globalThis.navigator?.userAgentData?.brands || [];
  if (brands.some((b) => /Edge/i.test(b.brand)) || /\bEdg\//.test(globalThis.navigator?.userAgent || "")) return "edge";
  return "chrome";
}

export const hasSidePanel = () => Boolean(ext?.sidePanel?.open);

/** Opens the native side panel; falls back to a tab when the API is missing or refuses. */
export async function openSidePanel({ windowId, tabId } = {}) {
  if (hasSidePanel()) {
    try {
      if (windowId === undefined && tabId === undefined) {
        const win = await ext.windows.getCurrent();
        windowId = win.id;
      }
      await ext.sidePanel.open(tabId !== undefined ? { tabId } : { windowId });
      return "panel";
    } catch {
      // Needs a user gesture; fall through to a tab.
    }
  }
  await ext.tabs.create({ url: ext.runtime.getURL("sidepanel/sidepanel.html") });
  return "tab";
}

export async function setOpenPanelOnActionClick(enabled) {
  if (!ext?.sidePanel?.setPanelBehavior) return false;
  await ext.sidePanel.setPanelBehavior({ openPanelOnActionClick: Boolean(enabled) });
  return true;
}

export const local = {
  async get(key, fallback) {
    const result = await ext.storage.local.get(key);
    return result[key] ?? fallback;
  },
  set(key, value) { return ext.storage.local.set({ [key]: value }); },
  remove(keys) { return ext.storage.local.remove(keys); },
};

// storage.session is memory-only and cleared when the browser closes.
export const session = {
  async get(key, fallback) {
    if (!ext?.storage?.session) return fallback;
    const result = await ext.storage.session.get(key);
    return result[key] ?? fallback;
  },
  set(key, value) { return ext?.storage?.session ? ext.storage.session.set({ [key]: value }) : Promise.resolve(); },
  remove(key) { return ext?.storage?.session ? ext.storage.session.remove(key) : Promise.resolve(); },
};

export function onStorageChange(listener) {
  ext.storage.onChanged.addListener(listener);
  return () => ext.storage.onChanged.removeListener(listener);
}

export async function activeTab() {
  const [tab] = await ext.tabs.query({ active: true, lastFocusedWindow: true });
  return tab || null;
}

export const COLUMBIA_ORIGINS = ["https://*.columbia.edu/*"];

export function hasColumbiaAccess() {
  return ext.permissions.contains({ origins: COLUMBIA_ORIGINS });
}
export function requestColumbiaAccess() {
  return ext.permissions.request({ origins: COLUMBIA_ORIGINS });
}
export function removeColumbiaAccess() {
  return ext.permissions.remove({ origins: COLUMBIA_ORIGINS });
}
