// Columbia's official course system Vergil (vergil.columbia.edu). Pure helpers, no browser APIs.
// Vergil writes course codes as SUBJECT + NUMBER + SUFFIX ("COMS4111W", "QMSS5015GR", "CSOR4231E");
// the Antivergil catalog writes the same course as "COMS W4111", "QMSS GR5015", "CSOR E4231".

export const VERGIL_ORIGIN = "https://vergil.columbia.edu";
export const VERGIL_MATCHES = ["https://vergil.columbia.edu/*"];

const SEASONS = { 1: "Spring", 2: "Summer", 3: "Fall" };

/** "COMS4111W" → "COMS W4111"; returns null for anything else. */
export function vergilCodeToCatalog(code) {
  const match = String(code || "").toUpperCase().replace(/\s+/g, "").match(/^([A-Z]{2,5})(\d{4})([A-Z]{0,2})$/);
  if (!match) return null;
  return `${match[1]} ${match[3]}${match[2]}`;
}

/** Vergil's term parameter "20261" → "2026-Spring" (1 Spring, 2 Summer, 3 Fall). */
export function termFromVergil(value) {
  const match = String(value || "").match(/^(\d{4})([123])$/);
  return match ? `${match[1]}-${SEASONS[match[2]]}` : null;
}

export function isVergilUrl(url) {
  try { return new URL(url).origin === VERGIL_ORIGIN; } catch { return false; }
}

/**
 * Cleans what the page watcher reported. Shape:
 * { url, term: "20261", focus: { code, section, callNumber } | null, visible: ["COMS4111W", …] }
 */
export function cleanVergilReport(report) {
  if (!report || typeof report !== "object") return null;
  const code = (value) => (typeof value === "string" && /^[A-Z]{2,5}\d{4}[A-Z]{0,2}$/.test(value) ? value : null);
  const focusCode = code(report.focus?.code);
  return {
    term: termFromVergil(report.term),
    focus: focusCode ? {
      code: focusCode,
      section: /^\d{3}$/.test(report.focus.section || "") ? report.focus.section : null,
      callNumber: /^\d{5}$/.test(report.focus.callNumber || "") ? report.focus.callNumber : null,
    } : null,
    visible: [...new Set((Array.isArray(report.visible) ? report.visible : []).map(code).filter(Boolean))].slice(0, 50),
  };
}

/**
 * Resolves Vergil codes against the loaded catalog. Unknown courses stay listed as missing:
 * the catalog does not cover every Vergil subject, and nothing is made up for them.
 * @param {{ byCode: Map, sections: object[] }} data
 */
export function resolveVergilPage(report, data) {
  const lookup = (vergilCode) => {
    const catalogCode = vergilCodeToCatalog(vergilCode);
    const course = catalogCode ? data.byCode.get(catalogCode) || null : null;
    return { vergilCode, catalogCode, course };
  };
  let focus = null;
  if (report.focus) {
    focus = lookup(report.focus.code);
    // The call number is the most precise key; it also finds courses whose code is written differently.
    const byCall = report.focus.callNumber ? data.sections.find((s) => s.callNumber === report.focus.callNumber) : null;
    if (!focus.course && byCall) focus.course = data.byCode.get(byCall.code) || null;
    focus.section = byCall && focus.course && byCall.code === focus.course.code ? byCall : null;
    focus.sectionNumber = report.focus.section;
    focus.callNumber = report.focus.callNumber;
  }
  const visible = report.visible.filter((c) => c !== report.focus?.code).map(lookup);
  return { focus, visible };
}
