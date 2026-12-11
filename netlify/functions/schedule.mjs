import { createHash, randomBytes } from "node:crypto";
import { getDatabase } from "@netlify/database";
import { OAuth2Client } from "google-auth-library";
import { exchangeGoogleCode, googleCalendarAccessToken, removeGoogleCalendarAccess, saveGoogleCalendarAccess, GOOGLE_CALENDAR_SCOPE } from "./lib/google-calendar-access.mjs";

import { campusSocial, registerCampusPerson } from "./lib/campus-social.mjs";
import { campusPlaza } from "./lib/campus-plaza.mjs";
import { plazaFileUpload } from "./lib/plaza-files.mjs";
import { scholarArchive } from "./lib/scholar-archive.mjs";

import { courseAlerts, isMailDeliveryConfigured } from "./lib/course-alerts.mjs";

import { courseComments } from "./lib/course-comments.mjs";
import { fileLibrary } from "./lib/file-library.mjs";

import { extensionOrigins } from "./lib/extension-link.mjs";

const google = new OAuth2Client();
const sessionLifetime = 30 * 24 * 60 * 60 * 1000;
const termPattern = /^(?:oxford:)?\d{4}-(Spring|Summer|Fall|Winter)$/;

function hash(token) {
  return createHash("sha256").update(token).digest("hex");
}

const calendarTerm = "_calendar";

function validEvents(events) {
  const ids = new Set();
  if (!Array.isArray(events) || events.length > 500 || JSON.stringify(events).length > 260000) return false;
  return events.every((event) => {
    if (!event || !/^[\w-]{1,128}$/.test(event.id || "") || ids.has(event.id)
      || typeof event.title !== "string" || !event.title.trim() || event.title.length > 1024
      || !["study", "tasks", "personal"].includes(event.source)
      || !/^\d{4}-\d{2}-\d{2}$/.test(event.date || "")
      || typeof event.allDay !== "boolean"
      || (!event.allDay && (!Number.isInteger(event.start) || !Number.isInteger(event.end)
        || event.start < 0 || event.start >= event.end || event.end > 1440))) return false;
    ids.add(event.id);
    return true;
  });
}

function validSections(sections) {
  if (!Array.isArray(sections) || sections.length > 100) return false;
  const ids = new Set();
  return sections.every((section) => {
    if (typeof section?.classId !== "string" || !/^[\w.-]{1,64}$/.test(section.classId)
      || typeof section.code !== "string" || !section.code.trim() || section.code.length > 64) return false;
    const key = section.classId + ":" + section.code.trim().toUpperCase().replace(/\s+/g, " ");
    if (ids.has(key)) return false;
    ids.add(key);
    return true;
  });
}

function safeAvatarUrl(value) {
  if (!value) return true;
  if (typeof value !== "string") return false;
  if (value.startsWith("data:image/svg+xml;base64,")) {
    if (value.length > 24000) return false;
    try {
      const payload = value.slice("data:image/svg+xml;base64,".length).split("#", 1)[0];
      if (!/^[a-z0-9+/]+={0,2}$/i.test(payload)) return false;
      const svg = Buffer.from(payload, "base64").toString("utf8");
      return svg.includes('data-antivergil-avatar="forest-hero"')
        && !/<script|foreignObject|on[a-z]+\s*=|javascript:/i.test(svg);
    } catch {
      return false;
    }
  }
  if (value.length > 1200) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (url.hostname === "images.unsplash.com") {
      return /^\/photo-(?:1470770841072-f978cf4d019e|1500530855697-b586d89ba3ee|1501785888041-af3ef285b470|1517849845537-4d257902454a|1574158622682-e40e69881006|1518791841217-8f162f1e1131|1505740420928-5e560c06d30e|1526170375885-4d8ecf77b99f|1516979187457-637abb4f9353)$/.test(url.pathname)
        && url.search === "?w=256";
    }
    if (url.hostname !== "api.dicebear.com" || !/^\/9\.x\/adventurer\/png$/.test(url.pathname)) return false;
    const allowed = new Map([
      ["seed", /^[\w-]{1,64}$/],
      ["size", /^256$/],
      ["hair", /^(?:short|long)\d{2}$/],
      ["eyes", /^variant\d{2}$/],
      ["eyebrows", /^variant\d{2}$/],
      ["mouth", /^variant\d{2}$/],
      ["glasses", /^variant\d{2}$/],
      ["earrings", /^variant\d{2}$/],
      ["features", /^(?:birthmark|blush|freckles|mustache)$/],
      ["hairColor", /^[0-9a-f]{6}$/i],
      ["skinColor", /^[0-9a-f]{6}$/i],
      ["backgroundColor", /^(?:[0-9a-f]{6}|transparent)$/i],
      ["flip", /^true$/],
      ["glassesProbability", /^100$/],
      ["earringsProbability", /^100$/],
      ["featuresProbability", /^100$/],
    ]);
    return [...url.searchParams].every(([key, item]) => allowed.get(key)?.test(item));
  } catch {
    return false;
  }
}

