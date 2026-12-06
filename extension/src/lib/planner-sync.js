// Antivergil plan → Vergil's My Planner. Pure helpers (tested).
// The plan comes from antivergil.cc (what you chose on the website, read from that page by
// content/site-plan.js) and from this extension's own plan. Adding to My Planner is done on the
// Vergil page by pressing Vergil's own "Add to Plan" button, one course at a time, after the user
// confirms the list. It never touches registration.

const SEASON_DIGIT = { Spring: "1", Summer: "2", Fall: "3" };
const TERM = /^(\d{4})-(Spring|Summer|Fall)$/;
const SECTION = /^[A-Z0-9]{3}$/;
const MAX_PER_TERM = 100;

/** "COMS W4111" → "COMS4111W", "QMSS GR5015" → "QMSS5015GR"; null for anything else. */
export function catalogToVergil(code) {
  const match = String(code || "").toUpperCase().trim().match(/^([A-Z]{2,5})\s+([A-Z]{0,2})(\d{4})$/);
  return match ? `${match[1]}${match[3]}${match[2]}` : null;
}

/** "2026-Spring" → "20261" (Vergil's term parameter). */
export function vergilTerm(term) {
  const match = String(term || "").match(TERM);
  return match ? `${match[1]}${SEASON_DIGIT[match[2]]}` : null;
}

/** Section number from a classId such as "W4111-20261-002" → "002". */
export function sectionOf(classId) {
  const last = String(classId || "").split("-").at(-1)?.toUpperCase();
  return SECTION.test(last || "") ? last : null;
}

/**
 * What content/site-plan.js read from antivergil.cc: { "2026-Spring": [{ classId, code }], … }.
 * Keeps Columbia terms and well-formed entries only (other schools' terms are prefixed, e.g. "oxford:").
 */
export function cleanSitePlan(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [term, list] of Object.entries(raw)) {
    if (!TERM.test(term) || !Array.isArray(list)) continue;
    const seen = new Set();
    const items = [];
    for (const entry of list) {
      const code = String(entry?.code || "").toUpperCase().trim().replace(/\s+/g, " ");
      const classId = String(entry?.classId || "").trim();
      if (!catalogToVergil(code) || !/^[\w.-]{1,64}$/.test(classId) || !sectionOf(classId)) continue;
      const key = `${code}|${classId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ classId, code });
      if (items.length >= MAX_PER_TERM) break;
    }
    out[term] = items;
  }
  return out;
}

/**
 * Plan entries that are not in Vergil's My Planner yet, ready to add.
 * @param {{ code: string, section: string|null }[]} planner  My Planner as read from the Vergil page
 * @param {{ classId: string, code: string }[][]} sources  site plan, extension plan, …
 * @returns {{ code: string, vergilCode: string, section: string, classId: string }[]}
 */
export function missingFromPlanner(planner, ...sources) {
  const have = new Set((planner || []).map((p) => `${p.code}|${p.section}`));
  const seen = new Set();
  const out = [];
  for (const entry of sources.flat()) {
    const vergilCode = catalogToVergil(entry?.code);
    const section = sectionOf(entry?.classId);
    if (!vergilCode || !section) continue;
    const key = `${vergilCode}|${section}`;
    if (have.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push({ code: entry.code, vergilCode, section, classId: entry.classId });
  }
  return out;
}

/** The Vergil search page that lists exactly this course (searching its identifier gives one result). */
export function plannerSearchUrl(item, term) {
  const t = vergilTerm(term);
  if (!t || !item?.vergilCode) return null;
  return `https://vergil.columbia.edu/vergil/search?keyword=${encodeURIComponent(item.vergilCode)}&hc=true&term=${t}`;
}
