// Shareable Planner plans: the plan travels inside the link's fragment (/planner/#plan=…), so it is
// never uploaded and needs no account. Opening a link shows the plan next to yours, semester by
// semester (matched by term) and requirement by requirement, with "add the courses I'm missing" and
// "use this plan".
//
// The page supplies its data and actions through configure(host); see app.js (planShareHost).
(() => {
  const VERSION = 1;
  const MAX_SEMESTERS = 12;
  const MAX_PER_SEMESTER = 16;
  const CODE = /^[A-Z]{2,5} ?[A-Z]{0,2}\d{3,5}[A-Z]?$/;
  const TERM = /^(\d{4})-(Spring|Fall)$/;
  let host = null;
  // The app's router rewrites the URL to the bare path on load, dropping the fragment, so the link
  // is captured here, before app.js runs.
  const LINK = /^#plan=([\w-]+)$/;
  let pending = LINK.test(location.hash) ? location.hash : "";

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const normCode = (code) => String(code || "").normalize("NFKC").replace(/\s+/g, " ").trim().toUpperCase();

  /* ---------- encoding ---------- */

  function toBase64Url(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function fromBase64Url(value) {
    const padded = String(value).replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    return new TextDecoder().decode(Uint8Array.from(binary, (ch) => ch.charCodeAt(0)));
  }

  /** A clean plan, or null: { name, startTerm, programId, semesters: string[][] }. */
  function cleanPlan(value) {
    if (!value || typeof value !== "object" || !Array.isArray(value.s)) return null;
    const seen = new Set();
    const semesters = value.s.slice(0, MAX_SEMESTERS).map((list) => (Array.isArray(list) ? list : [])
      .map(normCode).filter((code) => CODE.test(code) && !seen.has(code) && seen.add(code)).slice(0, MAX_PER_SEMESTER));
    while (semesters.length > 1 && !semesters.at(-1).length) semesters.pop();
    if (!semesters.some((list) => list.length)) return null;
    return {
      name: String(value.n || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40),
      startTerm: TERM.test(String(value.t || "")) ? value.t : "",
      programId: /^[\w-]{1,80}$/.test(String(value.p || "")) ? value.p : "",
      semesters,
    };
  }

  function encode(plan) {
    const semesters = plan.semesters.map((list) => [...list]);
    while (semesters.length > 1 && !semesters.at(-1).length) semesters.pop();
    const body = { v: VERSION, s: semesters };
    if (plan.name) body.n = plan.name;
    if (plan.startTerm) body.t = plan.startTerm;
    if (plan.programId) body.p = plan.programId;
    return toBase64Url(JSON.stringify(body));
  }

  function decode(value) {
    try {
      if (!value || value.length > 12000) return null;
      return cleanPlan(JSON.parse(fromBase64Url(value)));
    } catch {
      return null;
    }
  }

  /* ---------- comparison ---------- */

  function termOf(index, startTerm) {
    const match = String(startTerm || "").match(TERM);
    if (!match) return "";
    let year = Number(match[1]);
    let spring = match[2] === "Spring";
    for (let i = 0; i < index; i += 1) {
      if (spring) spring = false;
      else { spring = true; year += 1; }
    }
    return `${year}-${spring ? "Spring" : "Fall"}`;
  }
  const termOrder = (term) => { const m = term.match(TERM); return m ? Number(m[1]) * 2 + (m[2] === "Fall" ? 1 : 0) : Infinity; };

  /**
   * Side by side by term (by semester number when a plan has no start term).
   * @returns {{ rows: { key, label, both, theirs, mine }[], shared, theirsOnly, mineOnly, overlap }}
   */
  function compare(mine, theirs) {
    const keyed = (plan) => {
      const map = new Map();
      plan.semesters.forEach((codes, index) => {
        if (!codes.length) return;
        const term = plan.startTerm && mine.startTerm && theirs.startTerm ? termOf(index, plan.startTerm) : "";
        const key = term || `sem-${index + 1}`;
        map.set(key, [...(map.get(key) || []), ...codes]);
      });
      return map;
    };
    const a = keyed(mine);
    const b = keyed(theirs);
    const allMine = new Set([...a.values()].flat());
    const allTheirs = new Set([...b.values()].flat());
    const keys = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => {
      const sx = x.startsWith("sem-"), sy = y.startsWith("sem-");
      if (sx || sy) return Number(x.slice(4)) - Number(y.slice(4)) || (sx ? 1 : -1);
      return termOrder(x) - termOrder(y);
    });
    const rows = keys.map((key) => {
      const m = a.get(key) || [];
      const t = b.get(key) || [];
      return {
        key,
        both: t.filter((code) => m.includes(code)),
        theirs: t.filter((code) => !m.includes(code)),
        mine: m.filter((code) => !t.includes(code)),
        // Same course, different semester: worth pointing out rather than calling it missing.
        movedTheirs: t.filter((code) => !m.includes(code) && allMine.has(code)),
        movedMine: m.filter((code) => !t.includes(code) && allTheirs.has(code)),
      };
    });
    const shared = [...allTheirs].filter((code) => allMine.has(code));
    const union = new Set([...allMine, ...allTheirs]);
    return {
      rows,
      shared,
      theirsOnly: [...allTheirs].filter((code) => !allMine.has(code)),
      mineOnly: [...allMine].filter((code) => !allTheirs.has(code)),
      overlap: union.size ? shared.length / union.size : 0,
    };
  }

  /** Their courses you don't have, placed in your semester of the same term (or number). */
  function mergeMissing(mine, theirs) {
    const result = mine.semesters.map((list) => [...list]);
    const have = new Set(result.flat());
    const added = [];
    const skipped = [];
    const useTerms = Boolean(mine.startTerm && theirs.startTerm);
    theirs.semesters.forEach((codes, index) => {
      let target = index;
      if (useTerms) {
        const term = termOf(index, theirs.startTerm);
        target = Array.from({ length: MAX_SEMESTERS }, (_, i) => i).find((i) => termOf(i, mine.startTerm) === term);
      }
      for (const code of codes) {
        if (have.has(code)) continue;
        if (target == null || target < 0 || target >= MAX_SEMESTERS) { skipped.push(code); continue; }
        while (result.length <= target) result.push([]);
        if (result[target].length >= MAX_PER_SEMESTER) { skipped.push(code); continue; }
        result[target].push(code);
        have.add(code);
        added.push(code);
      }
    });
    return { semesters: result, added, skipped };
  }

  /* ---------- sheets ---------- */

  function sheet(id, label) {
    let dialog = document.getElementById(id);
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = id;
      dialog.className = "vg-sheet ps-share-sheet";
      dialog.setAttribute("aria-labelledby", `${id}-title`);
      dialog.addEventListener("click", (event) => { if (event.target === dialog || event.target.closest("[data-sp-close]")) dialog.close(); });
      document.body.append(dialog);
    }
    dialog.dataset.label = label;
    return dialog;
  }

  function linkFor(plan) {
    return `${location.origin}/planner/#plan=${encode(plan)}`;
  }

  function openShare() {
    const plan = host.plan();
    if (!plan.semesters.some((list) => list.length)) { host.toast("Add courses to your semesters first."); return; }
    const dialog = sheet("plan-share-sheet", "share");
    const name = host.defaultName() || "";
    const count = plan.semesters.flat().length;
    dialog.innerHTML = `<form method="dialog" class="vg-body">
      <header><h2 id="plan-share-sheet-title">Share plan</h2><button type="button" class="vg-x" data-sp-close aria-label="Close">×</button></header>
      <p class="vg-note">${count} course${count === 1 ? "" : "s"} in ${plan.semesters.filter((list) => list.length).length} semester${plan.semesters.filter((list) => list.length).length === 1 ? "" : "s"}${plan.startTerm ? `, starting ${esc(host.termLabel(plan.startTerm))}` : ""}. Whoever opens the link sees it next to their own plan.</p>
      <label class="sp-field"><span>Name on the plan</span><input type="text" maxlength="40" value="${esc(name)}" placeholder="Optional" data-sp-name></label>
      <div class="sp-link"><input type="text" readonly data-sp-link aria-label="Share link"><button type="button" class="vg-btn" data-sp-copy>Copy link</button></div>
      <p class="vg-note">The plan is stored in the link itself; nothing is uploaded. Anyone with the link can see these course codes.</p>
    </form>`;
    const input = dialog.querySelector("[data-sp-link]");
    const nameInput = dialog.querySelector("[data-sp-name]");
    const update = () => { input.value = linkFor({ ...plan, name: nameInput.value.trim() }); };
    update();
    nameInput.addEventListener("input", update);
    dialog.querySelector("[data-sp-copy]").addEventListener("click", async (event) => {
      update();
      try {
        await navigator.clipboard.writeText(input.value);
        event.currentTarget.textContent = "Copied";
      } catch {
        input.select();
        host.toast("Select the link and copy it.");
      }
    });
    if (!dialog.open) dialog.showModal();
    input.focus();
    input.select();
  }

  function chips(codes, kind, moved = []) {
    return codes.map((code) => (moved.includes(code)
      ? `<span class="sp-chip is-moved" title="In the other plan too, in a different semester">${esc(code)}</span>`
      : `<span class="sp-chip is-${kind}">${esc(code)}</span>`)).join("");
  }

  async function openCompare(theirs) {
    const dialog = sheet("plan-compare-sheet", "compare");
    const mine = host.plan();
    const result = compare(mine, theirs);
    const who = theirs.name ? esc(theirs.name) : "Shared plan";
    const mineEmpty = !mine.semesters.some((list) => list.length);
    const rowLabel = (key) => key.startsWith("sem-") ? `Sem ${key.slice(4)}` : esc(host.termLabel(key));
    const rows = result.rows.map((row) => `<tr>
        <th scope="row">${rowLabel(row.key)}</th>
        <td>${chips(row.both, "both")}${chips(row.theirs, "theirs", row.movedTheirs)}</td>
        <td>${chips(row.both, "both")}${chips(row.mine, "mine", row.movedMine)}</td>
      </tr>`).join("");
    dialog.innerHTML = `<form method="dialog" class="vg-body sp-compare">
      <header><h2 id="plan-compare-sheet-title">${who}</h2><button type="button" class="vg-x" data-sp-close aria-label="Close">×</button></header>
      <p class="vg-note">${theirs.semesters.flat().length} courses${theirs.startTerm ? ` · starts ${esc(host.termLabel(theirs.startTerm))}` : ""}${theirs.programId ? ` · ${esc(host.programName(theirs.programId) || theirs.programId)}` : ""}</p>
      ${mineEmpty ? "" : `<div class="sp-stats">
        <span><b>${result.shared.length}</b> in both</span>
        <span><b>${result.theirsOnly.length}</b> only theirs</span>
        <span><b>${result.mineOnly.length}</b> only yours</span>
        <span><b>${Math.round(result.overlap * 100)}%</b> overlap</span>
      </div>`}
      <div class="sp-audit" data-sp-audit></div>
      <div class="sp-table-wrap"><table class="sp-table">
        <thead><tr><th></th><th>${who}</th><th>Yours</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <p class="sp-legend"><span class="sp-chip is-both">In both</span><span class="sp-chip is-theirs">Only theirs</span><span class="sp-chip is-mine">Only yours</span>${result.rows.some((row) => row.movedTheirs.length) ? '<span class="sp-chip is-moved">Different semester</span>' : ""}</p>
      <footer>
        <button type="button" class="vg-btn is-quiet" data-sp-close>Close</button>
        ${mineEmpty ? "" : `<button type="button" class="vg-btn is-quiet" data-sp-merge ${result.theirsOnly.length ? "" : "disabled"}>Add their ${result.theirsOnly.length} to mine</button>`}
        <button type="button" class="vg-btn" data-sp-use>Use this plan</button>
      </footer>
    </form>`;
    dialog.querySelector("[data-sp-merge]")?.addEventListener("click", () => {
      const merged = mergeMissing(mine, theirs);
      host.setSemesters(merged.semesters, mine.startTerm);
      host.toast(merged.added.length
        ? `Added ${merged.added.length} course${merged.added.length === 1 ? "" : "s"}${merged.skipped.length ? `; ${merged.skipped.length} had no matching semester` : ""}.`
        : "Nothing to add.");
      dialog.close();
    });
    dialog.querySelector("[data-sp-use]").addEventListener("click", () => {
      if (!mineEmpty && !window.confirm("Replace your semesters with this plan? Your current semesters will be overwritten.")) return;
      host.setSemesters(theirs.semesters, theirs.startTerm, theirs.programId);
      host.toast("Plan copied into your semesters.");
      dialog.close();
    });
    dialog.addEventListener("close", () => host.clearHash(), { once: true });
    if (!dialog.open) dialog.showModal();
    // Requirements: both plans against the shared plan's program (or yours).
    const programId = theirs.programId || mine.programId;
    const auditHost = dialog.querySelector("[data-sp-audit]");
    if (!programId || !auditHost) return;
    const [theirsAudit, mineAudit] = await Promise.all([host.audit(programId, theirs.semesters.flat()), mineEmpty ? null : host.audit(programId, mine.semesters.flat())]);
    if (!theirsAudit || !auditHost.isConnected) return;
    const groups = theirsAudit.groups.map((group, i) => {
      const yours = mineAudit?.groups[i];
      const mark = (met) => (met ? `<i class="is-met" aria-label="Covered">✓</i>` : `<i aria-label="Not covered">–</i>`);
      return `<li><span>${esc(group.label)}</span>${mark(group.met)}${mineAudit ? mark(yours?.met) : ""}</li>`;
    }).join("");
    auditHost.innerHTML = `<h3>Requirements the plan covers <small>${esc(theirsAudit.program.name)}</small></h3>
      <ul class="sp-groups${mineAudit ? " has-mine" : ""}"><li class="sp-groups-head"><span></span><b>Theirs ${theirsAudit.groupsMet}/${theirsAudit.groupCount}</b>${mineAudit ? `<b>Yours ${mineAudit.groupsMet}/${mineAudit.groupCount}</b>` : ""}</li>${groups}</ul>
      <p class="vg-note">Planned courses only (no completed courses), so both plans are judged the same way. Unofficial.</p>`;
  }

  /** Opens the comparison when the URL carries #plan=…; returns whether it did. */
  function hasLink() {
    return LINK.test(location.hash) || Boolean(pending);
  }

  function openFromHash() {
    if (!host) return false;
    const match = (LINK.test(location.hash) ? location.hash : pending).match(LINK);
    pending = "";
    if (!match) return false;
    const plan = decode(match[1]);
    if (!plan) { host.toast("This plan link is incomplete or damaged."); host.clearHash(); return false; }
    openCompare(plan);
    return true;
  }

  function configure(next) { host = next; }

  window.AntivergilPlanShare = { configure, encode, decode, compare, mergeMissing, termOf, linkFor, openShare, openCompare, openFromHash, hasLink };
})();