const completedGradeIds = new Set(["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "F", "P", "CR", "NP", "W", "AUD", "IP"]);

function cleanCompletedCourses(value) {
  if (!Array.isArray(value)) return [];
  const unique = new Set();
  const courses = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const code = typeof item.code === "string"
      ? item.code.normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, 24).toUpperCase()
      : "";
    const grade = typeof item.grade === "string" ? item.grade.normalize("NFKC").trim().toUpperCase() : "";
    const credits = Number(item.credits);
    if (!code || !/[A-Z]/.test(code) || !completedGradeIds.has(grade)
      || !Number.isFinite(credits) || credits < 0 || credits > 12 || unique.has(code)) continue;
    unique.add(code);
    courses.push({
      code,
      title: typeof item.title === "string"
        ? item.title.normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, 180)
        : "",
      grade,
      credits: Math.round(credits * 2) / 2,
      term: typeof item.term === "string"
        ? item.term.normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, 32)
        : "",
      updatedAt: typeof item.updatedAt === "string" && !Number.isNaN(Date.parse(item.updatedAt))
        ? new Date(item.updatedAt).toISOString()
        : new Date().toISOString(),
    });
    if (courses.length === 200) break;
  }
  return courses;
}

function cleanProfile(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const stage = ["undergraduate", "graduate"].includes(value.stage) ? value.stage : "";
  const institution = ["columbia", "miami"].includes(value.institution) ? value.institution : "";
  const school = typeof value.school === "string" ? value.school.trim().slice(0, 100) : "";
  const major = typeof value.major === "string" ? value.major.trim().slice(0, 100) : "";
  const workload = ["exploratory", "balanced", "rigorous"].includes(value.workload) ? value.workload : "";
  const interests = Array.isArray(value.interests)
    ? [...new Set(value.interests.filter((item) => typeof item === "string" && /^[\w-]{1,64}$/.test(item)))].slice(0, 5)
    : [];
  const avatarUrl = typeof value.avatarUrl === "string" && safeAvatarUrl(value.avatarUrl)
    ? value.avatarUrl
    : "";
  const startYear = Number(value.startYear);
  const graduationYear = Number(value.graduationYear);
  if (!stage || !institution || !school || !major || !interests.length || !workload
    || !Number.isInteger(startYear) || startYear < 2000 || startYear > 2100
    || !Number.isInteger(graduationYear) || graduationYear < startYear || graduationYear > 2100
    || !avatarUrl) return null;
  return {
    version: 1,
    avatarUrl,
    institution,
    stage,
    school,
    major,
    interests,
    workload,
    startYear,
    graduationYear,
    ...(Array.isArray(value.completedCourses) ? { completedCourses: cleanCompletedCourses(value.completedCourses) } : {}),
    tourCompleted: Boolean(value.tourCompleted),
    completedAt: typeof value.completedAt === "string" && !Number.isNaN(Date.parse(value.completedAt))
      ? new Date(value.completedAt).toISOString()
      : new Date().toISOString(),
  };
}

