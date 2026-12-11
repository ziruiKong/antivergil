// Runs only on https://antivergil.cc/* (registered at runtime while "Use my plan from
// antivergil.cc" is on). It reads the courses you saved on the website — for each term only each
// section's classId and course code — and hands them to this extension's background. Nothing else
// on the page is read (no profile, grades, notes or sign-in token), and nothing is sent to a server.
// The website keeps, per signed-in account, the schedule under "antivergil-profile-v1:<account>:schedules"
// and the Planner semesters it resolved to sections under "…:planner-sections"; the account key is
// used only to find those entries and never leaves this page. The page is told the sync is on
// (data-antivergil-vergil-sync on <html>) so its "Send to Vergil" sheet can say so.
(() => {
  if (window.__vergilExtensionSitePlan) return;
  window.__vergilExtensionSitePlan = true;

  let last = "";
  let alive = true;

  function read() {
    let user = null;
    try { user = JSON.parse(localStorage.getItem("cu-auth-user") || "null"); } catch { /* not signed in */ }
    const account = String(user?.email || "").trim().toLowerCase();
    if (!account) return { signedIn: false, schedules: {}, planner: {} };
    const terms = (key) => {
      let raw = {};
      try { raw = JSON.parse(localStorage.getItem(`antivergil-profile-v1:${account}:${key}`) || "{}") || {}; } catch { raw = {}; }
      const out = {};
      for (const [term, list] of Object.entries(raw)) {
        if (!/^\d{4}-(Spring|Summer|Fall)$/.test(term) || !Array.isArray(list)) continue;
        out[term] = list.slice(0, 100).map((s) => ({ classId: String(s?.classId || ""), code: String(s?.code || "") }));
      }
      return out;
    };
    return { signedIn: true, schedules: terms("schedules"), planner: terms("planner-sections") };
  }

  function check() {
    if (!alive || document.hidden) return;
    document.documentElement.dataset.antivergilVergilSync = "on";
    const plan = read();
    const key = JSON.stringify(plan);
    if (key === last) return;
    last = key;
    try {
      chrome.runtime.sendMessage({ type: "site-plan", plan }).catch(() => {});
    } catch {
      alive = false; // the extension was reloaded; this copy is orphaned
    }
  }

  // The site saves in this same tab (no "storage" event), so look again every few seconds while visible.
  setInterval(check, 3000);
  window.addEventListener("storage", check);
  document.addEventListener("visibilitychange", check);
  check();
})();
