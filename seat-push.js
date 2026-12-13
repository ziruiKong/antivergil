/* Seat alerts as browser push (alerts-sw.js, netlify/functions/lib/web-push.mjs).
   Shared by the site (app.js) and the phone view (today.js). Needs schedule-cloud.js. */
(() => {
  const seatPush = {
    supported: () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && window.isSecureContext,
    async registration() {
      return navigator.serviceWorker.register("/alerts-sw.js", { scope: "/" });
    },
    async current() {
      if (!seatPush.supported()) return null;
      const registration = await navigator.serviceWorker.getRegistration("/");
      return registration?.pushManager ? registration.pushManager.getSubscription() : null;
    },
    keyBytes(key) {
      const raw = atob(String(key).replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(key.length / 4) * 4, "="));
      return Uint8Array.from(raw, (char) => char.charCodeAt(0));
    },
    label() {
      const ua = navigator.userAgent;
      const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
      const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? (/iPhone|iPad/.test(ua) ? "iOS" : "macOS") : /Android/.test(ua) ? "Android" : /Linux/.test(ua) ? "Linux" : "";
      return [browser, os].filter(Boolean).join(" on ");
    },
    async enable(user, pushKey) {
      if (!seatPush.supported()) throw new Error("This browser can't show push notifications.");
      if (!pushKey) throw new Error("Browser notifications are not set up on the server yet.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error(permission === "denied"
        ? `Notifications are blocked for ${location.hostname}. Allow them in the browser's site settings, then try again.`
        : "Notifications were not allowed.");
      const registration = await seatPush.registration();
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      const key = seatPush.keyBytes(pushKey);
      const sameKey = subscription?.options?.applicationServerKey
        && new Uint8Array(subscription.options.applicationServerKey).every((byte, i) => byte === key[i]);
      if (subscription && !sameKey) { await subscription.unsubscribe().catch(() => {}); subscription = null; }
      subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await window.AntivergilScheduleCloud.courseAlerts(user, { channel: "push", subscription: subscription.toJSON(), label: seatPush.label() });
      return subscription.endpoint;
    },
    async disable(user) {
      const subscription = await seatPush.current();
      if (!subscription) return;
      await window.AntivergilScheduleCloud.courseAlerts(user, { channel: "push", enabled: false, endpoint: subscription.endpoint }).catch(() => {});
      await subscription.unsubscribe().catch(() => {});
    },
  };
  window.AntivergilSeatPush = seatPush;
})();