function cleanDisplayName(value) {
  if (typeof value !== "string") return "";
  const name = value.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!name || Array.from(name).length > 40 || /[\u0000-\u001f\u007f<>]/.test(name)) return "";
  return name;
}

const CARD_TIERS = ["classic", "platinum", "black"];
const PLATINUM_PEAK_POINTS = 1000;
// Cards above Classic can also be bought outright with points; a bought card is kept for good.
const CARD_PRICES = { platinum: 1500, black: 5000 };

function newCardNumber() {
  // 8 digits in two groups, engraved either side of the portrait. Display only:
  // these numbers never take part in payments.
  const digits = Array.from(randomBytes(8), (byte) => String(byte % 10)).join("");
  return `9${digits.slice(1, 4)} ${digits.slice(4, 8)}`;
}

async function memberCardState(sql, id) {
  await sql`SELECT expire_membership_points(${id})`;
  const [balance] = await sql`SELECT permanent_points AS "permanentPoints",
      membership_points AS "membershipPoints"
    FROM membership_point_balances(${id})`;
  const permanentPoints = Number(balance?.permanentPoints) || 0;
  const [person] = await sql`UPDATE campus_people
    SET peak_permanent_points = GREATEST(peak_permanent_points, ${permanentPoints})
    WHERE subject = ${id}
    RETURNING peak_permanent_points AS "peakPermanentPoints"`;
  // A paid membership, or the free 7-day trial (promo grants, also mirrored as 'promo' subscriptions).
  const [membership] = await sql`SELECT EXISTS (
      SELECT 1 FROM ai_point_subscriptions
      WHERE subject = ${id}
        AND provider <> 'promo'
        AND status IN ('active', 'trialing', 'past_due')
        AND current_period_end > now()
    ) AS paid, (EXISTS (
      SELECT 1 FROM ai_point_subscriptions
      WHERE subject = ${id}
        AND provider = 'promo'
        AND status IN ('active', 'trialing', 'past_due')
        AND current_period_end > now()
    ) OR EXISTS (
      SELECT 1 FROM membership_promo_grants
      WHERE subject = ${id} AND ends_at > now()
    )) AS promo`;
  const rows = await sql`SELECT tier, card_number AS number, claimed_at AS "claimedAt", purchased, selected_at AS "selectedAt"
    FROM campus_member_cards WHERE subject = ${id}`;
  const peakPermanentPoints = Number(person?.peakPermanentPoints) || 0;
  return cardSummary({
    member: Boolean(membership?.paid || membership?.promo),
    trial: Boolean(membership?.promo && !membership?.paid),
    peakPermanentPoints,
    cards: Object.fromEntries(rows.map((row) => [row.tier, { number: row.number, claimedAt: row.claimedAt, purchased: Boolean(row.purchased), selectedAt: row.selectedAt || null }])),
  });
}

// Shared with the local preview server: which cards can be used, and which one to offer.
// Trial members (the free 7-day membership) can use the Black card while the trial lasts,
// but cannot buy cards with points.
function cardSummary({ member, trial = false, peakPermanentPoints, cards }) {
  const earned = { classic: true, platinum: peakPermanentPoints >= PLATINUM_PEAK_POINTS, black: member };
  const available = CARD_TIERS.filter((tier) => earned[tier] || cards[tier]?.purchased);
  const eligibleTier = available[available.length - 1];
  // The card in use is the one the account last chose; without a choice, the best card it holds.
  const held = available.filter((tier) => cards[tier]);
  const chosen = held.filter((tier) => cards[tier].selectedAt)
    .sort((a, b) => new Date(cards[b].selectedAt) - new Date(cards[a].selectedAt))[0];
  const activeTier = chosen || held[held.length - 1] || null;
  return {
    member,
    trial,
    canBuy: !trial,
    peakPermanentPoints,
    platinumThreshold: PLATINUM_PEAK_POINTS,
    prices: CARD_PRICES,
    available,
    eligibleTier,
    activeTier,
    needsClaim: !cards[eligibleTier],
    cards,
  };
}

