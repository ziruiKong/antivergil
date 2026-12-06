// DEV ONLY — never shipped (dist/ is built from src/ only).
// Minimal in-page stand-in for the chrome.* APIs so the extension's pages can be
// looked at in a normal browser tab via scripts/preview.mjs. It is not a test of the
// real extension runtime; load dist/chrome unpacked for that.
(() => {
  const listeners = new Set();
  const area = (name) => {
    const key = `__vergil_dev_${name}`;
    const read = () => JSON.parse(localStorage.getItem(key) || "{}");
    const write = (data) => localStorage.setItem(key, JSON.stringify(data));
    const emit = (changes) => { for (const fn of listeners) fn(changes, name); };
    return {
      async get(keys) {
        const data = read();
        if (keys === null || keys === undefined) return data;
        const list = Array.isArray(keys) ? keys : [keys];
        return Object.fromEntries(list.filter((k) => k in data).map((k) => [k, data[k]]));
      },
      async set(obj) {
        const data = read();
        const changes = {};
        for (const [k, v] of Object.entries(obj)) { changes[k] = { oldValue: data[k], newValue: v }; data[k] = v; }
        try { write(data); } catch { /* localStorage quota in dev; ignore */ }
        emit(changes);
      },
      async remove(keys) {
        const data = read();
        const changes = {};
        for (const k of [].concat(keys)) { changes[k] = { oldValue: data[k] }; delete data[k]; }
        write(data);
        emit(changes);
      },
    };
  };
  const event = () => ({ addListener() {}, removeListener() {} });
  const params = new URLSearchParams(location.search);
  const tab = { id: 1, windowId: 1, title: params.get("tabTitle") || "COMS W4111 Introduction to Databases – Columbia University", url: params.get("tabUrl") || "https://www.cs.columbia.edu/courses/" };
  window.chrome = {
    runtime: {
      id: "dev",
      getURL: (p) => new URL(`/${p}`, location.origin).href,
      getManifest: () => ({ version: "0.1.0-dev" }),
      openOptionsPage: () => window.open("/options/options.html", "_blank"),
      sendMessage: async (message) => (message?.type === "hud-tab" ? { tabId: tab.id } : {}),
      onMessage: event(), onInstalled: event(), onStartup: event(),
    },
    storage: {
      local: area("local"),
      session: area("session"),
      onChanged: { addListener: (fn) => listeners.add(fn), removeListener: (fn) => listeners.delete(fn) },
    },
    tabs: { query: async () => [tab], create: async ({ url }) => window.open(url, "_blank"), get: async () => tab, onActivated: event(), onUpdated: event() },
    windows: { getCurrent: async () => ({ id: 1 }) },
    sidePanel: { open: async () => { location.href = "/sidepanel/sidepanel.html"; }, setPanelBehavior: async () => {} },
    scripting: { executeScript: async () => { throw new Error("not available in dev preview"); } },
    // ?granted=1 pretends the optional Columbia access was granted.
    permissions: { contains: async () => params.get("granted") === "1", request: async () => false, remove: async () => true },
  };
})();
