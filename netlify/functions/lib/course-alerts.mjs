import { sendPush, validPushEndpoint, vapidConfig } from "./web-push.mjs";

export const alertTerm = /^\d{4}-(Spring|Summer|Fall)$/;
export const callPattern = /^\d{4,6}$/;

export function aliyunMailConfig() {
  const user = String(process.env.ALIYUN_SMTP_USER || "").trim();
  const password = String(process.env.ALIYUN_SMTP_PASSWORD || "");
  const from = String(process.env.COURSE_ALERT_FROM || user).trim();
  const fromAddress = (from.match(/<([^<>]+)>/)?.[1] || from).trim().toLowerCase();
  if (!user || !password || fromAddress !== user.toLowerCase()) return null;
  return { user, password, from };
}

export function isMailDeliveryConfigured() {
  return Boolean(aliyunMailConfig());
}

export async function loadAlertCatalog(term, fetcher = fetch) {
  if (!alertTerm.test(term)) throw new Error("Invalid term");
  const response = await fetcher(`https://antivergil.cc/data/courses-${term}.js`, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error("Course data unavailable");
  const source = await response.text();
  return JSON.parse(source.slice(source.indexOf("=") + 1).trim().replace(/;$/, ""));
}

export function alertKind(before, after) {
  if (![before.enrolled, before.capacity, after.enrolled, after.capacity].every(Number.isInteger) ||
    before.capacity <= 0 || after.capacity <= 0) return null;
  const prior = before.capacity - before.enrolled;
  const remaining = after.capacity - after.enrolled;
  if (prior <= 0 && remaining > 0) return "Seats reopened";
  if (prior > 0 && remaining <= 0) return "Section full";
  if (prior > 3 && remaining > 0 && remaining <= 3) return "Almost full";
  return null;
}

/** The notification a delivery row becomes (push and the extension feed share it). */
export function alertMessage(row) {
  const body = String(row.body || "");
  const [first = "", second = ""] = body.split("\n");
  const change = body.match(/^Enrollment: (.+)$/m)?.[1] || "";
  const url = body.match(/^Antivergil: (https:\/\/antivergil\.cc\/\S+)$/m)?.[1] || "https://antivergil.cc/";
  return {
    id: Number(row.id),
    title: String(row.subject_line || "").replace(/^Antivergil · /, "").slice(0, 120),
    body: [first, change].filter(Boolean).join(" · ").slice(0, 240) || second.slice(0, 240),
    url,
    tag: `seat-${row.term}-${row.call_number}`,
    term: row.term,
    callNumber: row.call_number,
    at: row.queued_at ? new Date(row.queued_at).toISOString() : null,
  };
}

/** Push every queued delivery that has not been pushed yet. Expired subscriptions are removed. */
export async function pushPendingAlerts(sql, config = vapidConfig(), { limit = 40 } = {}) {
  if (!config) return { sent: 0, skipped: true };
  const pending = await sql`SELECT id, subject, term, call_number, subject_line, body, queued_at
    FROM course_alert_deliveries WHERE pushed_at IS NULL ORDER BY id LIMIT ${limit}`;
  let sent = 0;
  for (const row of pending) {
    const devices = await sql`SELECT endpoint, p256dh, auth FROM course_alert_push_subscriptions WHERE subject = ${row.subject}`;
    const message = alertMessage(row);
    for (const device of devices) {
      const result = await sendPush(
        { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        message,
        config,
        { topic: `${row.term}${row.call_number}` },
      ).catch(() => ({ ok: false, gone: false }));
      if (result.gone) await sql`DELETE FROM course_alert_push_subscriptions WHERE endpoint = ${device.endpoint}`;
      else if (result.ok) {
        sent += 1;
        await sql`UPDATE course_alert_push_subscriptions SET last_ok_at = now() WHERE endpoint = ${device.endpoint}`;
      }
    }
    // Marked even without devices: the extension feed still shows it for 24 hours.
    await sql`UPDATE course_alert_deliveries SET pushed_at = now() WHERE id = ${row.id}`;
  }
  return { sent, skipped: false };
}

function cleanSubscription(value) {
  const endpoint = String(value?.endpoint || "");
  const p256dh = String(value?.keys?.p256dh || "");
  const auth = String(value?.keys?.auth || "");
  if (!validPushEndpoint(endpoint)) return null;
  if (!/^[A-Za-z0-9_-]{86,88}={0,2}$/.test(p256dh) || !/^[A-Za-z0-9_-]{22,24}={0,2}$/.test(auth)) return null;
  return { endpoint, p256dh: p256dh.replace(/=+$/, ""), auth: auth.replace(/=+$/, "") };
}

async function alertChannels(request, send, sql, subject, body) {
  const pushConfig = vapidConfig();
  if (body.channel === "email") {
    if (typeof body.enabled !== "boolean") return send({ error: "Invalid setting." }, 400);
    await sql`INSERT INTO course_alert_channels (subject, email, updated_at) VALUES (${subject}, ${body.enabled}, now())
      ON CONFLICT (subject) DO UPDATE SET email = excluded.email, updated_at = now()`;
    return send({ email: body.enabled });
  }
  if (body.channel !== "push") return send({ error: "Unknown alert channel." }, 400);
  if (!pushConfig) return send({ error: "Browser notifications are not set up on the server yet." }, 503);
  if (body.enabled === false) {
    const endpoint = String(body.endpoint || "");
    await sql`DELETE FROM course_alert_push_subscriptions WHERE subject = ${subject} AND endpoint = ${endpoint}`;
    return send({ push: false });
  }
  if (body.test === true) {
    const devices = await sql`SELECT endpoint, p256dh, auth FROM course_alert_push_subscriptions WHERE subject = ${subject} LIMIT 10`;
    let sent = 0;
    for (const device of devices) {
      const result = await sendPush({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, {
        title: "Seat alerts are on",
        body: "This is how Antivergil will tell you when a seat opens.",
        url: "https://antivergil.cc/",
        tag: "seat-test",
      }, pushConfig, { ttl: 600, urgency: "normal" }).catch(() => ({ ok: false, gone: false }));
      if (result.gone) await sql`DELETE FROM course_alert_push_subscriptions WHERE endpoint = ${device.endpoint}`;
      if (result.ok) sent += 1;
    }
    return send({ sent, devices: devices.length });
  }
  const subscription = cleanSubscription(body.subscription);
  if (!subscription) return send({ error: "This browser sent an invalid push subscription." }, 400);
  const label = String(body.label || "").replace(/[^\w .,()/-]/g, "").slice(0, 60);
  const [{ count }] = await sql`SELECT count(*)::int AS count FROM course_alert_push_subscriptions WHERE subject = ${subject}`;
  if (count >= 10) await sql`DELETE FROM course_alert_push_subscriptions WHERE endpoint IN (
      SELECT endpoint FROM course_alert_push_subscriptions WHERE subject = ${subject} ORDER BY created_at LIMIT ${count - 9})`;
  // An endpoint belongs to one browser profile; if another account used it before, it moves to this one.
  await sql`INSERT INTO course_alert_push_subscriptions (endpoint, subject, p256dh, auth, label)
    VALUES (${subscription.endpoint}, ${subject}, ${subscription.p256dh}, ${subscription.auth}, ${label})
    ON CONFLICT (endpoint) DO UPDATE SET subject = excluded.subject, p256dh = excluded.p256dh, auth = excluded.auth,
      label = excluded.label, created_at = now()`;
  return send({ push: true });
}

export async function courseAlerts(request, send, sql, subject) {
  const ready = isMailDeliveryConfigured();
  const params = new URL(request.url).searchParams;
  if (request.method === "GET" && params.has("feed")) {
    // The extension (and any open tab) polls this: alerts from the last 24 hours, newest last.
    const since = Math.max(0, Number.parseInt(params.get("since") || "0", 10) || 0);
    const rows = await sql`SELECT id, term, call_number, subject_line, body, queued_at FROM course_alert_deliveries
      WHERE subject = ${subject} AND id > ${since} AND queued_at > now() - interval '24 hours'
      ORDER BY id LIMIT 20`;
    return send({ alerts: rows.map(alertMessage) });
  }
  if (request.method === "GET") {
    const watches = await sql`SELECT term, call_number AS "callNumber" FROM course_alert_watches WHERE subject = ${subject}`;
    const [channel] = await sql`SELECT email FROM course_alert_channels WHERE subject = ${subject}`;
    const devices = await sql`SELECT endpoint FROM course_alert_push_subscriptions WHERE subject = ${subject}`;
    const pushConfig = vapidConfig();
    return send({
      watches,
      ready,
      email: channel ? channel.email !== false : true,
      pushKey: pushConfig?.publicKey || null,
      pushEndpoints: devices.map((device) => device.endpoint),
    });
  }
  if (request.method !== "PUT") return send({ error: "Method not allowed." }, 405);
  const body = await request.json().catch(() => ({}));
  if (body && typeof body === "object" && "channel" in body) return alertChannels(request, send, sql, subject, body);
  const { term, callNumber, enabled } = body || {};
  if (typeof term !== "string" || !alertTerm.test(term) || typeof callNumber !== "string" ||
    !callPattern.test(callNumber) || typeof enabled !== "boolean") return send({ error: "Invalid section." }, 400);
  if (!enabled) {
    await sql`DELETE FROM course_alert_watches WHERE subject = ${subject} AND term = ${term} AND call_number = ${callNumber}`;
    return send({ enabled, ready });
  }
  const [recipient] = await sql`SELECT 1 FROM course_alert_recipients WHERE subject = ${subject}`;
  if (!recipient) return send({ error: "Reconnect Google to verify your email." }, 401);
  const snapshot = await fetch("https://antivergil.cc/data/sync-status.json", { signal: AbortSignal.timeout(4000) }).then((result) => result.json());
  if (snapshot.status !== "ready" || snapshot.term !== term || !snapshot.lastSuccessfulSyncAt) {
    return send({ error: "Seat alerts are available for the term receiving live enrollment updates." }, 409);
  }
  const section = (await loadAlertCatalog(term)).find((course) => String(course.callNumber) === callNumber);
  if (!section || !Number.isInteger(section.enrolled) || !Number.isInteger(section.capacity) || section.capacity <= 0) {
    return send({ error: "This section does not publish enrollment and capacity." }, 409);
  }
  await sql`INSERT INTO course_alert_watches (subject, term, call_number, enrolled, capacity, snapshot_at)
    VALUES (${subject}, ${term}, ${callNumber}, ${section.enrolled}, ${section.capacity}, ${snapshot.lastSuccessfulSyncAt})
    ON CONFLICT DO NOTHING`;
  return send({ enabled, ready });
}
