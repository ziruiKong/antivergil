import { createHmac, timingSafeEqual } from "node:crypto";
import { getDatabase } from "@netlify/database";

function verifyStripeSignature(rawBody, header, secret) {
  const values = String(header || "").split(",");
  const timestamp = values.find((value) => value.startsWith("t="))?.slice(2);
  const signatures = values.filter((value) => value.startsWith("v1=")).map((value) => value.slice(3));
  if (!timestamp || !signatures.length || !secret) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  return signatures.some((signature) => {
    const actualBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expected, "hex");
    return actualBuffer.length === expectedBuffer.length
      && timingSafeEqual(actualBuffer, expectedBuffer);
  });
}

async function awardPurchase(sql, event, session) {
  const subject = String(session?.metadata?.subject || session?.client_reference_id || "");
  const packId = String(session?.metadata?.pack_id || "");
  const points = Math.floor(Number(session?.metadata?.points));
  const amountCents = Math.floor(Number(session?.amount_total));
  const currency = String(session?.currency || "").toLowerCase();
  const sessionId = String(session?.id || "");
  const paymentIntentId = typeof session?.payment_intent === "string"
    ? session.payment_intent
    : String(session?.payment_intent?.id || "") || null;
  if (session?.mode !== "payment") {
    throw new Error("Checkout session is not a one-time payment.");
  }
  if (!subject || !packId || !Number.isInteger(points) || points < 1 || points > 100000) {
    throw new Error("Checkout session metadata is invalid.");
  }
  if (!sessionId || !Number.isInteger(amountCents) || amountCents < 1 || !/^[a-z]{3}$/.test(currency)) {
    throw new Error("Checkout session payment details are invalid.");
  }

  const [result] = await sql`WITH purchase AS (
      INSERT INTO ai_point_purchases
        (subject, provider, provider_event_id, provider_session_id,
          provider_payment_intent_id, pack_id, points, points_remaining,
          amount_cents, currency, status)
      VALUES
        (${subject}, 'stripe', ${String(event.id || "")}, ${sessionId},
          ${paymentIntentId}, ${packId}, ${points}, ${points}, ${amountCents}, ${currency}, 'paid')
      ON CONFLICT (provider, provider_session_id) DO NOTHING
      RETURNING subject, points
    ), credited AS (
      UPDATE campus_people person
      SET points = person.points + purchase.points
      FROM purchase
      WHERE person.subject = purchase.subject
      RETURNING person.subject, person.points, purchase.points
    ), recorded AS (
      INSERT INTO campus_point_events (subject, delta, reason, course)
      SELECT subject, points, 'points_purchase', 'Antivergil Points'
      FROM purchase
      RETURNING subject
    )
    SELECT
      (SELECT points FROM credited) AS "pointsRemaining",
      EXISTS(SELECT 1 FROM purchase) AS credited`;
  return result;
}

async function refundPurchase(sql, event, charge) {
  if (charge?.refunded !== true) return { updated: false };
  const paymentIntentId = typeof charge?.payment_intent === "string"
    ? charge.payment_intent
    : String(charge?.payment_intent?.id || "");
  if (!paymentIntentId) return { updated: false };
  const [result] = await sql`WITH target AS (
      SELECT id, subject, points_remaining AS points
      FROM ai_point_purchases
      WHERE provider = 'stripe'
        AND provider_payment_intent_id = ${paymentIntentId}
        AND status = 'paid'
      FOR UPDATE
    ), refunded AS (
      UPDATE ai_point_purchases purchase
      SET status = 'refunded', points_remaining = 0
      FROM target
      WHERE purchase.id = target.id
      RETURNING target.subject, target.points
    ), current_balance AS (
      SELECT person.subject, person.points AS balance
      FROM campus_people person
      JOIN refunded ON refunded.subject = person.subject
    ), corrected AS (
      UPDATE campus_people person
      SET points = GREATEST(0, current_balance.balance - refunded.points)
      FROM refunded, current_balance
      WHERE person.subject = refunded.subject
        AND current_balance.subject = refunded.subject
      RETURNING person.subject,
        current_balance.balance - GREATEST(0, current_balance.balance - refunded.points) AS deducted
    ), recorded AS (
      INSERT INTO campus_point_events (subject, delta, reason, course)
      SELECT subject, -deducted, 'points_refund', 'Stripe refund'
      FROM corrected
      WHERE deducted > 0
      RETURNING subject
    )
    SELECT subject, deducted FROM corrected`;
  return result || { updated: false };
}

export default async function webhook(request) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = String(process.env.STRIPE_WEBHOOK_SECRET || "").trim();
  if (!secret) return new Response("Webhook not configured", { status: 503 });

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!verifyStripeSignature(rawBody, signature, secret)) {
    return new Response("Invalid Stripe signature", { status: 400 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  try {
    const { sql } = getDatabase();
    if (event.type === "checkout.session.completed"
      || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data?.object;
      if (session?.payment_status === "paid") await awardPurchase(sql, event, session);
    } else if (event.type === "charge.refunded") {
      await refundPurchase(sql, event, event.data?.object);
    }
    return Response.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook failed", error?.message || "unknown");
    return new Response("Webhook processing failed", { status: 500 });
  }
}

export const config = { path: "/api/stripe-webhook" };
