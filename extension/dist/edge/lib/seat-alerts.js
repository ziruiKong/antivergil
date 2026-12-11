// Seat alerts in the extension: the same alerts antivergil.cc sends by email and browser push,
// read from GET /api/schedule?alerts&feed with the linked account's token and shown with
// chrome.notifications. Polled every 15 minutes (the server checks enrollment hourly).
// The "notifications" permission is optional and asked for only when the user turns this on.

export const ALARM = "seat-alerts";
export const POLL_MINUTES = 15;
const SAFE_URL = /^https:\/\/antivergil\.cc\/[^\s]*$/;
const TERM = /^\d{4}-(Spring|Summer|Fall)$/;

/** Keeps well-formed feed entries only; anything else from the network is dropped. */
export function cleanFeed(data) {
  const list = Array.isArray(data?.alerts) ? data.alerts : [];
  return list.slice(0, 20).map((alert) => {
    const id = Number(alert?.id);
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    return {
      id,
      title: String(alert.title || "Seat alert").slice(0, 120),
      body: String(alert.body || "").slice(0, 240),
      url: SAFE_URL.test(String(alert.url || "")) ? String(alert.url) : "https://antivergil.cc/",
      term: TERM.test(String(alert.term || "")) ? alert.term : "",
      callNumber: /^\d{4,6}$/.test(String(alert.callNumber || "")) ? String(alert.callNumber) : "",
      at: Number.isFinite(Date.parse(alert.at)) ? alert.at : null,
    };
  }).filter(Boolean).sort((a, b) => a.id - b.id);
}

/**
 * Which alerts to show now. On the first poll (lastId null) only alerts from the last 30 minutes
 * are shown, so turning the feature on does not replay a day of old alerts.
 * @returns {{ show: object[], lastId: number }}
 */
export function alertsToShow(alerts, lastId, now = Date.now()) {
  const fresh = lastId == null
    ? alerts.filter((alert) => alert.at && now - Date.parse(alert.at) <= 30 * 60 * 1000)
    : alerts.filter((alert) => alert.id > lastId);
  const newest = alerts.reduce((max, alert) => Math.max(max, alert.id), lastId ?? 0);
  return { show: fresh.slice(-5), lastId: newest };
}

/** chrome.notifications options for one alert. */
export function notificationFor(alert) {
  return {
    type: "basic",
    iconUrl: "icons/icon-128.png",
    title: alert.title,
    message: alert.body || "Open Antivergil for details.",
    contextMessage: "Antivergil seat alert",
    priority: 2,
    requireInteraction: /reopened/i.test(alert.title),
  };
}
