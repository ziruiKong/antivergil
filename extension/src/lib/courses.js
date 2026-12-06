// Loads real course data from the published site (data only, never code) and caches it locally.

import { local } from "./compat.js";
import { normalizeSections, sectionKey } from "./schema.js";
import { groupCourses } from "./search.js";

export const DATA_ORIGIN = "https://antivergil.cc";
const CACHE_PREFIX = "courses:";
const MAX_AGE = 6 * 60 * 60 * 1000;

export const dataUrl = (term) => `${DATA_ORIGIN}/data/courses-${encodeURIComponent(term)}.json`;

let memo = null;

function index(term, sections, meta) {
  const courses = groupCourses(sections);
  return {
    term,
    sections,
    courses,
    byCode: new Map(courses.map((c) => [c.code, c])),
    byKey: new Map(sections.map((s) => [sectionKey(s), s])),
    ...meta,
  };
}

/**
 * @returns {Promise<{term, sections, courses, byCode, byKey, fetchedAt, source: "network"|"cache", stale?: boolean, error?: string}>}
 */
export async function loadCourses(term, { force = false } = {}) {
  if (memo && memo.term === term && !force) return memo;
  const key = CACHE_PREFIX + term;
  const cached = await local.get(key, null);
  if (cached && !force && Date.now() - cached.fetchedAt < MAX_AGE) {
    memo = index(term, cached.sections, { fetchedAt: cached.fetchedAt, source: "cache" });
    return memo;
  }
  try {
    const response = await fetch(dataUrl(term), { cache: "no-cache", credentials: "omit" });
    if (!response.ok) throw new Error(`Course data request failed (HTTP ${response.status}).`);
    const sections = normalizeSections(await response.json());
    if (!sections.length) throw new Error("Course data was empty.");
    const fetchedAt = Date.now();
    // Keep one term cached at a time to stay well inside the storage quota.
    const all = await chrome.storage.local.get(null);
    const stale = Object.keys(all).filter((k) => k.startsWith(CACHE_PREFIX) && k !== key);
    if (stale.length) await local.remove(stale);
    await local.set(key, { fetchedAt, sections });
    memo = index(term, sections, { fetchedAt, source: "network" });
    return memo;
  } catch (error) {
    if (cached) {
      memo = index(term, cached.sections, { fetchedAt: cached.fetchedAt, source: "cache", stale: true, error: error.message });
      return memo;
    }
    throw error;
  }
}

export async function cacheInfo() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith(CACHE_PREFIX))
    .map(([k, v]) => ({ term: k.slice(CACHE_PREFIX.length), fetchedAt: v.fetchedAt, sections: v.sections?.length || 0 }));
}

export async function clearCache() {
  const all = await chrome.storage.local.get(null);
  await local.remove(Object.keys(all).filter((k) => k.startsWith(CACHE_PREFIX)));
  memo = null;
}
