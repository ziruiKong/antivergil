# Vergil Extension — Backend Contract

Status: **implemented in the repository, not deployed.** Code:
`netlify/functions/extension-auth.mjs`, `netlify/functions/lib/extension-link.mjs`,
migration `netlify/database/migrations/20261208000001_extension_links.sql`,
origin allowlist in `netlify/functions/schedule.mjs`, confirmation page
`extension-link.html` + `extension-link.js` (route `/extension-link/`).
Tests: `extension/tests/backend-link.test.mjs` (in-memory store, no Postgres).

Base URL: `https://antivergil-schedule.netlify.app`

## To go live (needs the owner)

1. Publish the extension (or fix a dev ID with a manifest `key`) to know its ID(s).
2. Set `EXTENSION_ORIGINS` on the Netlify site, comma separated, e.g.
   `chrome-extension://<chrome-id>,chrome-extension://<edge-id>`. Only
   `chrome-extension://` or `extension://` followed by 32 letters a–p is accepted.
   While it is empty, every extension request is answered `403 Origin not allowed.`
3. Deploy the backend (Netlify build: `netlify/` changed) so the migration runs,
   and the site (GitHub Pages) so `/extension-link/` exists.

## 1. Origin allowlist

`/api/schedule` treats `EXTENSION_ORIGINS` like `https://antivergil.cc` for CORS,
so an extension with a bearer token can use the existing schedule API.
`/api/email-auth` is unchanged: the extension never signs in with email or Google itself.

## 2. Extension link (device-style hand-off)

The user signs in on the website (existing flow, reCAPTCHA intact), then approves
the extension. The extension never sees a password, Google credential or email code.
All calls are `POST` with a JSON body.

| Step | Call | Allowed origin | Auth |
|---|---|---|---|
| start | `/api/extension-auth?start` | allow-listed extension | none |
| lookup | `/api/extension-auth?lookup` | antivergil.cc | site bearer session |
| approve / cancel | `/api/extension-auth?approve` | antivergil.cc | site bearer session |
| poll | `/api/extension-auth?poll` | allow-listed extension | none (device code) |

### 2.1 start
Request `{ "client": "vergil-extension", "version": "0.1.0", "browser": "chrome" | "edge" }` →
```json
{ "deviceCode": "<43-char base64url, secret>", "userCode": "BCDF-GHJK",
  "verificationUrl": "https://antivergil.cc/extension-link/?code=BCDF-GHJK",
  "interval": 5, "expiresIn": 600 }
```
Only `sha256(deviceCode)` is stored. User codes use `BCDFGHJKLMNPQRSTVWXZ23456789`
(no vowels, no 0/O/1/I). Expired rows are deleted on each start; at most 5000 active.

### 2.2 lookup (website)
`{ "userCode": "bcdf ghjk" }` → `{ "userCode": "BCDF-GHJK", "browser": "chrome", "expiresIn": 512 }`,
or `404` when expired / already used, `401` without a valid site session.

### 2.3 approve / cancel (website)
`{ "userCode", "approve": true }` → `{ "approved": true }` (only once per code);
`{ "userCode", "approve": false }` → `{ "approved": false }` and the request is deleted.
The page shows the code, the browser and the account, and warns to continue only
if the user started it in their own browser.

### 2.4 poll
`{ "deviceCode" }` →
- `428 { "pending": true }` — not approved yet
- `410 { "error": "expired" }` — expired, cancelled or already used
- `200 { "token": "<43-char bearer>", "expiresAt": "ISO", "user": { "sub", "name", "email", "provider" } }`
  One-time: the row is deleted, and the token is a normal 30-day `course_schedule_sessions` row.

### 2.5 sign out — `DELETE /api/schedule` (existing, unchanged)

## 3. Plan sync (existing endpoint, unchanged)

- `GET /api/schedule` → `{ schedules: [{ term, sections:[{classId, code}], revision }], calendar }`
- `PUT /api/schedule` `{ term, sections, revision }` → saved row, or `409` when `revision`
  is stale; the client refetches, re-applies its local add/remove set and retries.

## 4. Membership / points

Read only through `GET /api/schedule?card=1` and `?points=1` with the bearer token.
The extension never decides membership locally.

## 5. Advisor / Calendar (Phase 3)

- Advisor: `POST /api/ai` — `ai.mjs` has its own origin check and would need the same allowlist.
- Calendar: `GET /api/schedule?gcal=1` works with the allowlist; connecting Google Calendar stays on the website.
