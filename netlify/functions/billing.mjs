import { createHash } from "node:crypto";
import { getDatabase } from "@netlify/database";

const DEFAULT_POINT_PACKS = [
  {
    id: "starter",
    label: "Starter",
    points: 20,
    amountCents: 500,
    currency: "usd",
  },
  {
    id: "standard",
    label: "Standard",
    points: 100,
    amountCents: 2000,
    currency: "usd",
  },
  {
    id: "research",
    label: "Research",
    points: 500,
    amountCents: 8000,
    currency: "usd",
  },
];

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

function allowedOrigin(origin, requestOrigin) {
  if (!origin) return true;
  if (origin === requestOrigin || origin === "https://antivergil.cc") return true;
  try {
    const url = new URL(origin);
    return ["localhost", "127.0.0.1"].includes(url.hostname)
      && ["http:", "https:"].includes(url.protocol);
  } catch {
    return false;
  }
}

async function authenticatedSubject(request, sql) {
  const token = request.headers.get("authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
  if (!token) return "";
  const [session] = await sql`SELECT google_subject
    FROM course_schedule_sessions
    WHERE token_hash = ${hash(token)} AND expires_at > now()`;
  return session?.google_subject || "";
}

function pointPacks() {
  const raw = String(process.env.STRIPE_POINTS_PACKS || "").trim();
  if (!raw) return DEFAULT_POINT_PACKS;
  try {
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows) || !rows.length || rows.length > 12) return DEFAULT_POINT_PACKS;
    const ids = new Set();
    const packs = [];
    for (const row of rows) {
      const id = String(row?.id || "").trim();
      const label = String(row?.label || "").trim();
      const points = Math.floor(Number(row?.points));
      const amountCents = Math.floor(Number(row?.amountCents));
      const currency = String(row?.currency || "usd").trim().toLowerCase();
      if (!/^[a-z0-9_-]{1,32}$/.test(id) || ids.has(id)) return DEFAULT_POINT_PACKS;
      if (!label || label.length > 40 || !Number.isInteger(points) || points < 1 || points > 100000) {
        return DEFAULT_POINT_PACKS;
      }
      if (!Number.isInteger(amountCents) || amountCents < 50 || amountCents > 1000000) {
        return DEFAULT_POINT_PACKS;
      }
      if (!/^[a-z]{3}$/.test(currency)) return DEFAULT_POINT_PACKS;
      ids.add(id);
      packs.push({ id, label, points, amountCents, currency });
    }
    return packs;
  } catch {
    return DEFAULT_POINT_PACKS;
  }
}

function publicPacks() {
  return pointPacks().map(({ id, label, points, amountCents, currency }) => ({
    id,
    label,
    points,
    amountCents,
    currency,
  }));
}

async function stripeRequest(path, params, idempotencyKey = "") {
  const secret = String(process.env.STRIPE_SECRET_KEY || "").trim();
  if (!secret) {
    const error = new Error("Stripe is not configured.");
    error.status = 503;
    throw error;
  }
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: params.toString(),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message || "Stripe could not create the checkout.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export default async function billing(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  const headers = { "Cache-Control": "no-store", Vary: "Origin" };
  if (allowedOrigin(origin, requestOrigin)) {
    headers["Access-Control-Allow-Origin"] = origin || requestOrigin;
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
  }
  const send = (data, status = 200) => Response.json(data, { status, headers });
  if (origin && !allowedOrigin(origin, requestOrigin)) return send({ error: "Origin not allowed." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method === "GET") {
    return send({
      configured: Boolean(String(process.env.STRIPE_SECRET_KEY || "").trim()),
      packs: publicPacks(),
    });
  }
  if (request.method !== "POST") return send({ error: "Method not allowed." }, 405);

  try {
    const { sql } = getDatabase();
    const subject = await authenticatedSubject(request, sql);
    if (!subject) return send({ error: "Sign in again to buy points." }, 401);

    const [person] = await sql`SELECT 1 FROM campus_people WHERE subject = ${subject}`;
    if (!person) return send({ error: "Reconnect your account before buying points." }, 401);

    const body = await request.json();
    const pack = pointPacks().find((item) => item.id === String(body?.packId || ""));
    if (!pack) return send({ error: "Choose a valid points package." }, 400);
    const requestId = String(body?.requestId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
      return send({ error: "Refresh the page and try again." }, 400);
    }

    const appOrigin = ["localhost", "127.0.0.1"].includes(new URL(requestOrigin).hostname)
      ? requestOrigin
      : "https://antivergil.cc";
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("client_reference_id", subject);
    params.set("success_url", `${appOrigin}/points/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
    params.set("cancel_url", `${appOrigin}/points/add/?checkout=cancelled`);
    params.set("line_items[0][quantity]", "1");
    params.set("line_items[0][price_data][currency]", pack.currency);
    params.set("line_items[0][price_data][unit_amount]", String(pack.amountCents));
    params.set("line_items[0][price_data][product_data][name]", `Antivergil ${pack.points} points`);
    params.set(
      "line_items[0][price_data][product_data][description]",
      `${pack.label} pack · ${pack.points} Official AI message${pack.points === 1 ? "" : "s"}`,
    );
    params.set("metadata[subject]", subject);
    params.set("metadata[pack_id]", pack.id);
    params.set("metadata[points]", String(pack.points));
    params.set("payment_intent_data[metadata][subject]", subject);
    params.set("payment_intent_data[metadata][pack_id]", pack.id);
    params.set("payment_intent_data[metadata][points]", String(pack.points));

    const session = await stripeRequest(
      "checkout/sessions",
      params,
      `points:${hash(subject).slice(0, 20)}:${requestId}`,
    );
    if (!session?.url) throw new Error("Stripe did not return a checkout URL.");
    return send({ url: session.url, sessionId: session.id });
  } catch (error) {
    const status = Number(error?.status) || 502;
    return send({
      error: status === 503
        ? "Points checkout is not configured yet."
        : "Secure checkout could not be started. Try again shortly.",
      code: status === 503 ? "BILLING_NOT_CONFIGURED" : "CHECKOUT_FAILED",
    }, status);
  }
}

export const config = { path: "/api/billing" };
