// Local state: settings, recent, favorites, plans. All in chrome.storage.local, nothing leaves the browser.

import { local } from "./compat.js";
import { cleanPlan, emptyPlan, addSection, removeSection } from "./plan.js";

export const KEYS = {
  settings: "settings",
  recent: "recent",
  favorites: "favorites",
  plans: "plans",
};

import { TERMS, DEFAULT_TERM } from "./terms.js";

export { TERMS, DEFAULT_TERM };

export const DEFAULT_SETTINGS = {
  theme: "system", // light | dark | system
  term: DEFAULT_TERM,
  openPanelOnActionClick: false,
  contextMenus: true,
  pageContext: true, // show the current page's title/host in the side panel when the browser allows it
  followVergil: true, // on vergil.columbia.edu (once Columbia access is granted), follow the course being viewed
  vergilHints: true, // and draw plan/conflict hints next to Vergil's courses and sections
  vergilHud: true, // and show the floating Antivergil window (HUD) on top of Vergil
  sitePlan: true, // read the courses saved on antivergil.cc (classId + code only) when an antivergil.cc tab is open
  plannerSync: true, // on Vergil, offer to add plan courses that are missing from My Planner (after confirmation)
  seatAlerts: false, // show antivergil.cc seat alerts as notifications (needs a linked account and the notifications permission)
};

export async function getSettings() {
  const saved = await local.get(KEYS.settings, {});
  const settings = { ...DEFAULT_SETTINGS, ...saved };
  if (!TERMS.includes(settings.term)) settings.term = DEFAULT_TERM;
  if (!["light", "dark", "system"].includes(settings.theme)) settings.theme = "system";
  return settings;
}

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await local.set(KEYS.settings, next);
  return next;
}

const brief = (course) => ({ code: course.code, title: course.title || null });

export async function getRecent() {
  return (await local.get(KEYS.recent, [])).filter((item) => item?.code);
}

export async function pushRecent(course) {
  const list = (await getRecent()).filter((item) => item.code !== course.code);
  list.unshift({ ...brief(course), at: Date.now() });
  await local.set(KEYS.recent, list.slice(0, 12));
}

export async function getFavorites() {
  return (await local.get(KEYS.favorites, [])).filter((item) => item?.code);
}

export async function toggleFavorite(course) {
  const list = await getFavorites();
  const exists = list.some((item) => item.code === course.code);
  const next = exists ? list.filter((item) => item.code !== course.code) : [brief(course), ...list].slice(0, 200);
  await local.set(KEYS.favorites, next);
  return !exists;
}

export async function getPlan(term) {
  const plans = await local.get(KEYS.plans, {});
  return plans[term] ? cleanPlan(plans[term]) : emptyPlan();
}

/** Replaces a term's plan (used by sync with the server's copy). */
export function savePlan(term, plan) {
  return writePlan(term, cleanPlan(plan));
}

async function writePlan(term, plan) {
  const plans = await local.get(KEYS.plans, {});
  plans[term] = plan;
  await local.set(KEYS.plans, plans);
  return plan;
}

export async function addToPlan(term, section) {
  return writePlan(term, addSection(await getPlan(term), section));
}

export async function removeFromPlan(term, section) {
  return writePlan(term, removeSection(await getPlan(term), section));
}

export async function clearKeys(keys) {
  await local.remove(keys);
}
