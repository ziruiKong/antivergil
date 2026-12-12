(function () {
  const store = window.AntivergilProfile;
  const root = document.querySelector("#academic-record-root");
  const accountLabel = document.querySelector("[data-academic-account]");
  const toastNode = document.querySelector("[data-academic-toast]");
  let user = null;
  let courses = [];
  let historyIndex = null;
  let historyPromise = null;
  let toastTimer = null;

  try {
    user = JSON.parse(localStorage.getItem("cu-auth-user") || "null");
  } catch {}
  if (!user?.email) {
    try {
      const entry = document.cookie.split("; ").find((item) => item.startsWith("antivergil-auth="));
      user = entry ? JSON.parse(decodeURIComponent(entry.slice("antivergil-auth=".length))) : null;
      if (user?.email) localStorage.setItem("cu-auth-user", JSON.stringify(user));
    } catch {}
  }
  if (!user?.email || !store) {
    try { sessionStorage.setItem("antivergil-next", "/academic/"); } catch {}
    location.replace("/login/");
    return;
  }
  if (!store.read(user.email)) {
    try { sessionStorage.setItem("antivergil-next", "/academic/"); } catch {}
    location.replace("/onboarding/?edit=1");
    return;
  }

  const esc = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  function showToast(message) {
    if (!toastNode) return;
    clearTimeout(toastTimer);
    toastNode.textContent = message;
    toastNode.hidden = false;
    toastTimer = setTimeout(() => { toastNode.hidden = true; }, 2400);
  }

  function normalizeCode(value) {
    return String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
  }

  function gradeOptions(selected = "A") {
    return store.GRADE_OPTIONS.map((grade) =>
      `<option value="${esc(grade.id)}"${grade.id === selected ? " selected" : ""}>${esc(grade.id)}${grade.points == null ? " · no GPA" : ""}</option>`).join("");
  }

  function termOptions(selected = "") {
    const profile = store.read(user.email) || {};
    const currentYear = new Date().getFullYear();
    const firstYear = Math.max(2000, Number(profile.startYear) || currentYear - 4);
    const lastYear = Math.max(
      firstYear,
      Number(profile.graduationYear) || currentYear,
      currentYear,
    );
    const terms = new Set();
    for (let year = firstYear; year <= lastYear; year += 1) {
      for (const season of ["Spring", "Summer", "Fall"]) terms.add(`${year}-${season}`);
    }
    for (const semester of Array.isArray(window.SEMESTERS) ? window.SEMESTERS : []) {
      if (semester?.term) terms.add(String(semester.term));
    }
    for (const course of courses) {
      if (course?.term) terms.add(String(course.term));
    }
    const seasonRank = { Winter: 4, Fall: 3, Summer: 2, Spring: 1 };
    const sorted = [...terms]
      .map((term) => {
        const match = /^(\d{4})-(Spring|Summer|Fall|Winter)$/i.exec(term);
        return {
          term,
          year: match ? Number(match[1]) : 0,
          season: match ? seasonRank[match[2][0].toUpperCase() + match[2].slice(1).toLowerCase()] || 0 : 0,
        };
      })
      .sort((left, right) => right.year - left.year || right.season - left.season || right.term.localeCompare(left.term));
    return `<option value="">Select term</option>${sorted.map(({ term }) =>
      `<option value="${esc(term)}"${term === selected ? " selected" : ""}>${esc(term)}</option>`).join("")}`;
  }

  // ---- GPA maths shared by the trend chart and the what-if card (same points as the profile store).
  const POINTS = new Map(store.GRADE_OPTIONS.map((grade) => [grade.id, grade.points]));
  const GRADED = store.GRADE_OPTIONS.filter((grade) => grade.points != null);
  const fmt = (value) => (value == null || !Number.isFinite(value) ? "—" : value.toFixed(2));
  function tally(list) {
    let points = 0;
    let credits = 0;
    for (const course of list) {
      const value = POINTS.get(course.grade);
      const amount = Number(course.credits) || 0;
      if (value == null || amount <= 0) continue;
      points += value * amount;
      credits += amount;
    }
    return { points, credits, gpa: credits ? points / credits : null };
  }

  // ---- What if: planned courses live only in memory, so nothing here is ever saved.
  let whatIf = [{ name: "", grade: "A", credits: 3 }];
  let whatIfTarget = "";

  function whatIfRows() {
    if (!whatIf.length) return "";
    return whatIf.map((row, index) => `<div class="ar-wi-row" data-wi-row="${index}">
        <input data-wi-field="name" value="${esc(row.name)}" maxlength="40" placeholder="Course ${index + 1}" aria-label="Planned course ${index + 1} name">
        <select data-wi-field="grade" aria-label="Expected grade">${GRADED.map((grade) =>
          `<option value="${grade.id}"${grade.id === row.grade ? " selected" : ""}>${grade.id}</option>`).join("")}</select>
        <label class="ar-row-credits"><input data-wi-field="credits" type="number" min="0" max="12" step="0.5" value="${esc(row.credits)}" aria-label="Credits"><span>cr</span></label>
        <button type="button" class="ar-row-remove" data-wi-remove="${index}" aria-label="Remove planned course ${index + 1}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg></button>
      </div>`).join("");
  }

  function whatIfProjection() {
    const now = tally(courses);
    const planned = tally(whatIf);
    const credits = now.credits + planned.credits;
    const projected = credits ? (now.points + planned.points) / credits : null;
    let change = "";
    let direction = "";
    if (planned.credits && projected != null) {
      if (now.gpa == null) change = "";
      else {
        const delta = projected - now.gpa;
        if (Math.abs(delta) < 0.005) change = `No change from ${fmt(now.gpa)}`;
        else {
          direction = delta > 0 ? "is-up" : "is-down";
          change = `${delta > 0 ? "Up" : "Down"} ${Math.abs(delta).toFixed(2)} from ${fmt(now.gpa)}`;
        }
      }
    }
    return `<span>Projected</span><b>${planned.credits ? fmt(projected) : "—"}</b><small class="${direction}">${esc(change)}</small>`;
  }

  function whatIfNote() {
    if (whatIfTarget === "") return "";
    const target = Number(whatIfTarget);
    if (!Number.isFinite(target) || target < 0 || target > 4.3) return "Enter a target between 0 and 4.30.";
    const now = tally(courses);
    const planned = tally(whatIf);
    if (!planned.credits) return "Add planned credits above to aim for a target.";
    const need = (target * (now.credits + planned.credits) - now.points) / planned.credits;
    if (need > 4.3 + 1e-9) return `Out of reach with ${planned.credits} credits: it needs a ${need.toFixed(2)} average, above an A+.`;
    if (need <= 0) return `You stay at or above ${target.toFixed(2)} whatever these grades are.`;
    const letter = [...GRADED].reverse().find((grade) => grade.points >= need - 1e-9);
    return `Needs a ${need.toFixed(2)} average (about ${letter.id}) across these ${planned.credits} credits.`;
  }

  function whatIfCard() {
    return `<section class="ar-card ar-whatif" data-whatif aria-label="What-if GPA">
        <header class="ar-card-head"><div><h2>What if</h2></div><button type="button" class="ar-wi-ask" data-wi-ask><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.2l1.3 3.4 3.5 1.3-3.5 1.3L8 11.6 6.7 8.2 3.2 6.9l3.5-1.3z"/></svg>Ask AI</button></header>
        <div class="ar-wi-rows" data-wi-rows>${whatIfRows()}</div>
        <div class="ar-wi-actions">
          <button type="button" class="ar-wi-add" data-wi-add><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9"/></svg>Add</button>
          ${(() => { const next = scheduleSuggestion(); return next ? `<button type="button" class="ar-wi-add is-quiet" data-wi-fill title="${esc(next.codes.join(", "))}">${esc(next.label)} schedule</button>` : ""; })()}
        </div>
        <div class="ar-wi-foot">
          <div class="ar-wi-projected" data-wi-result aria-live="polite">${whatIfProjection()}</div>
          <label class="ar-wi-target"><span>Target</span><input data-wi-target type="number" min="0" max="4.3" step="0.01" placeholder="3.70" value="${esc(whatIfTarget)}"></label>
          <p class="ar-wi-note" data-wi-note>${esc(whatIfNote())}</p>
        </div>
      </section>`;
  }

  function bindWhatIf() {
    const card = root.querySelector("[data-whatif]");
    if (!card) return;
    const paint = () => {
      card.querySelector("[data-wi-result]").innerHTML = whatIfProjection();
      card.querySelector("[data-wi-note]").textContent = whatIfNote();
    };
    const paintRows = () => {
      card.querySelector("[data-wi-rows]").innerHTML = whatIfRows();
      paint();
    };
    const update = (event) => {
      const field = event.target.closest("[data-wi-field]");
      if (field) {
        const row = whatIf[Number(field.closest("[data-wi-row]").dataset.wiRow)];
        if (row) row[field.dataset.wiField] = field.value;
        paint();
      } else if (event.target.matches("[data-wi-target]")) {
        whatIfTarget = event.target.value.trim();
        paint();
      }
    };
    card.addEventListener("input", update);
    card.addEventListener("change", update);
    card.addEventListener("click", (event) => {
      const remove = event.target.closest("[data-wi-remove]");
      if (remove) {
        whatIf.splice(Number(remove.dataset.wiRemove), 1);
        paintRows();
        return;
      }
      if (event.target.closest("[data-wi-ask]")) {
        askAi();
        return;
      }
      if (event.target.closest("[data-wi-fill]")) {
        const next = scheduleSuggestion();
        if (!next) return;
        const titles = new Map((historyIndex?.courses || []).map((entry) => [normalizeCode(entry[0]), entry[1]]));
        whatIf = next.codes.map((code) => ({ name: code, grade: "A", credits: 3, title: titles.get(code) || "" }));
        paintRows();
        showToast(`Added ${next.codes.length} ${next.codes.length === 1 ? "course" : "courses"} from ${next.label}. Credits start at 3.`);
        return;
      }
      if (event.target.closest("[data-wi-add]")) {
        whatIf.push({ name: "", grade: "A", credits: 3 });
        paintRows();
        card.querySelector(`[data-wi-row="${whatIf.length - 1}"] [data-wi-field="name"]`)?.focus();
      }
    });
  }

  // ---- GPA trend: term GPA and cumulative GPA, oldest term first. One y-scale (both are GPA).
  function trendData() {
    const terms = new Map();
    for (const course of courses) {
      if (!course.term) continue;
      if (!terms.has(course.term)) terms.set(course.term, []);
      terms.get(course.term).push(course);
    }
    const ordered = [...terms.entries()]
      .map(([term, list]) => ({ term, list, ...termParts(term) }))
      .filter((entry) => entry.year)
      .sort((left, right) => left.year - right.year || left.season - right.season);
    const out = [];
    let points = 0;
    let credits = 0;
    for (const entry of ordered) {
      const term = tally(entry.list);
      points += term.points;
      credits += term.credits;
      if (!term.credits) continue;
      const [season, year] = entry.label.split(" ");
      out.push({ label: entry.label, short: `${season.slice(0, 2)} ’${year.slice(2)}`, term: term.gpa, cumulative: points / credits, credits: term.credits });
    }
    return out;
  }

  function trendCard() {
    const data = trendData();
    const unplotted = courses.some((course) => !termParts(course.term).year && POINTS.get(course.grade) != null);
    const legend = data.length ? `<div class="ar-legend" aria-hidden="true"><span><i class="is-cumulative"></i>Cumulative</span><span><i class="is-term"></i>Term</span></div>` : "";
    const table = data.length ? `<table class="ar-sr"><caption>GPA by term</caption><thead><tr><th>Term</th><th>Term GPA</th><th>Cumulative GPA</th><th>GPA credits</th></tr></thead><tbody>${data.map((row) =>
      `<tr><th>${esc(row.label)}</th><td>${fmt(row.term)}</td><td>${fmt(row.cumulative)}</td><td>${row.credits}</td></tr>`).join("")}</tbody></table>` : "";
    return `<section class="ar-card ar-trend" aria-label="GPA trend">
        <header class="ar-card-head"><div><h2>GPA trend</h2>${data.length > 1 ? (() => { const best = bestTerm(); return `<p>Best: ${esc(best.label)} · ${fmt(best.term)}</p>`; })() : ""}</div>${legend}</header>
        ${data.length ? '<div class="ar-trend-plot" data-trend></div>' : '<div class="ar-trend-empty"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19h16M6 15l4-4 3 3 5-6"/></svg><span>No graded terms yet</span></div>'}
        ${table}
        ${unplotted && data.length ? '<p class="ar-trend-foot">Courses without a term are not plotted.</p>' : ""}
      </section>`;
  }

  let trendObserver = null;
  function drawTrend() {
    trendObserver?.disconnect();
    const host = root.querySelector("[data-trend]");
    if (!host) return;
    const data = trendData();
    let drawnWidth = 0;
    const draw = () => {
      const W = Math.max(240, Math.round(host.clientWidth));
      if (W === drawnWidth) return;
      drawnWidth = W;
      const H = 190;
      const pad = { left: 34, right: 46, top: 12, bottom: 28 };
      const values = data.flatMap((row) => [row.term, row.cumulative]);
      const low = Math.max(0, Math.min(3, Math.floor((Math.min(...values) - 0.15) * 2) / 2));
      const high = 4.3;
      const plotW = W - pad.left - pad.right;
      const x = (index) => data.length === 1 ? pad.left + plotW / 2 : pad.left + (index * plotW) / (data.length - 1);
      const y = (value) => pad.top + ((high - value) / (high - low)) * (H - pad.top - pad.bottom);
      const ticks = [];
      for (let value = low; value <= 4.0 + 1e-9; value += 0.5) ticks.push(value);
      const every = Math.max(1, Math.ceil((data.length * 52) / Math.max(plotW, 1)));
      const path = (key) => data.map((row, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(row[key]).toFixed(1)}`).join(" ");
      const dots = (key, cls) => data.map((row, index) => `<circle class="${cls}" cx="${x(index).toFixed(1)}" cy="${y(row[key]).toFixed(1)}" r="4"/>`).join("");
      const last = data[data.length - 1];
      host.innerHTML = `<svg class="ar-trend-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GPA by term: cumulative ${fmt(last.cumulative)} after ${esc(last.label)}">
          ${ticks.map((value) => `<line class="ar-grid" x1="${pad.left}" x2="${W - pad.right + 8}" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/><text class="ar-axis" x="${pad.left - 8}" y="${(y(value) + 4).toFixed(1)}" text-anchor="end">${value.toFixed(1)}</text>`).join("")}
          ${data.map((row, index) => index % every && index !== data.length - 1 ? "" : `<text class="ar-axis" x="${x(index).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(row.short)}</text>`).join("")}
          <line class="ar-cross" data-trend-cross y1="${pad.top}" y2="${H - pad.bottom}" x1="0" x2="0" visibility="hidden"/>
          ${data.length > 1 ? `<path class="ar-line is-term" d="${path("term")}"/><path class="ar-line is-cumulative" d="${path("cumulative")}"/>` : ""}
          ${dots("term", "ar-dot is-term")}${dots("cumulative", "ar-dot is-cumulative")}
          <text class="ar-end" x="${(x(data.length - 1) + 9).toFixed(1)}" y="${(y(last.cumulative) + 4).toFixed(1)}">${fmt(last.cumulative)}</text>
          <rect class="ar-hit" data-trend-hit x="${pad.left - 12}" y="0" width="${plotW + 24}" height="${H}"/>
        </svg><div class="ar-tip" data-trend-tip hidden></div>`;
      const hit = host.querySelector("[data-trend-hit]");
      const cross = host.querySelector("[data-trend-cross]");
      const tip = host.querySelector("[data-trend-tip]");
      hit.addEventListener("pointermove", (event) => {
        const px = event.clientX - host.getBoundingClientRect().left;
        let index = 0;
        data.forEach((row, i) => { if (Math.abs(x(i) - px) < Math.abs(x(index) - px)) index = i; });
        const row = data[index];
        cross.setAttribute("x1", x(index).toFixed(1));
        cross.setAttribute("x2", x(index).toFixed(1));
        cross.setAttribute("visibility", "visible");
        tip.innerHTML = `<b>${esc(row.label)}</b><span><i class="is-cumulative"></i>Cumulative<em>${fmt(row.cumulative)}</em></span><span><i class="is-term"></i>Term<em>${fmt(row.term)}</em></span><small>${row.credits} GPA credits</small>`;
        tip.hidden = false;
        const left = Math.min(Math.max(x(index) + 12, 0), W - tip.offsetWidth - 2);
        tip.style.left = `${x(index) + 12 + tip.offsetWidth > W ? Math.max(0, x(index) - 12 - tip.offsetWidth) : left}px`;
      });
      hit.addEventListener("pointerleave", () => {
        cross.setAttribute("visibility", "hidden");
        tip.hidden = true;
      });
    };
    draw();
    if (window.ResizeObserver) {
      trendObserver = new ResizeObserver(draw);
      trendObserver.observe(host);
    }
  }

  // ---- Small touches: fill What if from the newest saved schedule; best term; AI hand-off.
  function scheduleSuggestion() {
    let schedules = {};
    try { schedules = store.readSchedules(user.email) || {}; } catch {}
    const done = new Set(courses.map((course) => normalizeCode(course.code)));
    const terms = Object.entries(schedules)
      .map(([term, sections]) => ({ term, sections: Array.isArray(sections) ? sections : [], ...termParts(term) }))
      .filter((entry) => entry.year && entry.sections.length)
      .sort((left, right) => right.year - left.year || right.season - left.season);
    for (const entry of terms) {
      const codes = [...new Set(entry.sections.map((section) => normalizeCode(section?.code)).filter((code) => code && !done.has(code)))];
      if (codes.length) return { label: entry.label, codes };
    }
    return null;
  }

  function bestTerm() {
    const data = trendData();
    if (data.length < 2) return null;
    return data.reduce((best, row) => (row.term > best.term ? row : best), data[0]);
  }

  function aiPrompt() {
    const planned = whatIf.filter((row) => Number(row.credits) > 0)
      .map((row) => `${row.name || "a course"} (${row.grade}, ${row.credits} credits)`);
    const parts = ["Look at my academic record and GPA by term. What stands out, and where did my GPA move the most?"];
    if (planned.length) parts.push(`I'm planning ${planned.join(", ")}. Use project_gpa to check what that does to my cumulative GPA.`);
    if (whatIfTarget !== "") parts.push(`My target is a ${whatIfTarget} cumulative GPA. Is it realistic, and what would I need?`);
    return parts.join(" ");
  }

  function askAi() {
    const ai = window.AntivergilAI;
    if (!ai?.ask) {
      showToast("The AI is still loading. Try again in a moment.");
      return;
    }
    ai.open?.({ focus: true });
    ai.ask(aiPrompt());
  }

  // The GPA number counts up once when the page opens (skipped with reduced motion).
  let countedUp = false;
  function countUpGpa() {
    if (countedUp) return;
    countedUp = true;
    const node = root.querySelector(".ar-stat.is-gpa b");
    const target = Number(node?.textContent);
    if (!node || !Number.isFinite(target) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / 700);
      node.textContent = (target * (1 - Math.pow(1 - k, 3))).toFixed(2);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---- Model side: exact GPA maths as an AI tool, so answers never rely on the model's arithmetic.
  function registerAiTools() {
    const ai = window.AntivergilAI;
    if (!ai?.registerTool || registerAiTools.done) return;
    registerAiTools.done = true;
    ai.registerTool("project_gpa", {
      description: "Compute the exact projected cumulative GPA (4.30 scale) from the user's saved record plus planned courses, and the average grade needed to reach a target GPA. Always use this instead of doing GPA arithmetic yourself. It also shows the plan in the page's What if card.",
      input: {
        type: "object",
        properties: {
          planned: {
            type: "array",
            maxItems: 12,
            items: {
              type: "object",
              properties: {
                name: { type: "string", maxLength: 40 },
                grade: { type: "string", enum: GRADED.map((grade) => grade.id) },
                credits: { type: "number", minimum: 0, maximum: 12 },
              },
              required: ["grade", "credits"],
            },
          },
          target: { type: "number", minimum: 0, maximum: 4.3 },
        },
      },
    }, async (input) => {
      const planned = (Array.isArray(input?.planned) ? input.planned : [])
        .filter((row) => POINTS.get(row?.grade) != null)
        .slice(0, 12)
        .map((row) => ({ name: String(row.name || "").slice(0, 40), grade: row.grade, credits: Math.max(0, Math.min(12, Number(row.credits) || 0)) }));
      if (planned.length) whatIf = planned;
      if (input?.target != null && Number.isFinite(Number(input.target))) whatIfTarget = String(Number(input.target));
      const now = tally(courses);
      const plan = tally(whatIf);
      const total = now.credits + plan.credits;
      const target = whatIfTarget === "" ? null : Number(whatIfTarget);
      const need = target != null && plan.credits ? (target * total - now.points) / plan.credits : null;
      render();
      return JSON.stringify({
        scale: "4.30",
        current: { gpa: now.gpa == null ? null : Number(now.gpa.toFixed(3)), gpaCredits: now.credits },
        planned: whatIf,
        projected: { gpa: total ? Number(((now.points + plan.points) / total).toFixed(3)) : null, gpaCredits: total },
        target: target == null ? null : {
          gpa: target,
          neededAverage: need == null ? null : Number(need.toFixed(3)),
          reachable: need == null ? null : need <= 4.3 + 1e-9,
        },
        note: "Exact maths from the saved record. The What if card on the page now shows this plan.",
      });
    });
  }
  if (window.AntivergilAI) registerAiTools();
  else document.addEventListener("DOMContentLoaded", registerAiTools, { once: true });

  const SEASON_RANK = { Winter: 4, Fall: 3, Summer: 2, Spring: 1 };
  function termParts(term) {
    const match = /^(\d{4})-(Spring|Summer|Fall|Winter)$/i.exec(String(term || ""));
    if (!match) return { year: 0, season: 0, label: String(term || "") };
    const season = match[2][0].toUpperCase() + match[2].slice(1).toLowerCase();
    return { year: Number(match[1]), season: SEASON_RANK[season] || 0, label: `${season} ${match[1]}` };
  }

  // Term GPA over graded courses only, on the same points as the cumulative figure.
  function termGpa(list) {
    let points = 0;
    let credits = 0;
    for (const course of list) {
      const grade = store.GRADE_OPTIONS.find((item) => item.id === course.grade);
      const value = Number(course.credits) || 0;
      if (grade?.points == null || value <= 0) continue;
      points += grade.points * value;
      credits += value;
    }
    return credits ? points / credits : null;
  }

  function courseRow(course) {
    return `<div class="ar-row">
          <button type="button" class="ar-row-open" data-academic-course-open="${esc(course.code)}" title="Open ${esc(course.code)}">
            <b>${esc(course.code)}</b>
            <span>${esc(course.title || "Course title not saved")}</span>
          </button>
          <select data-academic-grade="${esc(course.code)}" aria-label="Grade for ${esc(course.code)}">${gradeOptions(course.grade)}</select>
          <label class="ar-row-credits"><input data-academic-credits="${esc(course.code)}" type="number" min="0" max="12" step="0.5" value="${esc(course.credits)}" aria-label="Credits for ${esc(course.code)}"><span>cr</span></label>
          <button type="button" class="ar-row-remove" data-academic-remove="${esc(course.code)}" aria-label="Remove ${esc(course.code)}" title="Remove"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg></button>
        </div>`;
  }

  function courseGroups() {
    const groups = new Map();
    for (const course of courses) {
      const key = course.term || "";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(course);
    }
    return [...groups.entries()]
      .map(([term, list]) => ({ term, list, ...termParts(term) }))
      .sort((left, right) => (left.term ? 0 : 1) - (right.term ? 0 : 1)
        || right.year - left.year || right.season - left.season)
      .map(({ term, list, label }) => {
        const gpa = termGpa(list);
        const meta = [`${list.length} ${list.length === 1 ? "course" : "courses"}`];
        if (gpa != null) meta.push(`GPA ${gpa.toFixed(2)}`);
        return `<section class="ar-term">
        <header class="ar-term-head"><h3>${esc(term ? label : "No term")}</h3><span>${meta.join(" · ")}</span></header>
        ${list.map(courseRow).join("")}
      </section>`;
      }).join("");
  }

  function academicPanel() {
    const summary = store.academicSummary(courses);
    const stat = (label, value, note, extra = "") =>
      `<div class="ar-stat${extra}"${note ? ` title="${esc(note)}"` : ""}><span>${label}</span><b>${value}</b></div>`;
    return `<div class="ar-page">
      <header class="ar-head">
        <div>
          <h1>Academic record</h1>
        </div>
        <button type="button" class="ar-import" data-academic-import><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>Import transcript</button>
      </header>

      <div class="ar-stats" aria-label="Summary">
        ${stat("GPA", summary.gpa == null ? "—" : Number(summary.gpa).toFixed(2), `Cumulative, ${summary.scale} scale. An estimate, not an official transcript.`, " is-gpa")}
        ${stat("Credits", esc(summary.earnedCredits), "Credits earned")}
        ${stat("Courses", esc(summary.totalCourses), "")}
        ${stat("In GPA", esc(summary.gradedCourses), "P, NP, W, AUD and IP are left out")}
      </div>

      <div class="ar-insights">
        ${trendCard()}
        ${whatIfCard()}
      </div>

      <form class="ar-add" data-completed-course-form>
        <h2>Add a course</h2>
        <div class="ar-add-fields">
          <div class="ar-field ar-field-code">
            <label for="academic-course-code">Course code</label>
            <input id="academic-course-code" name="code" required maxlength="24" autocomplete="off" placeholder="e.g. COMS W1004">
            <div class="ar-suggest" data-academic-course-results role="listbox" hidden></div>
          </div>
          <label class="ar-field ar-field-title"><span>Title</span><input name="title" maxlength="180" placeholder="Optional"></label>
          <label class="ar-field"><span>Grade</span><select name="grade">${gradeOptions()}</select></label>
          <label class="ar-field"><span>Credits</span><input name="credits" type="number" min="0" max="12" step="0.5" value="3" required></label>
          <label class="ar-field ar-field-term"><span>Term</span><select name="term">${termOptions()}</select></label>
          <button type="submit" class="ar-add-button">Add</button>
        </div>
        <p class="ar-message" data-academic-message role="status" hidden></p>
      </form>

      <section class="ar-courses" aria-label="Completed courses">
        <header class="ar-courses-head"><h2>Courses</h2></header>
        ${courses.length ? courseGroups() : `<div class="ar-empty">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5 12 3l8 3.5-8 3.5-8-3.5Z"/><path d="M7 8.2v4.6c0 1.6 2.2 2.9 5 2.9s5-1.3 5-2.9V8.2M20 6.5v5"/></svg>
          <b>No courses yet</b>
          <button type="button" class="ar-import is-quiet" data-academic-import>Import transcript</button>
        </div>`}
      </section>
    </div>`;
  }

  function render() {
    courses = store.readAcademicRecord(user.email).completedCourses;
    if (accountLabel) accountLabel.textContent = user.name || user.email;
    root.innerHTML = academicPanel();
    bindPanel();
    bindWhatIf();
    drawTrend();
    countUpGpa();
  }

  async function persist(nextCourses) {
    const saved = store.saveAcademicRecord(user.email, nextCourses);
    if (!saved) throw new Error("The academic record could not be saved.");
    courses = saved.completedCourses;
    let synced = false;
    if (window.AntivergilScheduleCloud?.enabled && window.AntivergilScheduleCloud?.profile) {
      try {
        await window.AntivergilScheduleCloud.profile(user, store.cloudPayload(saved.profile));
        synced = true;
      } catch {}
    }
    window.dispatchEvent(new CustomEvent("antivergil-academic-record-updated", { detail: saved }));
    return { saved, synced };
  }

  function loadHistoryIndex() {
    if (window.ANTIVERGIL_COURSE_HISTORY?.courses) {
      historyIndex = window.ANTIVERGIL_COURSE_HISTORY;
      return Promise.resolve(historyIndex);
    }
    if (historyPromise) return historyPromise;
    historyPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "data/course-history-index.js?v=course-history-20261201-1";
      script.onload = () => {
        historyIndex = window.ANTIVERGIL_COURSE_HISTORY;
        resolve(historyIndex);
      };
      script.onerror = () => {
        historyPromise = null;
        reject(new Error("Course suggestions are temporarily unavailable."));
      };
      document.head.append(script);
    });
    return historyPromise;
  }

  function historyMatches(query) {
    if (!historyIndex || !query) return [];
    const needle = query.toLowerCase();
    return historyIndex.courses
      .filter((entry) => `${entry[0]} ${entry[1]} ${(entry[4] || []).join(" ")}`.toLowerCase().includes(needle))
      .sort((left, right) => {
        const leftCode = left[0].toLowerCase();
        const rightCode = right[0].toLowerCase();
        const leftScore = leftCode === needle ? 3 : leftCode.startsWith(needle) ? 2 : 1;
        const rightScore = rightCode === needle ? 3 : rightCode.startsWith(needle) ? 2 : 1;
        return rightScore - leftScore || left[0].localeCompare(right[0]);
      })
      .slice(0, 8);
  }

  function bindPanel() {
    root.querySelectorAll("[data-academic-import]").forEach((button) => button.addEventListener("click", async () => {
      // Course titles come from the history index; load it first so codes can be matched.
      try { await loadHistoryIndex(); } catch {}
      window.AntivergilTranscriptImport?.open();
    }));
    const form = root.querySelector("[data-completed-course-form]");
    const message = root.querySelector("[data-academic-message]");
    const codeInput = form.elements.code;
    const titleInput = form.elements.title;
    const creditsInput = form.elements.credits;
    const resultBox = root.querySelector("[data-academic-course-results]");
    const setMessage = (text) => {
      message.textContent = text || "";
      message.hidden = !text;
    };
    let suggestionTimer = 0;
    codeInput.addEventListener("input", () => {
      clearTimeout(suggestionTimer);
      suggestionTimer = setTimeout(async () => {
        const query = codeInput.value.trim();
        if (query.length < 2) {
          resultBox.hidden = true;
          return;
        }
        try {
          await loadHistoryIndex();
          const matches = historyMatches(query);
          resultBox.innerHTML = matches.length
            ? matches.map((entry) => `<button type="button" data-academic-suggestion="${esc(entry[0])}" data-academic-title="${esc(entry[1])}"><b>${esc(entry[0])}</b><span>${esc(entry[1])}</span></button>`).join("")
            : "<p>No matching course. You can still enter it manually.</p>";
          resultBox.hidden = false;
          resultBox.querySelectorAll("[data-academic-suggestion]").forEach((button) => {
            button.addEventListener("click", () => {
              codeInput.value = button.dataset.academicSuggestion;
              titleInput.value = button.dataset.academicTitle || "";
              resultBox.hidden = true;
              creditsInput.focus();
            });
          });
        } catch {
          resultBox.hidden = true;
        }
      }, 130);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const code = normalizeCode(data.get("code"));
      if (!code) {
        setMessage("Enter a course code.");
        codeInput.focus();
        return;
      }
      const entry = {
        code,
        title: String(data.get("title") || "").trim(),
        grade: String(data.get("grade") || "A"),
        credits: Number(data.get("credits")),
        term: String(data.get("term") || "").trim(),
        updatedAt: new Date().toISOString(),
      };
      try {
        const { synced } = await persist([entry, ...courses.filter((course) => course.code !== code)]);
        render();
        showToast(synced ? `${code} added and synced.` : `${code} saved to your profile.`);
      } catch (error) {
        setMessage(error.message || "The course could not be saved.");
      }
    });
    root.querySelectorAll("[data-academic-grade]").forEach((select) => {
      select.addEventListener("change", async () => {
        const code = normalizeCode(select.dataset.academicGrade);
        try {
          await persist(courses.map((course) => course.code === code ? { ...course, grade: select.value, updatedAt: new Date().toISOString() } : course));
          render();
          showToast(`${code} grade updated.`);
        } catch (error) {
          showToast(error.message || "The grade could not be saved.");
        }
      });
    });
    root.querySelectorAll("[data-academic-credits]").forEach((input) => {
      input.addEventListener("change", async () => {
        const code = normalizeCode(input.dataset.academicCredits);
        try {
          await persist(courses.map((course) => course.code === code ? { ...course, credits: Number(input.value), updatedAt: new Date().toISOString() } : course));
          render();
          showToast(`${code} credits updated.`);
        } catch (error) {
          showToast(error.message || "The credits could not be saved.");
        }
      });
    });
    root.querySelectorAll("[data-academic-remove]").forEach((button) => {
      button.addEventListener("click", async () => {
        const code = normalizeCode(button.dataset.academicRemove);
        try {
          await persist(courses.filter((course) => course.code !== code));
          render();
          showToast(`${code} removed from your academic record.`);
        } catch (error) {
          showToast(error.message || "The course could not be removed.");
        }
      });
    });
    root.querySelectorAll("[data-academic-course-open]").forEach((button) => {
      button.addEventListener("click", () => {
        location.assign(`/search/?q=${encodeURIComponent(button.dataset.academicCourseOpen)}`);
      });
    });
  }

  window.AntivergilTranscriptImport?.configure({
    catalog: () => (historyIndex?.courses || []).map((entry) => ({ code: entry[0], title: entry[1] })),
    existing: () => courses,
    save: async (next) => persist(next),
    notify: showToast,
    signedIn: () => true,
    afterSave: () => render(),
  });
  render();
  if (window.AntivergilScheduleCloud?.profile) {
    window.AntivergilScheduleCloud.profile(user)
      .then((result) => {
        if (!result?.profile) return;
        const restored = store.rememberRemote(result.profile, user.email);
        if (restored) render();
      })
      .catch(() => {});
  }
})();
