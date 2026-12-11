/* Antivergil seat alerts: shows browser push notifications. No fetch handler and no caching:
   this worker never sits between the page and the network. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const SAFE_URL = /^https:\/\/antivergil\.cc\//;

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Seat alert", body: event.data?.text?.() || "" }; }
  const title = String(data.title || "Seat alert").slice(0, 120);
  const url = SAFE_URL.test(String(data.url || "")) ? data.url : "/";
  event.waitUntil(self.registration.showNotification(title, {
    body: String(data.body || "").slice(0, 240),
    tag: String(data.tag || "seat-alert").slice(0, 80),
    renotify: true,
    icon: "/assets/favicon.png",
    badge: "/assets/favicon.png",
    data: { url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const same = windows.find((client) => client.url === target.href);
    if (same) return same.focus();
    const any = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (any && "navigate" in any) {
      await any.navigate(target.href).catch(() => null);
      return any.focus();
    }
    return self.clients.openWindow(target.href);
  })());
});

// The page can ask for a sample notification (used by "Send a test").
self.addEventListener("message", (event) => {
  if (event.data?.type !== "seat-alert-preview") return;
  event.waitUntil?.(self.registration.showNotification("Seats reopened · COMS W4111", {
    body: "Introduction to Databases · 118/120 → 119/120",
    tag: "seat-preview",
    icon: "/assets/favicon.png",
    data: { url: "/" },
  }));
});
