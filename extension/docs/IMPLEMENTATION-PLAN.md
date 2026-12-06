# Vergil Extension — Implementation Plan

Status: Phase 1 (Foundation) + core plan MVP, local only. Nothing deployed, pushed or published.

## 1. Code review of the existing site (what the extension can reuse)

| Existing piece | Where | Reusable by the extension? |
|---|---|---|
| Course data per term (`courses-<term>.json`, 3–8 MB, fields `code, title, desc, dept, deptCode, instructor, days[1..7], start/end (minutes), startLabel/endLabel, location, method, points, callNumber, enrolled, capacity, classId, type, link …`) | `data/`, published by `build-site.mjs` to `https://antivergil.cc/data/` (GitHub Pages, `Access-Control-Allow-Origin: *`) | **Yes, live.** The extension fetches it as data (no code), strips fields it does not need (`enrollSeries`, `culpa`, `wikipedia`) and caches it in `chrome.storage.local`. |
| Search ranking (`scoreFuzzyCourse`, `fuzzyCourseRanking`) | `app.js` ~L2200 | Ported in spirit, not imported (`app.js` is a 14 k-line page script with DOM globals). The extension adds a strict code parser so `QMSS 5015` → `QMSS GR5015` first. |
| Conflict rule (same day and `a.start < b.end && b.start < a.end`) | `app.js` `conflicts()` ~L7538 | Same rule, re-implemented as a pure function with tests. |
| Day numbering (1 = Monday … 7 = Sunday) | `app.js` `DAY_NAMES` | Same convention. |
| Schedule API `GET/PUT /api/schedule` with `{ term, sections:[{classId, code}], revision }`, 409 on stale revision | `netlify/functions/schedule.mjs` | **Contract reused unchanged**; client code is written (`src/lib/api.js`) but cannot get a token yet. |
| `?social`, `?plaza`, `?profile`, `?points`, `?card`, `?name`, `?alerts`, `?reviews`, `?gcal` branches | `schedule.mjs` | Future use (Account / Calendar / membership). Membership (`?card`) stays server-verified. Not called in Phase 1. |
| Outbox + revision retry sync | `schedule-cloud.js` | Same algorithm planned for the extension (`mergeForSync` in `src/lib/plan.js`). |
| `/api/email-auth` (Google ID token or email → 6-digit code → 30-day bearer token) | `netlify/functions/email-auth.mjs`, `login.js` | **Not usable from an extension** — see blockers. |
| `/api/ai` (Advisor) | `netlify/functions/ai.mjs` | Needs a session token → blocked like sync. |
| Site deep link `https://antivergil.cc/#/search?q=…` | `app.js` `legacyViewEntry` | Yes, used for "Open on Vergil". |
| `scheduleApi` base URL | `data/auth-config.js` | Copied as a constant (`https://antivergil-schedule.netlify.app`). |

## 2. Missing backend pieces (integration blockers)

1. **CORS / origin allowlist.** `schedule.mjs` and `email-auth.mjs` return 403 for any `Origin` other than the function's own origin and `https://antivergil.cc`. Requests from `chrome-extension://<id>` are rejected.
2. **Extension sign-in.** Every login path ends in an emailed code whose request is gated by reCAPTCHA bound to hostname `antivergil.cc`; Google sign-in needs the web client's GIS popup on an allowed origin. An extension page cannot complete either. There is no device-link / hand-off endpoint.
3. Therefore: plan sync, Advisor, Google Calendar and membership are shown as **"Integration blocked"** in the UI. The plan works fully offline in the extension, labelled "Saved in this browser only".

The proposed contract for 1–2 is in `docs/API-CONTRACT.md`.

## 3. Architecture

No build-time dependencies (nothing was installed). Plain ES modules + JSDoc, a Node build script, `node:test` for tests. WXT/React/TypeScript/Zod/Vitest were the suggested stack; adopting them needs `npm install` from the npm registry, which requires the user's approval first (see README → "Follow-ups").

```
extension/
  src/manifest.base.json     one manifest, per-browser tweaks in scripts/build.mjs
  src/background/            service worker: context menus, side panel, overlay injection, code matching
  src/content/overlay.js     injected on demand only (activeTab), Shadow DOM panel
  src/popup/                 380–420 px popup
  src/sidepanel/             280–600 px side panel: Search / Plan / Advisor / Calendar / Account
  src/options/               Settings: Appearance, Academic, Browser integration, Privacy, Account
  src/shared/                views shared by popup + side panel
  src/lib/                   compat layer, data loader, schema, search, plan, store, api, icons, theme
  src/styles/                design tokens + components
  tests/                     node:test unit tests
  scripts/build.mjs          → dist/chrome, dist/edge (+ icons, static safety checks)
```

## 4. Phases

- Phase 1 (this change): foundation, design system, search + detail with real data, local plan (add/remove, credits, conflicts, today), manual page scan overlay, settings, honest blocked states.
- Phase 2: backend contract implemented (CORS + extension link), plan sync, Account, membership check.
- Phase 3: Advisor (`/api/ai`), Calendar (`?gcal`), optional auto-detection on Columbia pages.
