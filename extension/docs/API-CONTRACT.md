# Vergil Extension — Backend Contract (proposed, NOT implemented)

The extension cannot sign in or sync today. This document is what the backend
(`netlify/functions/`, Netlify site `antivergil-schedule`) needs to add. Nothing
here is deployed; the extension shows "Integration blocked" until it is.

Base URL: `https://antivergil-schedule.netlify.app`

## 0. Why it is blocked today

- `schedule.mjs` and `email-auth.mjs` answer `403 {"error":"Origin not allowed."}`
  (or an empty 403) for `Origin: chrome-extension://<id>`.
- Sign-in requires an emailed code; requesting the code requires reCAPTCHA whose
  hostname must be `antivergil.cc`. An extension page is not that host.

## 1. Origin allowlist

Add an env var `EXTENSION_ORIGINS` (comma separated), e.g.
`chrome-extension://<chrome-web-store-id>,chrome-extension://<edge-addons-id>`.
Both functions treat these exactly like `https://antivergil.cc` for CORS.
Unpacked development IDs change per machine unless the manifest carries a `key`;
add dev IDs to the env var of a preview deploy only.

## 2. Extension link (device-style hand-off)

The user signs in on the website (existing flow, reCAPTCHA intact), then approves
the extension. The extension never sees a password, Google credential or email code.

### 2.1 Start — `POST /api/extension-auth?start`
Request: `{ "client": "vergil-extension", "version": "0.1.0", "browser": "chrome" | "edge" }`
Response 200:
```json
{ "deviceCode": "<43-char base64url, secret, kept by extension>",
  "userCode": "ABCD-EFGH",
  "verificationUrl": "https://antivergil.cc/login.html?extension=ABCD-EFGH",
  "interval": 5, "expiresIn": 600 }
```
Server stores `sha256(deviceCode)`, `userCode`, `expires_at`, `approved_subject = null`.

### 2.2 Approve (website, signed in) — `POST /api/extension-auth?approve`
Headers: `Authorization: Bearer <site session token>`
Request: `{ "userCode": "ABCD-EFGH" }` → `200 { "approved": true }`
The site shows the browser name and asks the user to confirm before calling this.

### 2.3 Poll — `POST /api/extension-auth?poll`
Request: `{ "deviceCode": "…" }`
- `428 { "pending": true }` — not approved yet (extension waits `interval` s)
- `410 { "error": "expired" }`
- `200 { "token": "<43-char bearer>", "expiresAt": "ISO", "user": { "sub", "name", "email", "picture", "provider" } }`
  The row is deleted on success (one-time). The token is a normal
  `course_schedule_sessions` row, optionally with `client = 'extension'` so the
  Account page can list and revoke it.

### 2.4 Sign out — `DELETE /api/schedule` (existing, unchanged)

## 3. Plan sync (existing endpoint, unchanged)

- `GET /api/schedule` → `{ schedules: [{ term, sections:[{classId, code}], revision }], calendar }`
- `PUT /api/schedule` `{ term, sections, revision }` → saved row, or `409` when
  `revision` is stale; the client refetches, re-applies its local add/remove set,
  and retries (same algorithm as `schedule-cloud.js`). Max 100 sections per term.

The extension stores only `{ classId, code }` per section, the same shape the
server validates, so a plan made in the extension appears on the website and back.

## 4. Membership / points

Read only through `GET /api/schedule?card=1` and `?points=1` with the bearer token.
The extension never decides membership locally.

## 5. Advisor / Calendar (Phase 3)

- Advisor: `POST /api/ai` with the bearer token (contract of `ai.mjs` unchanged).
- Calendar: `GET /api/schedule?gcal=1` (status). Connecting Google Calendar stays on
  the website (it needs the GIS code popup on `antivergil.cc`).
