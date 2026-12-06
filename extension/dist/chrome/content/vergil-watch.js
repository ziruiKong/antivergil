// Runs only on https://vergil.columbia.edu/* and only after the user grants access to Columbia
// websites in Settings (registered at runtime, never declared in the manifest).
// It reads course identifiers, the open section's number and call number, and the term from
// the URL. Nothing else (no names, registration status or "My Planner" contents) is read, and
// the report goes only to this extension's background, never to a server.
(() => {
  if (window.__vergilExtensionWatch) return;
  window.__vergilExtensionWatch = true;

  const CODE = /^[A-Z]{2,5}\d{4}[A-Z]{0,2}$/;
  const text = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  let last = "";
  let timer = 0;

  function collect() {
    // Search results are Angular Material panels: <mat-expansion-panel class="panel-course">
    // with the code in <span class="identifier">; the open one has .mat-expanded.
    const panels = [...document.querySelectorAll("mat-expansion-panel.panel-course")];
    const codeOf = (panel) => {
      const value = text(panel.querySelector(".identifier"));
      return CODE.test(value) ? value : null;
    };
    const visible = panels.map(codeOf).filter(Boolean);
    const open = panels.find((panel) => panel.classList.contains("mat-expanded") && codeOf(panel));
    let focus = null;
    if (open) {
      const row = open.querySelector("tr.expanded-row") || open.querySelector("tr.mat-row");
      focus = {
        code: codeOf(open),
        section: text(row?.querySelector(".cdk-column-section")) || null,
        callNumber: text(row?.querySelector(".cdk-column-class_no")) || null,
      };
    }
    const term = new URL(location.href).searchParams.get("term");
    return { term, focus, visible };
  }

  function report() {
    timer = 0;
    let data;
    try { data = collect(); } catch { return; }
    const key = JSON.stringify(data);
    if (key === last) return;
    last = key;
    try {
      chrome.runtime.sendMessage({ type: "vergil-page", report: data }).catch(() => {});
    } catch {
      // Extension was reloaded; this copy of the script is orphaned.
      observer.disconnect();
    }
  }

  const schedule = () => { if (!timer) timer = setTimeout(report, 400); };
  const observer = new MutationObserver(schedule);
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("popstate", schedule);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { last = ""; schedule(); } });
  schedule();
})();
