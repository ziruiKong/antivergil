import { createHash, randomBytes } from "node:crypto";
import { getDatabase } from "@netlify/database";
import nodemailer from "nodemailer";
import { aliyunMailConfig } from "./lib/course-alerts.mjs";
import { registerCampusPerson } from "./lib/campus-social.mjs";
import { membershipPromoEmail } from "./lib/membership-promo-email.mjs";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function validEmail(value) {
  const email = String(value || "").trim();
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

function corsHeaders(request) {
  const origin = request.headers.get("origin");
  const allowed = [new URL(request.url).origin, "https://antivergil.cc"];
  if (origin && !allowed.includes(origin)) return null;
  return {
    "Cache-Control": "no-store",
    Vary: "Origin",
    ...(origin
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        }
      : {}),
  };
}

async function requestActivationLink(sql, email, ipHash) {
  const config = aliyunMailConfig();
  if (!config) {
    const error = new Error("Email delivery is not configured.");
    error.status = 503;
    throw error;
  }
  await sql`DELETE FROM membership_promo_request_log
    WHERE requested_at < now() - interval '24 hours'`;
  const [requestCount] = await sql`SELECT count(*)::int AS count
    FROM membership_promo_request_log
    WHERE ip_hash = ${ipHash}
      AND requested_at > now() - interval '1 hour'`;
  if (Number(requestCount?.count) >= 5) {
    const error = new Error("Too many activation requests. Try again later.");
    error.status = 429;
    throw error;
  }
  await sql`INSERT INTO membership_promo_request_log (ip_hash)
    VALUES (${ipHash})`;
  const [existing] = await sql`SELECT subject
    FROM course_alert_recipients
    WHERE email = ${email}
    ORDER BY subject
    LIMIT 1`;
  const subject = existing?.subject || `email:${email}`;
  const [existingGrant] = await sql`SELECT ends_at AS "endsAt"
    FROM membership_promo_grants
    WHERE subject = ${subject}
    LIMIT 1`;
  if (existingGrant) {
    return { sent: false, alreadyClaimed: true, membershipEndsAt: existingGrant.endsAt };
  }
  const [activeMembership] = await sql`SELECT provider_subscription_id
    FROM ai_point_subscriptions
    WHERE subject = ${subject}
      AND status IN ('active', 'trialing', 'past_due')
    LIMIT 1`;
  if (activeMembership?.provider_subscription_id) {
    return { sent: false, alreadySubscribed: true };
  }
  const token = randomBytes(32).toString("base64url");
  const tokenHash = digest(token);
  const rows = await sql`INSERT INTO membership_promo_tokens
      (email, token_hash, subject, expires_at, sent_at, claimed_at)
    VALUES (${email}, ${tokenHash}, ${subject}, now() + interval '20 minutes', now(), NULL)
    ON CONFLICT (email) DO UPDATE
    SET token_hash = excluded.token_hash,
      subject = excluded.subject,
      expires_at = excluded.expires_at,
      sent_at = now(),
      claimed_at = NULL
    WHERE membership_promo_tokens.sent_at < now() - interval '60 seconds'
    RETURNING email`;
  if (!rows.length) {
    const error = new Error("Wait 60 seconds before requesting another link.");
    error.status = 429;
    throw error;
  }

  const activationUrl = `https://antivergil.cc/membership/?token=${token}`;
  const transport = nodemailer.createTransport({
    host: "smtp.qiye.aliyun.com",
    port: 465,
    secure: true,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 8000,
    socketTimeout: 15000,
  });
  try {
    const accountName = email.split("@")[0].replace(/[._-]+/g, " ");
    await transport.sendMail({
      from: config.from,
      to: email,
      ...membershipPromoEmail(activationUrl, accountName),
    });
  } catch (error) {
    await sql`DELETE FROM membership_promo_tokens
      WHERE email = ${email} AND token_hash = ${tokenHash}`;
    throw error;
  }
  return { sent: true };
}

async function activateMembership(sql, token) {
  const [claim] = await sql`UPDATE membership_promo_tokens
    SET claimed_at = now()
    WHERE token_hash = ${digest(token)}
      AND claimed_at IS NULL
      AND expires_at > now()
    RETURNING email, subject`;
  if (!claim?.email || !claim?.subject) {
    const error = new Error("This membership link is invalid, expired, or already used.");
    error.status = 410;
    throw error;
  }

  const email = String(claim.email).toLowerCase();
  const name = email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const person = await registerCampusPerson(sql, claim.subject, name);
  await sql`INSERT INTO course_alert_recipients (subject, email)
    VALUES (${claim.subject}, ${email})
    ON CONFLICT (subject) DO UPDATE SET email = excluded.email`;
  await sql`INSERT INTO email_verification_grants (google_subject, email, verified_until)
    VALUES (${claim.subject}, ${email}, now() + interval '24 hours')
    ON CONFLICT (google_subject) DO UPDATE
    SET email = excluded.email, verified_until = excluded.verified_until`;
  await sql`INSERT INTO membership_promo_grants (subject, email, starts_at, ends_at)
    VALUES (${claim.subject}, ${email}, now(), now() + interval '7 days')
    ON CONFLICT (subject) DO NOTHING`;
  const [grant] = await sql`SELECT ends_at AS "membershipEndsAt"
    FROM membership_promo_grants
    WHERE subject = ${claim.subject}`;

  const sessionToken = randomBytes(32).toString("base64url");
  await sql`INSERT INTO course_schedule_sessions (token_hash, google_subject, expires_at)
    VALUES (${digest(sessionToken)}, ${claim.subject}, now() + interval '30 days')`;
  const [savedProfile] = await sql`SELECT profile
    FROM campus_profiles
    WHERE subject = ${claim.subject}`;
  return {
    token: sessionToken,
    user: {
      email,
      name: person?.name || name,
      sub: claim.subject,
      picture: null,
      provider: "email",
      profile: savedProfile?.profile || null,
    },
    membershipEndsAt: grant?.membershipEndsAt || null,
  };
}

export default async function membershipPromo(request) {
  const headers = corsHeaders(request);
  if (!headers) return new Response(null, { status: 403 });
  const send = (body, status = 200) => Response.json(body, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return send({ error: "Method not allowed." }, 405);

  try {
    const raw = await request.text();
    if (raw.length > 4000) return send({ error: "Request too large." }, 413);
    const body = JSON.parse(raw);
    const { sql } = getDatabase();
    if (body?.action === "request") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!validEmail(email)) return send({ error: "Use a valid email address." }, 400);
      const forwarded = String(
        request.headers.get("x-nf-client-connection-ip")
        || request.headers.get("x-forwarded-for")?.split(",")[0]
        || "unknown",
      ).trim();
      return send(await requestActivationLink(sql, email, digest(forwarded)));
    }
    if (body?.action === "activate") {
      const token = String(body.token || "");
      if (!TOKEN_PATTERN.test(token)) return send({ error: "Invalid membership link." }, 400);
      return send(await activateMembership(sql, token));
    }
    return send({ error: "Unknown action." }, 400);
  } catch (error) {
    const status = Number(error?.status) || 503;
    const message = status === 503
      ? "Membership activation is temporarily unavailable."
      : String(error?.message || "Membership activation failed.");
    console.error("Membership promo failed", error?.name || "unknown");
    return send({ error: message }, status);
  }
}

export const config = { path: "/api/membership-promo" };
