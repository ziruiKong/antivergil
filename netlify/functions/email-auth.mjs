import { createHash, randomBytes, randomInt } from 'node:crypto';
import { getDatabase } from '@netlify/database';
import nodemailer from 'nodemailer';
import { OAuth2Client } from 'google-auth-library';
import { aliyunMailConfig } from './lib/course-alerts.mjs';
import { registerCampusPerson } from './lib/campus-social.mjs';
import { verificationEmail } from './lib/verification-email.mjs';
import { exchangeGoogleCode, saveGoogleCalendarAccess } from './lib/google-calendar-access.mjs';

const google = new OAuth2Client();
const digest = value => createHash('sha256').update(value).digest('hex');
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validEmail = value => {
  const email = String(value || '').trim();
  return email.length <= 254 && EMAIL_PATTERN.test(email);
};

export default async function emailAuth(request) {
  const origin = request.headers.get('origin');
  const recaptchaSiteKey = String(process.env.RECAPTCHA_SITE_KEY || '').trim();
  const recaptchaSecretKey = String(process.env.RECAPTCHA_SECRET_KEY || '').trim();
  const recaptchaPartiallyConfigured = Boolean(recaptchaSiteKey) !== Boolean(recaptchaSecretKey);
  const allowed = [new URL(request.url).origin, 'https://antivergil.cc'];
  const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (origin && !allowed.includes(origin)) return new Response(null, { status: 403 });
  if (origin) Object.assign(headers, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' });
  // When sign-in starts from Google's code popup, hand the ID token back so the email step can reuse it.
  let issuedCredential = '';
  const send = (body, status = 200) => Response.json(issuedCredential ? { ...body, credential: issuedCredential } : body, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return send({ error: 'Method not allowed.' }, 405);

  try {
    const raw = await request.text();
    if (raw.length > 9000) return send({ error: 'Request too large.' }, 413);
    const body = JSON.parse(raw);
    let email, subject, name, picture, provider;

    if (body.provider === 'email' || body.provider === 'ubc-email') {
      email = String(body.email || '').trim().toLowerCase();
      if (!validEmail(email)) return send({ error: 'Use a valid email address.' }, 400);
      const { sql } = getDatabase();
      const [existing] = await sql`SELECT subject FROM course_alert_recipients WHERE email = ${email} ORDER BY subject LIMIT 1`;
      subject = existing?.subject || `email:${email}`;
      name = email.split('@')[0];
      provider = 'email';
    } else {
      let { credential } = body;
      let calendarGrant = null;
      if (typeof body.authCode === 'string' && body.authCode && body.authCode.length < 2000) {
        const exchanged = await exchangeGoogleCode(body.authCode).catch(() => null);
        if (!exchanged?.idToken) return send({ error: 'Google sign-in expired. Choose your account again.' }, 401);
        credential = exchanged.idToken;
        issuedCredential = credential;
        calendarGrant = exchanged;
      }
      if (typeof credential !== 'string' || credential.length > 7000) return send({ error: 'Choose your Google account first.' }, 401);
      const ticket = await google.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_WEB_CLIENT_ID }).catch(() => null);
      const googleUser = ticket?.getPayload();
      if (!googleUser?.email_verified || !googleUser.sub) return send({ error: 'Google sign-in expired. Choose your account again.' }, 401);
      email = String(googleUser.email || '').toLowerCase();
      if (!validEmail(email)) return send({ error: 'Use a valid Google account email.' }, 400);
      subject = googleUser.sub;
      name = googleUser.name || email.split('@')[0];
      picture = googleUser.picture;
      provider = 'google';
      if (calendarGrant) {
        const { sql } = getDatabase();
        await saveGoogleCalendarAccess(sql, subject, calendarGrant).catch((error) => console.error('Calendar access not saved', error?.name));
      }
    }

    const { sql } = getDatabase();
    const code = body.code;

    if (code === undefined) {
      if (recaptchaPartiallyConfigured) return send({ error: 'Email security verification is not fully configured.' }, 503);
      if (recaptchaSiteKey && recaptchaSecretKey) {
        const recaptchaToken = String(body.recaptchaToken || '').trim();
        if (!recaptchaToken) {
          return send({ captchaRequired: true, siteKey: recaptchaSiteKey }, 428);
        }
        const verification = await fetch('https://www.google.com/recaptcha/api/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ secret: recaptchaSecretKey, response: recaptchaToken }),
          signal: AbortSignal.timeout(5000),
        });
        const verdict = await verification.json().catch(() => null);
        const expectedHostname = origin ? new URL(origin).hostname.toLowerCase() : 'antivergil.cc';
        const verifiedHostname = String(verdict?.hostname || '').toLowerCase();
        if (!verification.ok || !verdict?.success || expectedHostname !== 'antivergil.cc' || verifiedHostname !== expectedHostname) {
          return send({ error: 'Complete the security check and try again.' }, 403);
        }
      }
      const config = aliyunMailConfig();
      if (!config) return send({ error: 'Email sign-in is temporarily unavailable.' }, 503);
      const value = String(randomInt(100000, 1000000));
      const hash = digest(email + ':' + value);
      const rows = await sql`INSERT INTO email_login_codes (email, code_hash, expires_at) VALUES (${email}, ${hash}, now() + interval '10 minutes') ON CONFLICT (email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, sent_at = now(), attempts = 0 WHERE email_login_codes.sent_at < now() - interval '60 seconds' RETURNING email`;
      if (!rows.length) return send({ error: 'Wait 60 seconds before requesting another code.' }, 429);
      const transport = nodemailer.createTransport({ host: 'smtp.qiye.aliyun.com', port: 465, secure: true, auth: { user: config.user, pass: config.password }, connectionTimeout: 8000, socketTimeout: 15000 });
      const accountName = String(name || email.split('@')[0]).split(/\s+/)[0];
      try { await transport.sendMail({ from: config.from, to: email, ...verificationEmail(value, accountName) }); }
      catch (error) { await sql`DELETE FROM email_login_codes WHERE email = ${email} AND code_hash = ${hash}`; throw error; }
      return send({ sent: true, email });
    }

    if (!/^\d{6}$/.test(String(code))) return send({ error: 'Enter the six-digit code.' }, 400);
    const hash = digest(email + ':' + code);
    const rows = await sql`UPDATE email_login_codes SET attempts = attempts + 1 WHERE email = ${email} AND expires_at > now() AND attempts < 5 RETURNING code_hash, attempts`;
    if (!rows.length || rows[0].code_hash !== hash) return send({ error: 'Invalid or expired code.' }, 401);
    const consumed = await sql`DELETE FROM email_login_codes WHERE email = ${email} AND code_hash = ${hash} AND attempts <= 5 RETURNING email`;
    if (!consumed.length) return send({ error: 'Code already used. Request another.' }, 401);

    const [existing] = await sql`SELECT subject FROM course_alert_recipients WHERE email = ${email} ORDER BY subject LIMIT 1`;
    const accountSubject = existing?.subject || subject;
    if (provider === 'google' && accountSubject !== subject) {
      // The Google account signs in to an account first made with this email: move calendar access to it.
      await sql`INSERT INTO campus_google_calendar_access (subject, refresh_token_enc, scope, updated_at)
          SELECT ${accountSubject}, refresh_token_enc, scope, updated_at FROM campus_google_calendar_access WHERE subject = ${subject}
          ON CONFLICT (subject) DO UPDATE SET refresh_token_enc = excluded.refresh_token_enc, scope = excluded.scope, updated_at = excluded.updated_at`
        .catch(() => {});
    }
    const person = await registerCampusPerson(sql, accountSubject, name);
    await sql`INSERT INTO course_alert_recipients (subject, email) VALUES (${accountSubject}, ${email}) ON CONFLICT (subject) DO UPDATE SET email = excluded.email`;
    const token = randomBytes(32).toString('base64url');
    await sql`INSERT INTO course_schedule_sessions (token_hash, google_subject, expires_at) VALUES (${digest(token)}, ${accountSubject}, now() + interval '30 days')`;
    const [savedProfile] = await sql`SELECT profile FROM campus_profiles WHERE subject = ${accountSubject}`;
    return send({ token, user: { email, name: person?.name || name, sub: accountSubject, picture, provider, profile: savedProfile?.profile || null } });
  } catch (error) {
    console.error('Email authentication failed', error.code || error.name);
    return send({ error: 'Email sign-in is unavailable. Please try again.' }, 503);
  }
}

export const config = { path: '/api/email-auth' };
