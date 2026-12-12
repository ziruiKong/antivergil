// Registration-day assistant (Planner → Registration).
// For each section in the user's schedule: seats now, the forecast chance it ends full, and, when it
// is full or about to be, the odds a seat opens again (data/forecast-model.json → seatOpenings: how
// often full sections reopened at the same point of past registrations) and conflict-free backups:
// other sections of the same course, then similar courses with open seats. One click swaps a backup
// in or turns on seat alerts.
//
// The page supplies its data and actions through configure(host); see app.js (registrationDayHost).
(() => {
  const DAY_MS = 86400000;
  const SUPPORT = /^(RECITATION|LABORATORY|LAB|DISCUSSION)$/i;
  const DAY_SHORT = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  let host = null;
  let renderId = 0;
  let watchState = { loaded: false, set: new Set() };

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const pct = (value) => `${Math.round(value * 100)}%`;
  // Same title clean-up as the Lab (lab.js): no stray trailing letter, ALL-CAPS titles in title case.
  const niceTitle = (title) => (typeof labNiceTitle === "function" ? labNiceTitle(title) : String(title || ""));
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const isSupport = (section) => SUPPORT.test(String(section?.type || ""));

  function overlaps(a, b) {
    if (a.start == null || b.start == null || a.end == null || b.end == null) return false;
    return (a.days || []).some((day) => (b.days || []).includes(day)) && a.start < b.end && b.start < a.end;
  }

  function seatsOf(section) {
    const enrolled = Number(section?.enrolled);
    const capacity = Number(section?.capacity);
    if (!Number.isFinite(enrolled) || !Number.isFinite(capacity) || capacity <= 0) return null;
    return { enrolled, capacity, open: Math.max(0, capacity - enrolled) };
  }

  function statusOf(seats) {
    if (!seats) return "unknown";
    if (seats.open <= 0) return "full";
    if (seats.open <= Math.max(2, Math.ceil(seats.capacity * 0.1))) return "tight";
    return "open";
  }

  function meetingLabel(section) {
    const days = (section.days || []).map((day) => DAY_SHORT[day] || "").filter(Boolean).join(" ");
    const time = section.startLabel && section.endLabel ? `${section.startLabel}–${section.endLabel}` : "";
    return [days, time].filter(Boolean).join(" ") || "Time TBA";
  }

  /** Where registration stands, in the forecast model's day count (day 0 = registration opened). */
  function registrationClock(model, now = Date.now()) {
    if (!model?.opening) return null;
    const opened = Date.parse(`${model.opening}T00:00:00`);
    if (!Number.isFinite(opened)) return null;
    const day = Math.floor((now - opened) / DAY_MS);
    return {
      day,
      relToClasses: day - model.classesStart,
      classesStart: new Date(opened + model.classesStart * DAY_MS),
      dropDeadline: new Date(opened + model.dropDeadline * DAY_MS),
      daysToClasses: model.classesStart - day,
      daysToDrop: model.dropDeadline - day,
    };
  }

  /** Past odds that a full section of this size reopens, at this point of registration. */
  function reopenOdds(model, clock, capacity) {
    const table = model?.seatOpenings;
    if (!table || !clock || !Number.isFinite(capacity)) return null;
    const rel = clock.relToClasses;
    const phase = table.phases.findIndex(([, lo, hi]) => (lo == null || rel >= lo) && (hi == null || rel <= hi));
    const size = table.sizes.findIndex(([, lo, hi]) => capacity >= lo && (hi == null || capacity <= hi));
    if (phase < 0 || size < 0) return null;
    const [observations, withinWeek, byDropDeadline, medianDays] = table.cells[phase][size];
    if (!observations || observations < 50) return null;
    return { observations, withinWeek, byDropDeadline, medianDays, phase: table.phases[phase][0], size: table.sizes[size][0], terms: table.terms || [] };
  }

  function forecastFor(model, section) {
    const row = model?.sections?.[String(section.callNumber || "")];
    if (!row) return null;
    return { chanceFull: row[9], atDrop: { low: row[6], likely: row[7], high: row[8] } };
  }

  function sectionSummary(section, model) {
    const seats = seatsOf(section);
    const forecast = forecastFor(model, section);
    return {
      code: section.code, title: section.title || "", classId: section.classId, callNumber: String(section.callNumber || ""),
      type: section.type || "", meets: meetingLabel(section), instructor: section.instructor || "",
      seats, status: statusOf(seats), chanceFull: forecast?.chanceFull ?? null,
    };
  }

  /**
   * The whole check, as data (the panel and the AI tool both use it).
   * @returns {Promise<{term, clock, items: object[], counts: {full, tight, open, unknown}, forecastBuiltAt}>}
   */
  async function assess() {
    const h = host;
    if (!h) throw new Error("Registration assistant is not configured.");
    const term = h.term();
    const courses = h.courses();
    // Cross-listed sections can share a class id across subjects, so match on the code too.
    const sectionKey = (section) => `${section.classId}|${h.normCode(section.code)}`;
    const byClass = new Map(courses.map((course) => [sectionKey(course), course]));
    const live = h.schedule().map((section) => byClass.get(sectionKey(section)) || section);
    // Sections of one course: the page's index when it has one, else a scan of the catalog.
    const sectionsOf = (code) => (h.sectionsFor ? h.sectionsFor(code) : courses.filter((candidate) => h.normCode(candidate.code) === h.normCode(code)));
    let model = await h.forecast().catch(() => null);
    if (model && model.term !== term) model = null;
    const clock = registrationClock(model);
    const scheduledCodes = new Set(live.map((section) => h.normCode(section.code)));
    const items = [];
    for (let i = 0; i < live.length; i += 1) {
      const section = live[i];
      const others = live.filter((_, j) => j !== i);
      const fits = (candidate) => !others.some((other) => overlaps(candidate, other));
      const item = sectionSummary(section, model);
      const forecast = forecastFor(model, section);
      if (forecast) item.forecastAtDrop = forecast.atDrop;
      if (item.status === "full") item.reopen = reopenOdds(model, clock, item.seats.capacity);
      item.atRisk = item.status === "full" || item.status === "tight" || (item.chanceFull != null && item.chanceFull >= 60);
      if (item.atRisk) {
        const sameKind = (candidate) => isSupport(candidate) === isSupport(section)
          && (!isSupport(section) || String(candidate.type).toUpperCase() === String(section.type).toUpperCase());
        item.sameCourse = sectionsOf(section.code)
          .filter((candidate) => candidate.classId !== section.classId && sameKind(candidate))
          .map((candidate) => ({ candidate, seats: seatsOf(candidate) }))
          .filter(({ candidate, seats }) => seats && seats.open > 0 && fits(candidate))
          .sort((a, b) => b.seats.open - a.seats.open)
          .slice(0, 3)
          .map(({ candidate }) => ({ ...sectionSummary(candidate, model), fitsSchedule: true }));
        item.alternatives = [];
        if (!isSupport(section)) {
          const similar = await h.similar(section.code, 14).catch(() => []);
          for (const match of similar) {
            if (item.alternatives.length >= 3) break;
            const code = h.normCode(match.code);
            if (scheduledCodes.has(code) || match.crossListed) continue;
            const best = sectionsOf(code)
              .filter((candidate) => !isSupport(candidate) && h.allowed(candidate.code))
              .map((candidate) => ({ candidate, seats: seatsOf(candidate), forecast: forecastFor(model, candidate) }))
              .filter(({ candidate, seats }) => seats && seats.open > 0 && fits(candidate))
              .sort((a, b) => (a.forecast?.chanceFull ?? 50) - (b.forecast?.chanceFull ?? 50) || b.seats.open - a.seats.open)[0];
            if (best) item.alternatives.push({ ...sectionSummary(best.candidate, model), similarity: match.score, fitsSchedule: true });
          }
        }
      }
      items.push(item);
    }
    const counts = { full: 0, tight: 0, open: 0, unknown: 0 };
    for (const item of items) counts[item.status] += 1;
    return { term, clock, items, counts, forecastBuiltAt: model?.builtAt || null, oddsTerms: model?.seatOpenings?.terms || [] };
  }

  /* ---------- panel ---------- */

  function seatsHTML(item) {
    if (!item.seats) return `<span class="rd-seats is-unknown"><b>–</b><small>No seat data</small></span>`;
    const fill = Math.min(100, Math.round((item.seats.enrolled / item.seats.capacity) * 100));
    const label = item.status === "full" ? "Full" : `${item.seats.open} open`;
    return `<span class="rd-seats is-${item.status}" style="--fill:${fill}%"><b>${label}</b><small>${item.seats.enrolled}/${item.seats.capacity}</small><i aria-hidden="true"></i></span>`;
  }

  function oddsHTML(item, clock) {
    const bits = [];
    if (item.reopen) {
      const odds = item.reopen;
      bits.push(`<p class="rd-odds"><b>Chance a seat opens</b>
        <span class="rd-odds-figs"><span><em>${pct(odds.withinWeek)}</em> within a week</span><span><em>${pct(odds.byDropDeadline)}</em> by the drop deadline</span>${odds.medianDays != null ? `<span>usually after ~${plural(odds.medianDays, "day")}</span>` : ""}</span>
        <small>How often full sections with ${esc(odds.size.toLowerCase())} reopened at this point of registration (${esc(odds.phase.toLowerCase())}), over ${odds.terms.length} past terms and ${odds.observations.toLocaleString()} cases. Seats that open usually go to the waitlist first.</small></p>`);
    } else if (item.status === "full" && !clock) {
      bits.push(`<p class="rd-odds"><small>No reopening odds for this term yet.</small></p>`);
    }
    if (item.chanceFull != null && item.status !== "full" && (item.atRisk || item.chanceFull >= 25)) {
      const fa = item.forecastAtDrop;
      bits.push(`<p class="rd-forecast">Forecast: <b>${item.chanceFull}%</b> chance it ends full${fa ? ` · likely ${fa.likely} enrolled (${fa.low}–${fa.high}) at the drop deadline` : ""}.</p>`);
    }
    return bits.join("");
  }

  function optionHTML(option, from, label) {
    const watched = watchState.set.has(option.callNumber);
    const meta = [option.meets, option.instructor, option.seats ? `${option.seats.open} open` : "", option.chanceFull != null ? `${option.chanceFull}% fill chance` : ""].filter(Boolean).join(" · ");
    return `<li class="rd-option">
      <button type="button" class="rd-option-main" data-rd-open="${esc(option.code)}" data-rd-class="${esc(option.classId)}">
        <b>${esc(option.code)}</b>${label ? `<span class="rd-tag">${esc(label)}</span>` : ""}<span class="rd-option-title">${esc(niceTitle(option.title))}</span>
        <small>${esc(meta)}</small>
      </button>
      <span class="rd-option-actions">
        <button type="button" class="rd-btn" data-rd-swap="${esc(from)}" data-rd-to="${esc(option.classId)}" data-rd-to-code="${esc(option.code)}">Swap in</button>
        <button type="button" class="rd-btn is-quiet${watched ? " is-on" : ""}" data-rd-watch="${esc(option.callNumber)}" aria-pressed="${watched}">${watched ? "Watching" : "Watch"}</button>
      </span>
    </li>`;
  }

  function itemHTML(item, clock) {
    const watched = watchState.set.has(item.callNumber);
    const backups = [...(item.sameCourse || []).map((option) => optionHTML(option, item.classId, "Other section")),
      ...(item.alternatives || []).map((option) => optionHTML(option, item.classId, "Similar course"))];
    const needsBackups = item.atRisk;
    return `<li class="rd-item is-${item.status}${item.atRisk ? " is-risk" : ""}">
      <div class="rd-row">
        <button type="button" class="rd-course" data-rd-open="${esc(item.code)}" data-rd-class="${esc(item.classId)}">
          <b>${esc(item.code)}</b><span>${esc(niceTitle(item.title))}</span>
          <small>${esc([item.type && item.type !== "LECTURE" ? item.type.toLowerCase() : "", item.meets, item.callNumber ? `#${item.callNumber}` : ""].filter(Boolean).join(" · "))}</small>
        </button>
        ${seatsHTML(item)}
        ${item.callNumber ? `<button type="button" class="rd-btn is-quiet${watched ? " is-on" : ""}" data-rd-watch="${esc(item.callNumber)}" aria-pressed="${watched}">${watched ? "Watching" : "Watch"}</button>` : ""}
      </div>
      ${oddsHTML(item, clock)}
      ${needsBackups ? `<div class="rd-backups"><h4>Backups that fit your schedule</h4>${backups.length ? `<ul>${backups.join("")}</ul>` : `<p class="rd-none">No open, conflict-free section or similar course right now. Turn on Watch to hear when a seat opens.</p>`}</div>` : ""}
    </li>`;
  }

  function clockHTML(result) {
    const clock = result.clock;
    if (!clock) return `<span>${esc(host.termLabel(result.term))}</span>`;
    const when = clock.daysToClasses > 0 ? `classes start in ${plural(clock.daysToClasses, "day")}`
      : clock.daysToDrop >= 0 ? `drop deadline in ${plural(clock.daysToDrop, "day")}` : "past the drop deadline";
    return `<span>${esc(host.termLabel(result.term))} · registration day ${clock.day + 1} · ${when}</span>`;
  }

  async function loadWatches() {
    if (watchState.loaded || !host.signedIn()) return;
    try {
      const info = await host.alerts.list();
      watchState = { loaded: true, set: new Set((info?.watches || []).filter((watch) => watch.term === host.term()).map((watch) => String(watch.callNumber))) };
    } catch { watchState.loaded = true; }
  }

  // Rewriting the panel restyles every row, so an unchanged panel keeps its DOM (and its listeners).
  // The page writes this panel through the same check, so the remembered HTML stays current.
  function write(target, html) {
    if (target.avHTML === html && target.firstChild) return false;
    target.innerHTML = html;
    target.avHTML = html;
    return true;
  }

  async function render(target = document.getElementById("registration-day-body")) {
    if (!target || !host) return;
    const id = ++renderId;
    if (!host.schedule().length) {
      write(target, `<div class="rd-empty"><b>Nothing to watch yet</b><p>Add this term's courses to your schedule. On registration day this shows which are full, the odds a seat opens and backups that fit.</p></div>`);
      return;
    }
    if (!target.firstElementChild) write(target, `<p class="rd-loading">Checking seats…</p>`);
    await loadWatches();
    const result = await assess();
    if (id !== renderId || !target.isConnected) return;
    const { counts } = result;
    const fullWatchable = result.items.filter((item) => item.status === "full" && item.callNumber && !watchState.set.has(item.callNumber));
    const changed = write(target, `
      <div class="rd-head">
        <div class="rd-clock">${clockHTML(result)}</div>
        <div class="rd-head-actions">
          ${fullWatchable.length ? `<button type="button" class="rd-btn" data-rd-watch-all>Watch ${fullWatchable.length === 1 ? "the full one" : `all ${fullWatchable.length} full`}</button>` : ""}
          <button type="button" class="rd-btn is-quiet" data-rd-ask>Ask AI</button>
        </div>
      </div>
      <div class="rd-counts">
        ${[["full", "Full"], ["tight", "Almost full"], ["open", "Open"]].map(([key, label]) => `<span class="rd-count is-${key}"><b>${counts[key]}</b>${label}</span>`).join("")}
        ${host.dataThrough() ? `<span class="rd-through">Seats as of ${esc(host.dataThrough())}</span>` : ""}
      </div>
      <ol class="rd-list">${result.items.sort((a, b) => Number(b.atRisk) - Number(a.atRisk)).map((item) => itemHTML(item, result.clock)).join("")}</ol>`);
    if (changed) bind(target);
  }

  // After a click the panel always redraws, so a button it disabled comes back even when nothing changed.
  function rerender(target) {
    target.avHTML = "";
    return render(target);
  }

  function bind(target) {
    target.querySelectorAll("[data-rd-open]").forEach((button) => button.addEventListener("click", () => host.openCourse(button.dataset.rdOpen, button.dataset.rdClass)));
    target.querySelectorAll("[data-rd-swap]").forEach((button) => button.addEventListener("click", () => {
      const to = host.courses().find((course) => course.classId === button.dataset.rdTo && host.normCode(course.code) === host.normCode(button.dataset.rdToCode || course.code));
      if (!to) return;
      host.swap(button.dataset.rdSwap, to);
      rerender(target);
    }));
    target.querySelectorAll("[data-rd-watch]").forEach((button) => button.addEventListener("click", async () => {
      if (!host.signedIn()) { host.toast("Sign in to turn on seat alerts."); return; }
      const callNumber = button.dataset.rdWatch;
      const enabled = !watchState.set.has(callNumber);
      button.disabled = true;
      try {
        await host.alerts.set(callNumber, enabled);
        if (enabled) watchState.set.add(callNumber); else watchState.set.delete(callNumber);
        host.toast(enabled ? "Seat alert on. You'll hear when a seat opens." : "Seat alert off.");
      } catch (error) {
        host.toast(error?.message || "Couldn't change the seat alert.");
      }
      rerender(target);
    }));
    target.querySelector("[data-rd-watch-all]")?.addEventListener("click", async (event) => {
      if (!host.signedIn()) { host.toast("Sign in to turn on seat alerts."); return; }
      event.currentTarget.disabled = true;
      const full = [...target.querySelectorAll(".rd-item.is-full [data-rd-watch]")].map((button) => button.dataset.rdWatch).filter((callNumber) => !watchState.set.has(callNumber));
      let done = 0;
      for (const callNumber of full) {
        try { await host.alerts.set(callNumber, true); watchState.set.add(callNumber); done += 1; } catch { /* keep going */ }
      }
      host.toast(done ? `Watching ${plural(done, "full section")}.` : "Couldn't turn on seat alerts.");
      rerender(target);
    });
    target.querySelector("[data-rd-ask]")?.addEventListener("click", () => host.ask("Check my schedule for registration day: which courses are full or at risk, the odds a seat opens, and the best backups."));
  }

  /** Compact form for the AI tool. */
  async function forAi() {
    await loadWatches();
    const result = await assess();
    const shape = (option) => ({
      code: option.code, title: option.title, classId: option.classId, callNumber: option.callNumber, meets: option.meets,
      openSeats: option.seats?.open ?? null, fillChancePercent: option.chanceFull, ...(option.similarity != null ? { similarity: option.similarity } : {}),
    });
    return {
      term: result.term,
      registrationDay: result.clock ? result.clock.day + 1 : null,
      daysToClassesStart: result.clock?.daysToClasses ?? null,
      seatsAsOf: host.dataThrough() || null,
      counts: result.counts,
      sections: result.items.map((item) => ({
        code: item.code, title: item.title, classId: item.classId, callNumber: item.callNumber, meets: item.meets,
        status: item.status, enrolled: item.seats?.enrolled ?? null, capacity: item.seats?.capacity ?? null,
        fillChancePercent: item.chanceFull, watching: watchState.set.has(item.callNumber),
        ...(item.reopen ? { chanceSeatOpens: { withinAWeek: pct(item.reopen.withinWeek), byDropDeadline: pct(item.reopen.byDropDeadline), typicalWaitDays: item.reopen.medianDays, basis: `${item.reopen.observations} past cases: full sections with ${item.reopen.size.toLowerCase()}, ${item.reopen.phase.toLowerCase()}` } } : {}),
        ...(item.atRisk ? { otherSections: (item.sameCourse || []).map(shape), similarCourses: (item.alternatives || []).map(shape) } : {}),
      })),
      notes: [
        "Seat counts are periodic snapshots, not live registration.",
        "Reopening odds are historical rates; a seat that opens usually goes to the waitlist first.",
        "Backups are open, conflict-free with the rest of the schedule. To swap one in, use add_courses_to_schedule after the user agrees.",
      ],
      page: "/planner/#registration-day",
    };
  }

  function configure(next) {
    host = next;
    watchState = { loaded: false, set: new Set() };
  }

  window.AntivergilRegistrationDay = { configure, assess, render, forAi, reopenOdds, registrationClock, statusOf, overlaps };
})();
