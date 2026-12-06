// Runs only on https://antivergil.cc/* (registered at runtime while "Use my plan from
// antivergil.cc" is on). It reads the courses you saved on the website — for each term only each
// section's classId and course code — and hands them to this extension's background. Nothing else
// on the page is read (no profile, grades, notes or sign-in token), and nothing is sent to a server.
// The website keeps the plan per signed-in account under "antivergil-profile-v1:<account>:schedules";
// the account key is used only to find that entry and never leaves this page.
(() => {
  if (window.__vergilExtensionSitePlan) return;
  window.__vergilExtensionSitePlan = true;

  let last = "";
  let alive = true;

  function read() {
    let user = null;
    try { user = JSON.parse(localStorage.getItem("cu-auth-user") || "null"); } catch { /* not signed in */ }
    const account = String(user?.email || "").trim().toLowerCase();
    if (!account) return { signedIn: false, schedules: {} };
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(`antivergil-profile-v1:${account}:schedules`) || "{}") || {}; } catch { raw = {}; }
    const schedules = {};
    for (const [term, list] of Object.entries(raw)) {
      if (!/^\d{4}-(Spring|Summer|Fall)$/.test(term) || !Array.isArray(list)) continue;
      schedules[term] = list.slice(0, 100).map((s) => ({ classId: String(s?.classId || ""), code: String(s?.code || "") }));
    }
    return { signedIn: true, schedules };
  }

  function check() {
    if (!alive || document.hidden) return;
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