export default async function schedule(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  // The Vergil browser extension (EXTENSION_ORIGINS) signs in through /api/extension-auth and uses the same bearer sessions.
  const allowedOrigin = origin && [requestOrigin, "https://antivergil.cc", ...extensionOrigins()].includes(origin);
  const headers = { "Cache-Control": "no-store", Vary: "Origin", "X-Antivergil-Calendar-Sync": "1", "X-Antivergil-Friends": "1", "X-Antivergil-Enrollment-Alerts": "1", "X-Antivergil-Community": "2", "X-Antivergil-Plaza": "1" };
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS";
  }
  if (new URL(request.url).searchParams.has("alerts")) {
    headers["X-Antivergil-Mail-Delivery"] = isMailDeliveryConfigured() ? "configured" : "pending";
  }
  const send = (data, status = 200) => Response.json(data, { status, headers });
  if (origin && !allowedOrigin) return send({ error: "Origin not allowed." }, 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

  try {
    const { sql } = getDatabase();
    const params = new URL(request.url).searchParams;
    const social = params.has("social");
    const plaza = params.has("plaza");
    const alerts = params.has("alerts");
    const reviews = params.has("reviews");
    const profileRequest = params.has("profile");
    const pointsRequest = params.has("points");
    const cardRequest = params.has("card");
    const nameRequest = params.has("name");
    const calendarAccess = params.has("gcal");
    if (!social && !alerts && !reviews && !profileRequest && !pointsRequest && !cardRequest && !calendarAccess && request.method === "POST") {
      return send({ error: "Complete Google sign-in and email verification.", verificationRequired: true }, 401);
    }

    const token = request.headers.get("authorization")?.match(/^Bearer ([\w-]{43})$/)?.[1];
    if (!token) return send({ error: "Sign in again to sync your schedule." }, 401);
    const tokenHash = hash(token);
    if (!social && !alerts && !reviews && !calendarAccess && request.method === "DELETE") {
      await sql`DELETE FROM course_schedule_sessions WHERE token_hash = ${tokenHash}`;
      return send({ signedOut: true });
    }
    const [session] = await sql`SELECT google_subject FROM course_schedule_sessions
      WHERE token_hash = ${tokenHash} AND expires_at > now()`;
    if (!session) return send({ error: "Your cloud session expired. Sign in again." }, 401);
    const id = session.google_subject;
    if (calendarAccess) {
      if (request.method === "DELETE") {
        await removeGoogleCalendarAccess(sql, id);
        return send({ connected: false });
      }
      if (request.method === "POST") {
        // Calendar access is asked for on its own, only when the user turns on sync.
        const { authCode } = await request.json().catch(() => ({}));
        if (typeof authCode !== "string" || !authCode || authCode.length > 2000) return send({ error: "Choose your Google account again." }, 400);
        const grant = await exchangeGoogleCode(authCode).catch(() => null);
        if (!grant?.idToken) return send({ error: "Google did not confirm access. Try again." }, 401);
        const ticket = await google.verifyIdToken({ idToken: grant.idToken, audience: process.env.GOOGLE_WEB_CLIENT_ID }).catch(() => null);
        const googleSub = ticket?.getPayload()?.sub;
        const sameAccount = googleSub && (googleSub === id || id === `email:${String(ticket.getPayload().email || "").toLowerCase()}`);
        if (!sameAccount) return send({ error: "Use the Google account you signed in with." }, 403);
        if (!grant.scope.split(/\s+/).includes(GOOGLE_CALENDAR_SCOPE)) return send({ connected: false, error: "Calendar access was not allowed." }, 400);
        const saved = await saveGoogleCalendarAccess(sql, id, grant);
        if (!saved) {
          const existing = await googleCalendarAccessToken(sql, id);
          if (existing) return send({ connected: true, ...existing });
          return send({ connected: false, error: "Google did not send a new key. Remove Antivergil at myaccount.google.com/permissions, then connect again." }, 409);
        }
        const access = await googleCalendarAccessToken(sql, id);
        return send(access ? { connected: true, ...access } : { connected: false, error: "Calendar access could not be saved." });
      }
      if (request.method !== "GET") return send({ error: "Method not allowed." }, 405);
      const access = await googleCalendarAccessToken(sql, id);
      return send(access ? { connected: true, ...access } : { connected: false });
    }
    if (params.has("archive")) return await scholarArchive(request, send, sql, id);
    if (plaza && params.has("upload")) return await plazaFileUpload(request, send, sql, id);
    if (plaza) return await campusPlaza(request, send, sql, id);
    if (social) return await campusSocial(request, send, sql, id);
    if (alerts) return await courseAlerts(request, send, sql, id);
    if (reviews) return await courseComments(request, send, sql, id);
    if (params.has("library")) return await fileLibrary(request, send, sql, id);
    if (nameRequest) {
      if (request.method === "GET") {
        const [person] = await sql`SELECT display_name AS name,
            campus_usable_points(subject) AS points,
            display_name_change_count AS "nameChangeCount"
          FROM campus_people WHERE subject = ${id}`;
        if (!person) return send({ error: "Reconnect your account to edit your name." }, 401);
        return send({
          name: person.name,
          points: Number(person.points) || 0,
          nameChangeCount: Number(person.nameChangeCount) || 0,
        });
      }
      if (request.method !== "PUT") return send({ error: "Method not allowed." }, 405);
      if (Number(request.headers.get("content-length")) > 1000) return send({ error: "Name request is too large." }, 413);
      const body = await request.json();
      const name = cleanDisplayName(body?.name);
      if (!name) return send({ error: "Use a display name between 1 and 40 characters." }, 400);
      const [result] = await sql`
        WITH current AS (
          SELECT display_name, points, display_name_change_count,
            campus_usable_points(subject) AS usable_points
          FROM campus_people
          WHERE subject = ${id}
          FOR UPDATE
        ),
        updated AS (
          UPDATE campus_people person
          SET display_name = ${name},
              points = person.points - CASE
                WHEN current.display_name_change_count > 0 THEN 50
                ELSE 0
              END,
              display_name_change_count = current.display_name_change_count + 1
          FROM current
          WHERE person.subject = ${id}
            AND current.display_name <> ${name}
            AND (current.display_name_change_count = 0 OR current.usable_points >= 50)
          RETURNING person.display_name AS name, person.points,
            person.display_name_change_count AS "nameChangeCount",
            current.display_name_change_count > 0 AS charged
        ),
        event AS (
          INSERT INTO campus_point_events (subject, delta, reason)
          SELECT ${id}, -50, 'Display name change'
          FROM updated
          WHERE charged
          RETURNING delta
        )
        SELECT current.display_name AS "previousName",
          current.usable_points AS "previousPoints",
          current.display_name_change_count AS "previousNameChangeCount",
          updated.name,
          GREATEST(0, updated.points - (current.points - current.usable_points)) AS points,
          updated."nameChangeCount",
          COALESCE(updated.charged, false) AS charged
        FROM current
        LEFT JOIN updated ON true
      `;
      if (!result) return send({ error: "Reconnect your account to edit your name." }, 401);
      if (!result.name) {
        if (result.previousName === name) {
          return send({
            name: result.previousName,
            points: Number(result.previousPoints) || 0,
            nameChangeCount: Number(result.previousNameChangeCount) || 0,
            unchanged: true,
          });
        }
        return send({
          error: "Changing your display name again costs 50 points.",
          insufficientPoints: true,
          points: Number(result.previousPoints) || 0,
        }, 402);
      }
      return send({
        name: result.name,
        points: Number(result.points) || 0,
        nameChangeCount: Number(result.nameChangeCount) || 0,
        chargedPoints: result.charged ? 50 : 0,
      });
    }
    if (cardRequest) {
      if (request.method === "GET") return send(await memberCardState(sql, id));
      if (request.method !== "POST") return send({ error: "Method not allowed." }, 405);
      const body = await request.json().catch(() => ({}));
      const tier = String(body?.tier || "");
      if (!CARD_TIERS.includes(tier)) return send({ error: "Choose a valid card." }, 400);
      if (body?.use) {
        const current = await memberCardState(sql, id);
        if (!current.cards[tier] || !current.available.includes(tier)) {
          return send({ error: "You can only use a card you hold.", ...current }, 403);
        }
        await sql`UPDATE campus_member_cards SET selected_at = now() WHERE subject = ${id} AND tier = ${tier}`;
        return send(await memberCardState(sql, id));
      }
      if (body?.buy) {
        const price = CARD_PRICES[tier];
        if (!price) return send({ error: "This card cannot be bought." }, 400);
        const current = await memberCardState(sql, id);
        if (current.trial) {
          return send({ error: "Trial members can try the Black card, but buying cards with points needs a full membership.", ...current }, 403);
        }
        if (current.cards[tier]) return send({ error: "You already have this card.", ...current }, 409);
        // Charge and issue in one statement: no charge without a card, no card without a charge.
        const [result] = await sql`
          WITH person AS (
            SELECT subject, campus_usable_points(subject) AS usable
            FROM campus_people WHERE subject = ${id} FOR UPDATE
          ),
          charged AS (
            UPDATE campus_people p SET points = p.points - ${price}
            FROM person
            WHERE p.subject = person.subject AND person.usable >= ${price}
              AND NOT EXISTS (SELECT 1 FROM campus_member_cards WHERE subject = ${id} AND tier = ${tier})
            RETURNING p.subject
          ),
          issued AS (
            INSERT INTO campus_member_cards (subject, tier, card_number, purchased, selected_at)
            SELECT subject, ${tier}, ${newCardNumber()}, true, now() FROM charged
            RETURNING tier
          ),
          logged AS (
            INSERT INTO campus_point_events (subject, delta, reason)
            SELECT ${id}, ${-price}, 'member_card_purchase' FROM issued
            RETURNING delta
          )
          SELECT (SELECT count(*) FROM issued)::int AS issued`;
        if (!result?.issued) return send({ error: `You need ${price.toLocaleString("en-US")} points to buy this card.`, ...(await memberCardState(sql, id)) }, 402);
        return send(await memberCardState(sql, id));
      }
      const state = await memberCardState(sql, id);
      if (!state.available.includes(tier)) {
        return send({ error: "This card is not available for your account yet.", ...state }, 403);
      }
      await sql`INSERT INTO campus_member_cards (subject, tier, card_number, selected_at)
        VALUES (${id}, ${tier}, ${newCardNumber()}, now())
        ON CONFLICT (subject, tier) DO NOTHING`;
      return send(await memberCardState(sql, id));
    }
    if (pointsRequest) {
      if (request.method !== "GET") return send({ error: "Method not allowed." }, 405);
      await sql`SELECT expire_membership_points(${id})`;
      const [person] = await sql`SELECT balance.permanent_points AS "permanentPoints",
          balance.membership_points AS "membershipPoints",
          (balance.permanent_points + balance.membership_points)::int AS points
        FROM membership_point_balances(${id}) balance`;
      const [totals] = await sql`SELECT
          COALESCE(SUM(CASE WHEN delta > 0 AND reason NOT IN ('points_purchase', 'points_subscription', 'points_refund') THEN delta ELSE 0 END), 0)::int AS "lifetimePoints",
          COALESCE(SUM(CASE WHEN delta < 0 AND reason NOT IN ('points_purchase', 'points_subscription', 'points_refund') THEN -delta ELSE 0 END), 0)::int AS "spentPoints",
          count(*)::int AS "eventCount"
        FROM campus_point_events
        WHERE subject = ${id}`;
      const events = await sql`SELECT id::text AS id, delta, reason, course,
          created_at AS "createdAt"
        FROM campus_point_events
        WHERE subject = ${id}
        ORDER BY created_at DESC, id DESC
        LIMIT 200`;
      const [restriction] = await sql`SELECT uploads_muted_until AS "uploadsMutedUntil",
          community_muted_until AS "communityMutedUntil",
          points_muted_until AS "pointsMutedUntil", reason
        FROM campus_account_restrictions
        WHERE subject = ${id}
          AND (
            uploads_muted_until > now()
            OR community_muted_until > now()
            OR points_muted_until > now()
          )`;
      const [dailyPlaza] = await sql`SELECT COALESCE(SUM(delta), 0)::int AS points
        FROM campus_point_events
        WHERE subject = ${id}
          AND reason IN ('plaza_post', 'plaza_reply')
          AND delta > 0
          AND created_at >= new_york_day_start()`;
      const [firstMembership] = await sql`SELECT LEAST(
        (SELECT MIN(starts_at) FROM membership_promo_grants WHERE subject = ${id}),
        (SELECT MIN(created_at) FROM ai_point_subscriptions WHERE subject = ${id})
      ) AS "startedAt"`;
      const [activeMembership] = await sql`SELECT provider, pack_id AS "packId",
          status,
          points_per_cycle AS "pointsPerCycle",
          current_period_start AS "currentPeriodStart",
          current_period_end AS "currentPeriodEnd",
          cancel_at_period_end AS "cancelAtPeriodEnd"
        FROM ai_point_subscriptions
        WHERE subject = ${id}
          AND status IN ('active', 'trialing', 'past_due')
          AND current_period_end > now()
        ORDER BY (provider = 'stripe') DESC, updated_at DESC, id DESC
        LIMIT 1`;
      const [promoMembership] = await sql`SELECT starts_at AS "currentPeriodStart",
          ends_at AS "currentPeriodEnd"
        FROM membership_promo_grants
        WHERE subject = ${id} AND ends_at > now()`;
      const subscription = activeMembership
        ? {
            ...activeMembership,
            source: activeMembership.provider === "promo" ? "promo" : "stripe",
          }
        : promoMembership
          ? {
              packId: "member-promo-7-day",
              status: "active",
              pointsPerCycle: 0,
              currentPeriodStart: promoMembership.currentPeriodStart,
              currentPeriodEnd: promoMembership.currentPeriodEnd,
              cancelAtPeriodEnd: true,
              source: "promo",
            }
          : null;
      const leaderboard = await sql`WITH ledger AS (
          SELECT subject,
            COALESCE(SUM(CASE WHEN delta > 0 AND reason NOT IN ('points_purchase', 'points_subscription', 'points_refund') THEN delta ELSE 0 END), 0)::int AS earned_points
          FROM campus_point_events
          GROUP BY subject
        )
        SELECT person.display_name AS name,
          COALESCE(ledger.earned_points, 0)::int AS "lifetimePoints",
          person.subject = ${id} AS mine
        FROM campus_people person
        LEFT JOIN ledger ON ledger.subject = person.subject
        WHERE COALESCE(ledger.earned_points, 0) > 0
          AND person.subject <> 'official:antivergil'
        ORDER BY "lifetimePoints" DESC, person.display_name ASC, person.subject ASC
        LIMIT 20`;
      return send({
        points: Number(person?.points) || 0,
        permanentPoints: Number(person?.permanentPoints) || 0,
        membershipPoints: Number(person?.membershipPoints) || 0,
        lifetimePoints: Number(totals?.lifetimePoints) || Number(person?.points) || 0,
        eventCount: Number(totals?.eventCount) || 0,
        spentPoints: Number(totals?.spentPoints) || 0,
        dailyPlazaPoints: Number(dailyPlaza?.points) || 0,
        dailyPlazaCap: 5,
        restriction: restriction || null,
        events,
        leaderboard,
        membershipStartedAt: firstMembership?.startedAt || null,
        subscription: subscription || null,
      });
    }
    if (profileRequest) {
      if (request.method === "GET") {
        const [saved] = await sql`SELECT profile, updated_at AS "updatedAt"
          FROM campus_profiles WHERE subject = ${id}`;
        return send({ profile: saved?.profile || null, updatedAt: saved?.updatedAt || null });
      }
      if (request.method !== "PUT") return send({ error: "Method not allowed." }, 405);
      if (Number(request.headers.get("content-length")) > 128000) return send({ error: "Profile is too large." }, 413);
      const body = await request.json();
      if (Object.hasOwn(body, "avatarUrl")) {
        const avatarUrl = typeof body.avatarUrl === "string" ? body.avatarUrl : "";
        if (!safeAvatarUrl(avatarUrl)) return send({ error: "Invalid avatar." }, 400);
        const avatarData = JSON.stringify({ avatarUrl });
        const onlyIfMissing = body.onlyIfMissing === true;
        const [saved] = onlyIfMissing
          ? await sql`INSERT INTO campus_profiles (subject, profile)
              VALUES (${id}, ${avatarData}::jsonb)
              ON CONFLICT (subject) DO UPDATE
                SET profile = campus_profiles.profile || excluded.profile,
                    updated_at = now()
                WHERE NOT (campus_profiles.profile ? 'avatarUrl')
              RETURNING profile`
          : await sql`INSERT INTO campus_profiles (subject, profile)
              VALUES (${id}, ${avatarData}::jsonb)
              ON CONFLICT (subject) DO UPDATE
                SET profile = campus_profiles.profile || excluded.profile,
                    updated_at = now()
              RETURNING profile`;
        return send(saved
          ? { profile: saved.profile }
          : { profile: null, unchanged: true });
      }
      const { profile } = body;
      const cleaned = cleanProfile(profile);
      if (!cleaned) return send({ error: "Complete your study profile first." }, 400);
      const [saved] = await sql`INSERT INTO campus_profiles (subject, profile)
        VALUES (${id}, ${JSON.stringify(cleaned)}::jsonb)
        ON CONFLICT (subject) DO UPDATE
          SET profile = campus_profiles.profile || excluded.profile,
              updated_at = now()
        RETURNING profile`;
      return send({ profile: saved.profile });
    }
    if (request.method === "GET") {
      const schedules = await sql`SELECT term, sections, revision FROM course_schedules
        WHERE google_subject = ${id}`;
      return send({
        schedules: schedules.filter((row) => row.term !== calendarTerm),
        calendar: schedules.find((row) => row.term === calendarTerm) || null,
      });
    }
    if (request.method !== "PUT") return send({ error: "Method not allowed." }, 405);

    if (Number(request.headers.get("content-length")) > 300000) return send({ error: "Schedule is too large." }, 413);
    const { term, sections, revision } = await request.json();
    const validData = term === calendarTerm
      ? validEvents(sections)
      : typeof term === "string" && termPattern.test(term) && validSections(sections);
    if (!validData
      || !Number.isInteger(revision) || revision < 0 || revision >= 2147483647) {
      return send({ error: "Invalid course schedule." }, 400);
    }
    const data = JSON.stringify(term === calendarTerm ? sections : sections.map(({ classId, code }) => ({ classId, code })));
    const rows = revision === 0
      ? await sql`INSERT INTO course_schedules (google_subject, term, sections)
          VALUES (${id}, ${term}, ${data}::jsonb)
          ON CONFLICT DO NOTHING RETURNING term, sections, revision`
      : await sql`UPDATE course_schedules SET sections = ${data}::jsonb, revision = revision + 1
          WHERE google_subject = ${id} AND term = ${term} AND revision = ${revision}
          RETURNING term, sections, revision`;
    return rows.length ? send(rows[0]) : send({ error: "Schedule changed on another device." }, 409);
  } catch (error) {
    if (error instanceof SyntaxError) return send({ error: "Invalid JSON." }, 400);
    console.error("Course schedule request failed", error?.code || error?.name);
    return send({ error: "Cloud schedule is temporarily unavailable." }, 503);
  }
}

export const config = { path: "/api/schedule" };
