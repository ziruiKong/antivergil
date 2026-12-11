/* Data report review (admins). Lists the "something looks wrong" reports students send from course
   pages, grouped by section and field, next to what the data says now. Reviewers mark a group
   confirmed (the report is right, fix pending), fixed, or dismissed, with an optional note the
   reporters can see. API: netlify/functions/data-reports.mjs (?review GET, PATCH). */
(function () {
  "use strict";
  const root = document.querySelector("#rv-root");
  const toastNode = document.querySelector("[data-rv-toast]");
  const cloud = window.AntivergilScheduleCloud;
  const FIELDS = { seats: "Seats", time: "Time", location: "Room", instructor: "Instructor", prerequisites: "Prerequisites", description: "Description", restrictions: "Restrictions", other: "Other" };
  const TABS = [["open", "Open"], ["confirmed", "Confirmed"], ["fixed", "Fixed"], ["dismissed", "Dismissed"], ["all", "All"]];
  const DAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const filters = { status: "open", field: "", term: "", q: "" };
  let data = { reports: [], counts: {} };
  const catalogs = new Map(); // term → Promise<Map(callNumber → section)>
  let toastTimer = 0;

  const esc = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const toast = (message) => {
    clearTimeout(toastTimer);
    toastNode.textContent = message;
    toastNode.hidden = false;
    toastTimer = setTimeout(() => { toastNode.hidden = true; }, 2600);
  };
  const ago = (iso) => {
    const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (!Number.isFinite(minutes)) return "";
    if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
    if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h ago`;
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };
  const clock = (minutes) => {
    if (!Number.isFinite(minutes)) return "";
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
  };
  const slug = (code) => String(code).trim().toLowerCase().replace(/\s+/g, "-");

  let user = null;
  try { user = JSON.parse(localStorage.getItem("cu-auth-user") || "null"); } catch {}
  if (!user?.email || !cloud?.enabled) {
    root.innerHTML = `<div class="rv-card rv-gate"><h2>Sign in to review reports</h2><p>This page is for site admins.</p><a class="rv-btn is-primary" href="/login/?next=%2Freports%2F">Sign in</a></div>`;
    return;
  }
  document.querySelector("[data-rv-account]").textContent = user.name || user.email;

  function catalogFor(term) {
    if (!catalogs.has(term)) {
      catalogs.set(term, fetch(`/data/courses-${encodeURIComponent(term)}.json`)
        .then((response) => (response.ok ? response.json() : []))
        .then((rows) => new Map((Array.isArray(rows) ? rows : []).map((section) => [String(section.callNumber), section])))
        .catch(() => new Map()));
    }
    return catalogs.get(term);
  }

  function nowLine(field, section) {
    if (!section) return "";
    const parts = [];
    if (field === "seats" || field === "other") {
      if (Number.isInteger(section.enrolled) && Number.isInteger(section.capacity)) parts.push(`${section.enrolled}/${section.capacity} seats`);
    }
    if (field === "time" || field === "other") {
      const days = (section.days || []).map((day) => DAYS[day]).join("/");
      if (section.start != null) parts.push(`${days} ${clock(section.start)}–${clock(section.end)}`);
    }
    if ((field === "location" || field === "other") && section.location) parts.push(String(section.location).slice(0, 90));
    if ((field === "instructor" || field === "other") && section.instructor) parts.push(section.instructor);
    if (["prerequisites", "description", "restrictions"].includes(field)) parts.push(section.title || "");
    return parts.filter(Boolean).join(" · ");
  }

  function shownLine(shown = {}) {
    const parts = [];
    if (Number.isInteger(shown.enrolled) && Number.isInteger(shown.capacity)) parts.push(`${shown.enrolled}/${shown.capacity} seats`);
    for (const key of ["meets", "location", "instructor"]) if (shown[key]) parts.push(shown[key]);
    return parts.join(" · ");
  }

  // One card per section + field: several students reporting the same thing are one decision.
  function groups(reports) {
    const map = new Map();
    for (const report of reports) {
      const callNumber = String(report.callNumber || "");
      const key = [report.term, report.code, callNumber, report.field].join("|");
      if (!map.has(key)) map.set(key, { key, term: report.term, code: report.code, callNumber, field: report.field, reports: [] });
      map.get(key).reports.push(report);
    }
    return [...map.values()].sort((a, b) => b.reports.length - a.reports.length
      || Date.parse(b.reports[0].createdAt) - Date.parse(a.reports[0].createdAt));
  }

  async function load() {
    root.querySelector(".rv-list")?.classList.add("is-loading");
    try {
      data = await cloud.dataReportReview(user, filters);
      render();
    } catch (error) {
      if (error.status === 403) {
        root.innerHTML = `<div class="rv-card rv-gate"><h2>Admins only</h2><p>${esc(user.email)} can't review data reports. Ask the site owner to add your account to ANTIVERGIL_PLAZA_ADMINS.</p><a class="rv-btn" href="/">Back to Antivergil</a></div>`;
        return;
      }
      root.innerHTML = `<div class="rv-card rv-gate"><h2>Reports could not load</h2><p>${esc(error.message || "Try again.")}</p><button class="rv-btn" type="button" data-rv-retry>Try again</button></div>`;
      root.querySelector("[data-rv-retry]").addEventListener("click", load);
    }
  }

  function render() {
    const list = groups(data.reports || []);
    const terms = [...new Set((data.reports || []).map((report) => report.term).concat(filters.term ? [filters.term] : []))].sort().reverse();
    const counts = data.counts || {};
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    root.innerHTML = `
      <div class="rv-toolbar">
        <div class="rv-tabs" role="tablist" aria-label="Status">
          ${TABS.map(([id, label]) => `<button type="button" role="tab" aria-selected="${filters.status === id}" data-rv-tab="${id}">${label}<em>${id === "all" ? total : counts[id] || 0}</em></button>`).join("")}
        </div>
        <div class="rv-filters">
          <input type="search" placeholder="Course code" value="${esc(filters.q)}" data-rv-q aria-label="Filter by course code">
          <select data-rv-field aria-label="Field"><option value="">All fields</option>${Object.entries(FIELDS).map(([id, label]) => `<option value="${id}"${filters.field === id ? " selected" : ""}>${label}</option>`).join("")}</select>
          <select data-rv-term aria-label="Term"><option value="">All terms</option>${terms.map((term) => `<option${filters.term === term ? " selected" : ""}>${esc(term)}</option>`).join("")}</select>
        </div>
      </div>
      <p class="rv-sum">${list.length} ${list.length === 1 ? "issue" : "issues"} · ${(data.reports || []).length} ${(data.reports || []).length === 1 ? "report" : "reports"}</p>
      <div class="rv-list">${list.length ? list.map(groupMarkup).join("") : `<p class="rv-empty">Nothing ${filters.status === "all" ? "" : `${filters.status} `}here.</p>`}</div>`;
    bind();
    fillNow(list);
  }

  function groupMarkup(group) {
    const first = group.reports[0];
    const statuses = [...new Set(group.reports.map((report) => report.status))];
    const status = statuses.length === 1 ? statuses[0] : "mixed";
    const query = new URLSearchParams({ term: group.term, ...(group.callNumber ? { section: group.callNumber } : {}) });
    const notes = group.reports.filter((report) => report.note);
    return `<article class="rv-card rv-group" data-rv-group="${esc(group.key)}">
      <header>
        <div class="rv-title">
          <a href="/course/${esc(slug(group.code))}/?${query}" target="_blank" rel="noopener"><b>${esc(group.code)}</b></a>
          <span>${esc(group.term)}${group.callNumber ? ` · call ${esc(group.callNumber)}` : ""}</span>
        </div>
        <span class="rv-pill is-${esc(group.field)}">${esc(FIELDS[group.field] || group.field)}</span>
        <span class="rv-status is-${status}">${status === "mixed" ? "Mixed" : status[0].toUpperCase() + status.slice(1)}</span>
      </header>
      <dl class="rv-compare">
        <div><dt>Students saw</dt><dd>${esc(shownLine(first.shown) || "—")}${first.dataThrough ? `<small>data through ${esc(first.dataThrough)}</small>` : ""}</dd></div>
        <div><dt>Data now</dt><dd data-rv-now="${esc(group.term)}|${esc(group.callNumber)}|${esc(group.field)}">…</dd></div>
      </dl>
      ${notes.length ? `<ul class="rv-notes">${notes.slice(0, 6).map((report) => `<li>“${esc(report.note)}”<small>${ago(report.createdAt)}</small></li>`).join("")}${notes.length > 6 ? `<li class="rv-more">+${notes.length - 6} more</li>` : ""}</ul>` : ""}
      <p class="rv-meta">${group.reports.length} ${group.reports.length === 1 ? "student" : "students"} · first ${ago(group.reports.at(-1).createdAt)}${first.reviewNote ? ` · Note: ${esc(first.reviewNote)}` : ""}</p>
      <footer>
        <input type="text" maxlength="500" placeholder="Note for the reporters (optional)" data-rv-note aria-label="Review note">
        ${status !== "confirmed" ? `<button type="button" class="rv-btn" data-rv-set="confirmed">Confirm</button>` : ""}
        ${status !== "fixed" ? `<button type="button" class="rv-btn is-primary" data-rv-set="fixed">Fixed</button>` : ""}
        ${status !== "dismissed" ? `<button type="button" class="rv-btn is-quiet" data-rv-set="dismissed">Dismiss</button>` : ""}
        ${status !== "open" ? `<button type="button" class="rv-btn is-quiet" data-rv-set="open">Reopen</button>` : ""}
        ${group.callNumber && /^\d{4}-(Spring|Summer|Fall)$/.test(group.term) ? `<a class="rv-link" href="https://vergil.columbia.edu/vergil/class/${group.term.slice(0, 4)}${({ Spring: 1, Summer: 2, Fall: 3 })[group.term.split("-")[1]]}/${esc(group.callNumber)}" target="_blank" rel="noopener">Vergil ↗</a>` : ""}
      </footer>
    </article>`;
  }

  async function fillNow(list) {
    for (const group of list) {
      const cell = root.querySelector(`[data-rv-now="${CSS.escape(`${group.term}|${group.callNumber}|${group.field}`)}"]`);
      if (!cell) continue;
      const catalog = await catalogFor(group.term);
      const section = catalog.get(String(group.callNumber));
      cell.textContent = section ? nowLine(group.field, section) || "—" : group.callNumber ? "Section not in the current data" : "No section given";
    }
  }

  function bind() {
    root.querySelectorAll("[data-rv-tab]").forEach((tab) => tab.addEventListener("click", () => { filters.status = tab.dataset.rvTab; load(); }));
    let timer = 0;
    root.querySelector("[data-rv-q]").addEventListener("input", (event) => {
      clearTimeout(timer);
      timer = setTimeout(() => { filters.q = event.target.value.trim(); load(); }, 300);
    });
    root.querySelector("[data-rv-field]").addEventListener("change", (event) => { filters.field = event.target.value; load(); });
    root.querySelector("[data-rv-term]").addEventListener("change", (event) => { filters.term = event.target.value; load(); });
    root.querySelectorAll("[data-rv-group]").forEach((card) => {
      const group = groups(data.reports).find((item) => item.key === card.dataset.rvGroup);
      card.querySelectorAll("[data-rv-set]").forEach((button) => button.addEventListener("click", async () => {
        const status = button.dataset.rvSet;
        card.querySelectorAll("button").forEach((item) => { item.disabled = true; });
        try {
          await cloud.dataReportUpdate(user, { ids: group.reports.map((report) => report.id), status, note: card.querySelector("[data-rv-note]").value.trim() });
          toast(`${group.code} marked ${status}.`);
          await load();
        } catch (error) {
          card.querySelectorAll("button").forEach((item) => { item.disabled = false; });
          toast(error.message || "Could not update the report.");
        }
      }));
    });
  }

  load();
})();
