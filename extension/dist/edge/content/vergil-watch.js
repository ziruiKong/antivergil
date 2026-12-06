// Runs only on https://vergil.columbia.edu/* and only after the user grants access to Columbia
// websites in Settings (registered at runtime, never declared in the manifest).
// It reads course identifiers, section and call numbers, the term from the URL, and from the
// "My Planner" cards only each card's course code and section number. Nothing else (no names,
// registration appointments, instructors or rooms) is read, and the report goes only to this
// extension's background, never to a server.
// It also draws small hints next to Vergil's courses and sections (plan status, conflicts with the
// user's Antivergil plan). Hints live in closed Shadow DOM hosts, so the page's text and styles are
// untouched.
(() => {
  if (window.__vergilExtensionWatch) return;
  window.__vergilExtensionWatch = true;

  const CODE = /^[A-Z]{2,5}\d{4}[A-Z]{0,2}$/;
  const CALL = /^\d{5}$/;
  const HOST = "vergil-ext-hint";
  const text = (el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  let last = "";
  let timer = 0;
  let hints = null;
  let intel = null;
  let alive = true;

  const panelsOnPage = () => [...document.querySelectorAll("mat-expansion-panel.panel-course")];
  const codeOf = (panel) => {
    const value = text(panel.querySelector(".identifier"));
    return CODE.test(value) ? value : null;
  };
  const rowsOf = (panel) => [...panel.querySelectorAll("tr.mat-row")].filter((row) => row.querySelector(".cdk-column-class_no"));
  const callOf = (row) => {
    const value = text(row.querySelector(".cdk-column-class_no"));
    return CALL.test(value) ? value : null;
  };

  function collect() {
    // Search results are Angular Material panels: <mat-expansion-panel class="panel-course">
    // with the code in <span class="identifier">; the open one has .mat-expanded.
    const panels = panelsOnPage();
    const visible = panels.map(codeOf).filter(Boolean);
    const calls = panels.flatMap((panel) => rowsOf(panel).map(callOf)).filter(Boolean);
    const open = panels.find((panel) => panel.classList.contains("mat-expanded") && codeOf(panel));
    let focus = null;
    if (open) {
      const row = open.querySelector("tr.expanded-row") || rowsOf(open)[0];
      focus = {
        code: codeOf(open),
        section: text(row?.querySelector(".cdk-column-section")) || null,
        callNumber: text(row?.querySelector(".cdk-column-class_no")) || null,
      };
    }
    const term = new URL(location.href).searchParams.get("term");
    // My Planner (right side): only each card's course code and section number.
    const planner = plannerCards().map(plannerEntry).filter(Boolean);
    const plannerShown = [...document.querySelectorAll("h2")].some((h) => text(h) === "My Planner");
    return { term, focus, visible, calls, planner, plannerShown };
  }

  const plannerCards = () => [...document.querySelectorAll("mat-card.planner-class-card")];
  function plannerEntry(card) {
    const code = text(card.querySelector(".identifier"));
    const section = [...card.querySelectorAll("strong")].map(text).map((t) => t.match(/^Section\s+([A-Z0-9]{3})$/)?.[1]).find(Boolean) || null;
    return CODE.test(code) ? { code, section } : null;
  }

  /* ---------- hints ---------- */

  // Look: quiet light chips that sit with Vergil's own UI. Soft tinted backgrounds, system font,
  // no glow; colour only where it carries meaning (fits / tight / conflict).
  const FONT = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Inter, Roboto, sans-serif';
  const STYLE = `
    :host { all: initial; display: inline-flex; flex-wrap: wrap; gap: 6px; margin-left: 10px; vertical-align: middle; }
    :host([data-block]) { display: flex; margin: 8px 0 2px; }
    * { box-sizing: border-box; }
    .pill, .read, button {
      font: 500 12px/1 ${FONT}; letter-spacing: 0; height: 24px; padding: 0 10px; border-radius: 999px;
      display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; border: 1px solid transparent;
      -webkit-font-smoothing: antialiased;
    }
    :host([data-block]) .pill { white-space: normal; height: auto; min-height: 24px; padding: 4px 10px; line-height: 1.3; }
    .pill::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; opacity: .9; }
    .ok { color: #1F6F4C; background: #EAF5EF; }
    .bad { color: #A63D32; background: #FBECEA; }
    .warn { color: #8A5A0B; background: #FBF2DF; }
    .muted { color: #5F6368; background: #F1F2F4; }
    .read { color: #2B2D31; background: #FFFFFF; border-color: #E3E5E8; box-shadow: 0 1px 2px rgba(16,24,40,.04); }
    .read .k { color: #6B7078; font-weight: 400; }
    .read .up { color: #1F6F4C; } .read .down { color: #A63D32; }
    .bar { position: relative; width: 34px; height: 4px; border-radius: 99px; background: #E6E8EB; overflow: hidden; }
    .bar b { position: absolute; inset: 0 auto 0 0; border-radius: 99px; background: #3D7A63; }
    .hot .bar b { background: #C98A1B; } .full .bar b { background: #C2493D; }
    button { cursor: pointer; color: #2B2D31; background: #FFFFFF; border-color: #D5D8DC; }
    button:hover { background: #F5F6F7; border-color: #C3C7CC; }
    button:focus-visible { outline: 2px solid #8AA4C8; outline-offset: 1px; }
    button[disabled] { opacity: .55; cursor: default; }
  `;

  /** One hint host per anchor; redrawn only when its content signature changes. */
  // after: put the hint on its own line right after the anchor (as a sibling) instead of inside it.
  function place(anchor, key, build, { block = false, after = false } = {}) {
    let host = after
      ? (anchor.nextElementSibling?.localName === HOST ? anchor.nextElementSibling : null)
      : anchor.querySelector(`:scope > ${HOST}`);
    if (host?.dataset.key === key) return;
    if (!host) {
      host = document.createElement(HOST);
      if (block || after) host.dataset.block = "";
      host.__root = host.attachShadow({ mode: "closed" });
      // Keep clicks on hints from toggling Vergil's panel or row.
      for (const type of ["click", "mousedown", "keydown"]) host.addEventListener(type, (e) => e.stopPropagation());
      if (after) anchor.after(host);
      else anchor.append(host);
    }
    host.dataset.key = key;
    const root = host.__root;
    root.replaceChildren();
    const style = document.createElement("style");
    style.textContent = STYLE;
    root.append(style, ...build());
  }

  function remove(anchor, { after = false } = {}) {
    if (after) { if (anchor?.nextElementSibling?.localName === HOST) anchor.nextElementSibling.remove(); return; }
    anchor?.querySelector(`:scope > ${HOST}`)?.remove();
  }

  const pill = (label, tone, title) => {
    const el = document.createElement("span");
    el.className = `pill ${tone}`;
    el.textContent = label;
    if (title) el.title = title;
    return el;
  };

  function planButton(call, add) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = add ? "+ Antivergil plan" : "Remove from Antivergil plan";
    button.title = add
      ? "Adds this section to your personal Antivergil plan. This is not Vergil's planner and not a registration."
      : "Removes this section from your Antivergil plan.";
    button.addEventListener("click", () => {
      button.disabled = true;
      send({ type: "vergil-plan", callNumber: call, add }).then((res) => {
        if (!res?.ok) { button.disabled = false; button.textContent = res?.error || "Try again"; }
      });
    });
    return button;
  }

  function courseHint(info) {
    if (info.missing) return ["muted", "Not in Antivergil", "Antivergil has no data for this course in this term."];
    if (info.inPlan) return ["ok", "In Antivergil plan", null];
    if (info.inPlanner) return ["ok", "In My Planner", null];
    if (!info.planned || !info.timed) return null;
    if (info.clashing === info.timed) return ["bad", "Conflicts with your schedule", "Every timed section overlaps a class in My Planner or your Antivergil plan."];
    if (info.clashing) return ["warn", `${info.clashing} of ${info.timed} sections conflict`, "Some sections overlap a class in My Planner or your Antivergil plan."];
    return ["ok", "Fits your schedule", "No section overlaps My Planner or your Antivergil plan."];
  }

  const overlapPill = (clashes) => pill(`Overlaps ${clashes.slice(0, 2).join(", ")}${clashes.length > 2 ? ` +${clashes.length - 2}` : ""}`, "bad",
    `Overlaps ${clashes.join(", ")} (My Planner or Antivergil plan)`);

  /* Readouts: seats, 7-day change, CULPA. Values come from antivergil.cc's data, never estimated. */
  const fill = (enrolled, capacity) => (typeof enrolled === "number" && capacity ? enrolled / capacity : null);
  const toneOf = (ratio) => (ratio === null ? "" : ratio >= 1 ? " full" : ratio >= 0.85 ? " hot" : "");
  const signed = (n) => (n > 0 ? `+${n}` : String(n));
  const span = (value, className = "") => Object.assign(document.createElement("span"), { className, textContent: value });

  function readout(label, ...values) {
    const el = document.createElement("span");
    el.className = "read";
    el.append(span(label, "k"), ...values.filter(Boolean));
    return el;
  }
  function bar(ratio) {
    const el = span("", "bar");
    const b = document.createElement("b");
    b.style.width = `${Math.round(Math.min(1, ratio ?? 0) * 100)}%`;
    el.append(b);
    return el;
  }
  function seatsReadout(info, { short = false } = {}) {
    if (typeof info?.enrolled !== "number") return null;
    const ratio = fill(info.enrolled, info.capacity);
    const el = readout("Seats", info.capacity ? bar(ratio) : null,
      span(info.capacity ? (short ? `${Math.round(ratio * 100)}%` : `${info.enrolled}/${info.capacity}`) : String(info.enrolled)));
    el.className += toneOf(ratio);
    el.title = info.capacity ? `${info.enrolled} of ${info.capacity} seats taken (${Math.round(ratio * 100)}%)` : `${info.enrolled} enrolled, capacity unknown`;
    return el;
  }
  function weekReadout(week) {
    if (typeof week !== "number" || week === 0) return null;
    const el = readout("7 days", span(signed(week), week > 0 ? "up" : "down"));
    el.title = `Enrollment change over the last 7 days of data: ${signed(week)}`;
    return el;
  }
  function ratingReadout(rating, label = "CULPA") {
    if (!rating || typeof rating.average !== "number") return null;
    const el = readout(label, span(rating.average.toFixed(1)), span(`(${rating.count})`, "k"));
    el.title = `CULPA ${rating.average} / 5 from ${rating.count} ${rating.count === 1 ? "review" : "reviews"}`;
    return el;
  }

  function draw() {
    if (!hints || hints.mismatch) {
      document.querySelectorAll(HOST).forEach((el) => el.remove());
      return;
    }
    for (const panel of panelsOnPage()) {
      const code = codeOf(panel);
      // Status and numbers sit in the title row, under the course name, where there is room.
      const anchor = panel.querySelector("mat-panel-title") || panel.querySelector("mat-panel-description");
      const info = code && hints.courses[code];
      const hint = info && courseHint(info);
      if (!anchor) continue;
      remove(panel.querySelector("mat-panel-description")); // placed there by older versions
      const ci = code && intel?.courses?.[code];
      const chips = () => [hint ? pill(hint[1], hint[0], hint[2]) : null, ...(ci ? [seatsReadout(ci, { short: true }), weekReadout(ci.week), ratingReadout(ci.rating)] : [])].filter(Boolean);
      if (!hint && !ci) remove(anchor);
      else place(anchor, JSON.stringify([hint, ci]), chips);
      watchLens(panel.querySelector("mat-expansion-panel-header") || anchor, code);

      for (const row of rowsOf(panel)) {
        const call = callOf(row);
        // The Day/Time/Location cell is the widest; hints go on their own line under it.
        const cell = row.querySelector(".cdk-column-meeting_details") || row.querySelector(".cdk-column-section");
        const s = call && hints.sections[call];
        if (!cell) continue;
        if (!s || s.missing) { remove(cell); continue; }
        const si = intel?.sections?.[call];
        place(cell, JSON.stringify([s, si]), () => {
          const out = [seatsReadout(si), weekReadout(si?.week), ratingReadout(si?.rating, "Instructor")].filter(Boolean);
          if (s.inPlan) out.push(pill("In plan", "ok"));
          if (s.clashes.length) out.push(overlapPill(s.clashes));
          else if (s.planned && s.timed && !s.inPlan && !s.inPlanner) out.push(pill("No conflict", "ok", "No overlap with My Planner or your Antivergil plan"));
          out.push(planButton(call, !s.inPlan));
          return out;
        }, { block: true });
      }
    }

    // My Planner cards: flag the ones that overlap each other or the Antivergil plan.
    for (const card of plannerCards()) {
      const entry = plannerEntry(card);
      const info = entry && hints.planner?.[`${entry.code}|${entry.section}`];
      // Own line under the card's head, so the course title keeps its width.
      const anchor = card.querySelector(".card-head") || card.querySelector(".identifier")?.parentElement;
      if (!anchor) continue;
      remove(anchor);
      const old = card.querySelector(".identifier")?.parentElement; // placed by older versions
      if (old && old !== anchor) remove(old, { after: true });
      const pi = entry && intel?.planner?.[`${entry.code}|${entry.section}`];
      const clashes = info && !info.missing ? info.clashes : [];
      if (!clashes.length && !pi) { remove(anchor, { after: true }); continue; }
      place(anchor, JSON.stringify([clashes, pi]), () => [
        clashes.length ? overlapPill(clashes) : null, seatsReadout(pi), weekReadout(pi?.week),
      ].filter(Boolean), { after: true });
    }
  }

  /* ---------- lens: course card beside the course under the pointer ---------- */

  const LENS_HOST = "vergil-ext-lens";
  const LENS_STYLE = `
    :host { all: initial; position: fixed; z-index: 2147483001; left: 0; top: 0; pointer-events: none; }
    * { box-sizing: border-box; }
    .card { position: fixed; width: 320px; pointer-events: auto; padding: 16px 16px 12px;
      font: 400 13px/1.45 ${FONT}; color: #1F2023; -webkit-font-smoothing: antialiased;
      background: #FFFFFF; border: 1px solid rgba(16,24,40,.08); border-radius: 14px;
      box-shadow: 0 1px 2px rgba(16,24,40,.06), 0 12px 32px rgba(16,24,40,.12);
      opacity: 0; transform: translateY(4px); transition: opacity .16s ease, transform .16s ease; }
    .card.on { opacity: 1; transform: none; }
    .code { font-weight: 600; font-size: 14px; letter-spacing: -.005em; }
    .title { color: #5F6368; margin-top: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 14px 0 12px; }
    .stat { background: #F7F7F8; border-radius: 10px; padding: 8px 10px; }
    .stat .v { font-weight: 600; font-size: 15px; font-variant-numeric: tabular-nums; }
    .stat .l { color: #6B7078; font-size: 11.5px; margin-top: 1px; }
    .up { color: #1F6F4C; } .down { color: #A63D32; } .hot { color: #8A5A0B; } .full { color: #A63D32; }
    svg { display: block; width: 100%; height: 48px; }
    .line { fill: none; stroke: #3D6FB6; stroke-width: 1.75; stroke-linejoin: round; stroke-linecap: round; }
    .area { fill: rgba(61,111,182,.08); stroke: none; }
    .cap { stroke: #C9CCD1; stroke-dasharray: 3 3; stroke-width: 1; }
    .dot { fill: #3D6FB6; }
    .range { display: flex; justify-content: space-between; color: #8A8F98; font-size: 11px; margin-top: 4px; }
    .h { color: #6B7078; font-size: 11.5px; font-weight: 500; margin: 12px 0 4px; }
    ul { list-style: none; padding: 0; margin: 0; }
    li { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; }
    li span:last-child { color: #5F6368; font-variant-numeric: tabular-nums; }
    .foot { color: #8A8F98; font-size: 11px; margin-top: 12px; padding-top: 10px; border-top: 1px solid #EEEFF1; }
    @media (prefers-reduced-motion: reduce) { .card { transition: none; } }
  `;
  const watched = new WeakSet();
  let lens = null;
  let lensTimer = 0;

  function watchLens(target, code) {
    if (!target || watched.has(target)) return;
    watched.add(target);
    target.addEventListener("mouseenter", () => { clearTimeout(lensTimer); lensTimer = setTimeout(() => openLens(target, codeOf(target.closest("mat-expansion-panel")) || code), 350); });
    target.addEventListener("mouseleave", () => { clearTimeout(lensTimer); lensTimer = setTimeout(closeLens, 220); });
  }

  const node = (tag, className, text) => Object.assign(document.createElement(tag), className ? { className } : {}, text !== undefined ? { textContent: text } : {});

  function stat(value, label, className = "") {
    const el = node("div", "stat");
    el.append(node("div", `v ${className}`, value), node("div", "l", label));
    return el;
  }

  function chart(values, capacity) {
    const ns = "http://www.w3.org/2000/svg";
    const W = 288, H = 48;
    const svgEl = (tag, attrs) => { const el = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v)); return el; };
    const max = Math.max(capacity || 0, ...values, 1);
    const x = (i) => (values.length > 1 ? (i / (values.length - 1)) * (W - 4) + 2 : W / 2);
    const y = (v) => H - 3 - (v / max) * (H - 8);
    const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img", "aria-label": "Enrollment over the registration period" });
    if (capacity) svg.append(svgEl("line", { x1: 0, x2: W, y1: y(capacity), y2: y(capacity), class: "cap" }));
    svg.append(svgEl("polygon", { points: `${x(0)},${H} ${pts.join(" ")} ${x(values.length - 1)},${H}`, class: "area" }));
    svg.append(svgEl("polyline", { points: pts.join(" "), class: "line" }));
    svg.append(svgEl("circle", { cx: x(values.length - 1), cy: y(values.at(-1)), r: 2.5, class: "dot" }));
    return svg;
  }

  function lensCard(ci) {
    const card = node("div", "card");
    card.append(node("div", "code", ci.code), node("div", "title", ci.title || ""));
    const ratio = fill(ci.enrolled, ci.capacity);
    const grid = node("div", "grid");
    grid.append(
      stat(typeof ci.enrolled === "number" ? (ci.capacity ? `${Math.round(ratio * 100)}%` : String(ci.enrolled)) : "—",
        typeof ci.enrolled === "number" && ci.capacity ? `${ci.enrolled} of ${ci.capacity} seats` : "seats", toneOf(ratio).trim()),
      stat(typeof ci.week === "number" ? signed(ci.week) : "—", "last 7 days", ci.week > 0 ? "up" : ci.week < 0 ? "down" : ""),
      stat(ci.rating ? ci.rating.average.toFixed(1) : "—", ci.rating ? `CULPA · ${ci.rating.count}` : "no CULPA"));
    card.append(grid);
    if (ci.spark?.length > 1) {
      card.append(node("div", "h", "Enrollment this term"), chart(ci.spark, ci.sparkCapacity));
      const range = node("div", "range");
      range.append(node("span", "", ci.from || ""), node("span", "", ci.to || ""));
      card.append(range);
    }
    if (ci.professors?.length) {
      card.append(node("div", "h", "CULPA by instructor"));
      const ul = node("ul");
      for (const p of ci.professors) { const li = node("li"); li.append(node("span", "", p.name), node("span", "", `${p.average.toFixed(1)} · ${p.count}`)); ul.append(li); }
      card.append(ul);
    } else if (ci.instructors?.length) {
      card.append(node("div", "h", "Instructors"), node("div", "", ci.instructors.join(", ")));
    }
    const foot = [
      ci.offered ? `Offered ${ci.offered.terms} of the last ${ci.offered.total} terms` : null,
      `${ci.sections} ${ci.sections === 1 ? "section" : "sections"}`,
      "antivergil.cc",
    ].filter(Boolean).join(" · ");
    card.append(node("div", "foot", foot));
    return card;
  }

  function openLens(target, code) {
    const ci = code && intel?.courses?.[code];
    if (!ci || !alive || !target.isConnected) return;
    if (!lens) {
      const host = document.createElement(LENS_HOST);
      const root = host.attachShadow({ mode: "closed" });
      const style = document.createElement("style");
      style.textContent = LENS_STYLE;
      root.append(style);
      for (const type of ["click", "mousedown", "keydown"]) host.addEventListener(type, (e) => e.stopPropagation());
      document.documentElement.append(host);
      lens = { host, root, card: null, code: null };
    }
    if (lens.code === code && lens.card) return;
    lens.card?.remove();
    const card = lensCard(ci);
    card.addEventListener("mouseenter", () => clearTimeout(lensTimer));
    card.addEventListener("mouseleave", () => { clearTimeout(lensTimer); lensTimer = setTimeout(closeLens, 220); });
    lens.root.append(card);
    lens.card = card;
    lens.code = code;
    lens.target = target;
    positionLens();
    requestAnimationFrame(() => card.classList.add("on"));
  }

  // Beside the course row: right if there is room, otherwise left, otherwise below. Follows the row
  // while the page scrolls and closes once the row is out of view.
  function positionLens() {
    if (!lens?.card) return;
    const r = lens.target.getBoundingClientRect();
    if (!lens.target.isConnected || r.bottom < 0 || r.top > innerHeight) { closeLens(); return; }
    const w = 320, gap = 12, h = lens.card.offsetHeight;
    let left = r.right + gap, top = r.top;
    if (left + w > innerWidth - 8) left = r.left - w - gap;
    if (left < 8) { left = Math.min(Math.max(8, r.left), innerWidth - w - 8); top = r.bottom + gap; }
    top = Math.min(Math.max(8, top), Math.max(8, innerHeight - h - 8));
    Object.assign(lens.card.style, { left: `${left}px`, top: `${top}px` });
  }
  let lensFrame = 0;
  const followLens = () => { if (lens?.card && !lensFrame) lensFrame = requestAnimationFrame(() => { lensFrame = 0; positionLens(); }); };

  function closeLens() {
    if (!lens?.card) return;
    lens.card.remove();
    lens.card = null;
    lens.code = null;
    lens.target = null;
  }
  window.addEventListener("scroll", followLens, { passive: true, capture: true });
  window.addEventListener("resize", followLens, { passive: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLens(); });

  /* ---------- Antivergil plan → My Planner ---------- */
  // A small card at the bottom left lists plan courses that My Planner does not have. Nothing is
  // added until the user confirms; then each course is opened on Vergil and Vergil's own
  // "Add to Plan" button is pressed, one at a time, in this tab. Registration is never touched.

  const SYNC_HOST = "vergil-ext-sync";
  const SYNC_STYLE = `
    :host { all: initial; position: fixed; left: 16px; bottom: 16px; z-index: 2147483002; }
    * { box-sizing: border-box; }
    .card { width: 340px; max-height: 70vh; overflow: auto; padding: 14px 16px; font: 400 13px/1.45 ${FONT}; color: #1F2023;
      -webkit-font-smoothing: antialiased; background: #FFFFFF; border: 1px solid rgba(16,24,40,.08); border-radius: 14px;
      box-shadow: 0 1px 2px rgba(16,24,40,.06), 0 12px 32px rgba(16,24,40,.14); }
    .row { display: flex; align-items: center; gap: 10px; }
    .grow { flex: 1; min-width: 0; }
    .title { font-weight: 600; }
    .muted { color: #6B7078; font-size: 12px; }
    ul { list-style: none; margin: 10px 0; padding: 0; border-top: 1px solid #EEEFF1; }
    li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid #EEEFF1; }
    li .code { font-weight: 500; }
    li .state { margin-left: auto; font-size: 12px; color: #6B7078; }
    li .ok { color: #1F6F4C; } li .bad { color: #A63D32; }
    input[type=checkbox] { width: 16px; height: 16px; accent-color: #1F2023; margin: 0; }
    .actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
    button { all: unset; cursor: pointer; font: 500 13px/1 ${FONT}; padding: 8px 12px; border-radius: 999px; border: 1px solid #D5D8DC; color: #1F2023; background: #FFFFFF; }
    button:hover { background: #F5F6F7; }
    button.primary { background: #1F2023; color: #FFFFFF; border-color: #1F2023; }
    button.primary:hover { background: #3A3B40; }
    button[disabled] { opacity: .45; cursor: default; }
    button:focus-visible { outline: 2px solid #8AA4C8; outline-offset: 2px; }
    .x { padding: 4px 8px; border: 0; color: #6B7078; font-size: 16px; }
    .bar { height: 4px; border-radius: 99px; background: #E6E8EB; overflow: hidden; margin-top: 10px; }
    .bar b { display: block; height: 100%; background: #1F2023; transition: width .2s ease; }
    .note { margin-top: 8px; font-size: 12px; color: #6B7078; }
  `;
  let offer = null; // { term, items, siteSeen, siteSignedIn } from the background
  let run = null; // { term, items, index, results }
  let syncView = "offer"; // offer | review
  let picked = new Set();
  let sync = null;
  let running = false;

  const offerKey = () => (offer ? `${offer.term}:${offer.items.map((i) => `${i.vergilCode}|${i.section}`).join(",")}` : "");

  async function dismissedKey() {
    try { return (await chrome.storage.local.get("plannerSyncDismissed")).plannerSyncDismissed || ""; } catch { return ""; }
  }

  function syncRoot() {
    if (!sync) {
      const host = document.createElement(SYNC_HOST);
      const root = host.attachShadow({ mode: "closed" });
      for (const type of ["click", "mousedown", "keydown"]) host.addEventListener(type, (e) => e.stopPropagation());
      document.documentElement.append(host);
      sync = { host, root };
    }
    return sync.root;
  }
  function hideSync() { sync?.host.remove(); sync = null; }

  const el = (tag, className, textValue) => Object.assign(document.createElement(tag), className ? { className } : {}, textValue !== undefined ? { textContent: textValue } : {});
  function btn(label, onClick, className = "") {
    const b = el("button", className, label);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }
  const itemLabel = (item) => `${item.code} · Section ${item.section}`;

  async function drawSync() {
    if (!alive) return;
    if (run) { drawRun(); return; }
    if (!offer?.items.length || (syncView === "offer" && (await dismissedKey()) === offerKey())) { hideSync(); return; }
    const root = syncRoot();
    root.replaceChildren(Object.assign(document.createElement("style"), { textContent: SYNC_STYLE }));
    const card = el("div", "card");
    const n = offer.items.length;
    if (syncView === "offer") {
      const head = el("div", "row");
      const textBox = el("div", "grow");
      textBox.append(el("div", "title", `${n} ${n === 1 ? "course" : "courses"} from Antivergil not in My Planner`),
        el("div", "muted", offer.siteSeen ? `${offer.term} · from your plan on antivergil.cc` : `${offer.term} · from your Antivergil plan`));
      head.append(textBox, btn("Review", () => { syncView = "review"; picked = new Set(offer.items.map((i) => i.classId)); drawSync(); }, "primary"),
        btn("×", async () => { try { await chrome.storage.local.set({ plannerSyncDismissed: offerKey() }); } catch { /* orphaned */ } hideSync(); }, "x"));
      card.append(head);
    } else {
      card.append(el("div", "title", "Add to Vergil's My Planner"), el("div", "muted", `${offer.term} · courses in your Antivergil plan that My Planner doesn't have`));
      const ul = el("ul");
      for (const item of offer.items) {
        const li = el("li");
        const box = el("input");
        box.type = "checkbox";
        box.checked = picked.has(item.classId);
        box.setAttribute("aria-label", itemLabel(item));
        box.addEventListener("change", () => { if (box.checked) picked.add(item.classId); else picked.delete(item.classId); drawSync(); });
        li.append(box, el("span", "code", item.code), el("span", "muted", `Section ${item.section}`));
        ul.append(li);
      }
      const count = offer.items.filter((i) => picked.has(i.classId)).length;
      const actions = el("div", "actions");
      const go = btn(`Add ${count} to My Planner`, startSync, "primary");
      go.disabled = count === 0;
      actions.append(btn("Cancel", () => { syncView = "offer"; drawSync(); }), go);
      card.append(ul, el("div", "note", "This presses Vergil's own “Add to Plan” for each course, one at a time, in this tab. It only adds to My Planner — it does not register you for anything."), actions);
    }
    root.append(card);
  }

  function drawRun() {
    const root = syncRoot();
    root.replaceChildren(Object.assign(document.createElement("style"), { textContent: SYNC_STYLE }));
    const card = el("div", "card");
    const done = run.index >= run.items.length;
    const added = run.results.filter((r) => r.ok).length;
    const failed = run.results.length - added;
    card.append(el("div", "title", done
      ? `Added ${added} to My Planner${failed ? `, ${failed} not added` : ""}`
      : `Adding to My Planner · ${run.index + 1} of ${run.items.length}`));
    if (!done) card.append(el("div", "muted", itemLabel(run.items[run.index])));
    const bar = el("div", "bar");
    const fillEl = el("b");
    fillEl.style.width = `${Math.round((run.index / run.items.length) * 100)}%`;
    bar.append(fillEl);
    card.append(bar);
    const ul = el("ul");
    run.items.forEach((item, i) => {
      const li = el("li");
      const r = run.results[i];
      li.append(el("span", "code", item.code), el("span", "muted", `Section ${item.section}`),
        el("span", `state ${r ? (r.ok ? "ok" : "bad") : ""}`, r ? (r.ok ? "Added" : r.error) : i === run.index ? "Working…" : "Waiting"));
      ul.append(li);
    });
    card.append(ul);
    const actions = el("div", "actions");
    if (done) actions.append(btn("Done", async () => { await send({ type: "planner-sync-stop", clear: true }); run = null; syncView = "offer"; last = ""; schedule(); drawSync(); }, "primary"));
    else actions.append(btn("Stop", async () => { const res = await send({ type: "planner-sync-stop" }); run = res?.run || null; drawSync(); }));
    card.append(actions);
    root.append(card);
  }

  async function startSync() {
    const items = offer.items.filter((i) => picked.has(i.classId));
    const res = await send({ type: "planner-sync-start", term: offer.term, items });
    if (!res?.run) return;
    run = res.run;
    drawSync();
    continueSync();
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitFor(find, timeout) {
    const end = Date.now() + timeout;
    for (;;) {
      const found = find();
      if (found) return found;
      if (Date.now() > end || !alive) return null;
      await sleep(250);
    }
  }

  // One course: find it on this search page, open the section and press Vergil's "Add to Plan".
  async function addOnPage(item) {
    const panel = await waitFor(() => panelsOnPage().find((x) => codeOf(x) === item.vergilCode), 20000);
    if (!panel) return { ok: false, error: "Not listed on Vergil for this term" };
    if (!panel.classList.contains("mat-expanded")) panel.querySelector("mat-expansion-panel-header")?.click();
    const row = await waitFor(() => rowsOf(panel).find((r) => text(r.querySelector(".cdk-column-section")) === item.section), 10000);
    if (!row) return { ok: false, error: `Section ${item.section} not on Vergil` };
    const planButtonOf = () => {
      const detail = row.nextElementSibling;
      if (!detail?.classList.contains("detail-expand-row")) return null;
      return [...detail.querySelectorAll("button")].find((b) => /^(Add to Plan|Remove from Plan)$/.test(text(b))) || null;
    };
    let vergilButton = await waitFor(planButtonOf, 1500);
    if (!vergilButton) { row.click(); vergilButton = await waitFor(planButtonOf, 6000); }
    if (!vergilButton) return { ok: false, error: "Vergil showed no Add to Plan button" };
    if (text(vergilButton) === "Remove from Plan") return { ok: true }; // already in My Planner
    if (vergilButton.disabled) return { ok: false, error: "Vergil doesn't allow adding it" };
    vergilButton.click();
    const confirmed = await waitFor(() => text(planButtonOf()) === "Remove from Plan", 12000);
    return confirmed ? { ok: true } : { ok: false, error: "Vergil didn't confirm" };
  }

  async function continueSync() {
    if (running || !run || !alive) return;
    running = true;
    try {
      while (run && run.index < run.items.length && alive) {
        const item = run.items[run.index];
        const here = new URL(location.href);
        if (here.pathname !== "/vergil/search" || here.searchParams.get("keyword") !== item.vergilCode) {
          location.assign(item.url); // the script starts again on the new page and carries on
          return;
        }
        drawRun();
        const result = await addOnPage(item);
        const res = await send({ type: "planner-sync-step", ok: result.ok, error: result.error });
        run = res?.run || null;
        if (run) drawRun();
        await sleep(600);
      }
    } finally {
      running = false;
    }
  }

  async function resumeSync() {
    const res = await send({ type: "planner-sync-state" });
    run = res?.run || null;
    if (run) { drawRun(); continueSync(); }
  }

  /* ---------- HUD: floating window over the page ---------- */

  const HUD_HOST = "vergil-ext-hud";
  const HUD_STYLE = `
    :host { all: initial; position: fixed; z-index: 2147483000; font: 13px/1.4 ${FONT}; }
    .win { position: relative; box-sizing: border-box; display: flex; flex-direction: column; width: 100%; height: 100%;
      background: #FFFFFF; border: 1px solid rgba(16,24,40,.08); border-radius: 14px;
      box-shadow: 0 1px 2px rgba(16,24,40,.06), 0 16px 40px rgba(16,24,40,.14); overflow: hidden; resize: both;
      min-width: 300px; min-height: 240px; max-width: 640px; }
    .bar { display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 6px 0 14px; background: #FFFFFF;
      border-bottom: 1px solid #EEEFF1; cursor: grab; user-select: none; flex: none;
      font: 600 13px/1 ${FONT}; color: #1F2023; -webkit-font-smoothing: antialiased; }
    .bar:active { cursor: grabbing; }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: #3D7A63; }
    .dot.alert { background: #C2493D; }
    .title { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .status { color: #6B7078; font-weight: 400; font-size: 12px; }
    .status.alert { color: #A63D32; }
    .bar button, .tab { all: unset; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; color: #6B7078; }
    .bar button { width: 28px; height: 28px; }
    .bar button:hover { background: #F1F2F4; color: #1F2023; }
    button:focus-visible, .tab:focus-visible { outline: 2px solid #8AA4C8; outline-offset: 1px; }
    iframe { flex: 1; width: 100%; border: 0; background: #FFFFFF; }
    .tab { position: fixed; right: 0; top: 45%; padding: 12px 8px; writing-mode: vertical-rl; gap: 8px;
      background: #FFFFFF; color: #1F2023; border: 1px solid rgba(16,24,40,.1); border-right: 0;
      border-radius: 10px 0 0 10px; font: 500 12px/1 ${FONT}; box-shadow: 0 4px 16px rgba(16,24,40,.1); }
    .tab:hover { background: #F7F7F8; }
  `;
  function lineIcon(d) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    for (const [k, v] of Object.entries({ width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round" })) svg.setAttribute(k, v);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    svg.append(path);
    return svg;
  }
  let hud = null;

  function hudGeometry(state) {
    const w = Math.min(Math.max(state.w || 380, 300), 640);
    const h = Math.min(Math.max(state.h || Math.min(720, innerHeight - 150), 240), innerHeight - 16);
    const x = Math.min(Math.max(state.x ?? innerWidth - w - 16, 8), Math.max(8, innerWidth - w - 8));
    const y = Math.min(Math.max(state.y ?? 120, 8), Math.max(8, innerHeight - 48));
    return { x, y, w, h };
  }

  async function hudState() {
    try { return (await chrome.storage.local.get("hudState")).hudState || {}; } catch { return {}; }
  }
  function saveHud(patch) {
    hudState().then((state) => { try { chrome.storage.local.set({ hudState: { ...state, ...patch } }); } catch { /* orphaned */ } });
  }

  async function showHud() {
    if (hud || !alive) return;
    const state = await hudState();
    const host = document.createElement(HUD_HOST);
    const root = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = HUD_STYLE;
    root.append(style);
    for (const type of ["click", "mousedown", "keydown", "wheel"]) host.addEventListener(type, (e) => e.stopPropagation());
    document.documentElement.append(host);
    hud = { host, root, frame: null };
    render(state.open !== true); // the page itself carries the information; the window is opt-in
  }

  function render(collapsed) {
    const { host, root } = hud;
    root.querySelector(".win, .tab")?.remove();
    if (collapsed) {
      host.style.cssText = "";
      const tab = document.createElement("button");
      tab.className = "tab";
      tab.type = "button";
      const light = document.createElement("span");
      light.className = "dot" + (hudConflicts ? " alert" : "");
      tab.append(light, document.createTextNode("Vergil"));
      tab.title = hudConflicts ? `Open the Vergil Extension window (${hudConflicts} conflicts)` : "Open the Vergil Extension window";
      tab.addEventListener("click", () => { saveHud({ open: true }); render(false); });
      root.append(tab);
      return;
    }
    hudState().then((state) => {
      const g = hudGeometry(state);
      Object.assign(host.style, { left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px` });
    });
    const win = document.createElement("div");
    win.className = "win";
    const bar = document.createElement("div");
    bar.className = "bar";
    const dot = document.createElement("span");
    dot.className = "dot";
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = "Vergil";
    const status = document.createElement("span");
    status.className = "status";
    hud.dot = dot;
    hud.status = status;
    updateHudStatus();
    const min = document.createElement("button");
    min.type = "button";
    min.title = "Minimize";
    min.setAttribute("aria-label", "Minimize");
    min.append(lineIcon("M5 12h14"));
    min.addEventListener("click", () => { saveHud({ open: false }); render(true); });
    bar.append(dot, title, status, min);
    // The frame is created once and kept, so its state survives minimizing.
    if (!hud.frame) {
      hud.frame = document.createElement("iframe");
      hud.frame.src = chrome.runtime.getURL("hud/hud.html");
      hud.frame.title = "Vergil Extension";
      hud.frame.allow = "";
    }
    win.append(bar, hud.frame);
    root.append(win);
    drag(bar, win);
  }

  function drag(bar, win) {
    let start = null;
    bar.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const rect = hud.host.getBoundingClientRect();
      start = { px: e.clientX, py: e.clientY, x: rect.left, y: rect.top };
      bar.setPointerCapture(e.pointerId);
      hud.frame.style.pointerEvents = "none";
    });
    bar.addEventListener("pointermove", (e) => {
      if (!start) return;
      const g = hudGeometry({ x: start.x + e.clientX - start.px, y: start.y + e.clientY - start.py, w: hud.host.offsetWidth, h: hud.host.offsetHeight });
      Object.assign(hud.host.style, { left: `${g.x}px`, top: `${g.y}px` });
    });
    bar.addEventListener("pointerup", () => {
      if (!start) return;
      start = null;
      hud.frame.style.pointerEvents = "";
      saveHud({ x: parseInt(hud.host.style.left, 10), y: parseInt(hud.host.style.top, 10) });
    });
    // The window is resizable (CSS resize); keep the host the same size and remember it.
    let resizeTimer = 0;
    new ResizeObserver(() => {
      if (!win.isConnected) return;
      Object.assign(hud.host.style, { width: `${win.offsetWidth}px`, height: `${win.offsetHeight}px` });
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => saveHud({ w: win.offsetWidth, h: win.offsetHeight }), 400);
    }).observe(win);
  }

  // Conflicts among My Planner / Antivergil plan classes on this page, shown in the title bar.
  let hudConflicts = 0;
  function updateHudStatus() {
    hudConflicts = hints && !hints.mismatch ? Object.values(hints.planner || {}).filter((p) => p.clashes?.length).length : 0;
    if (!hud?.status) return;
    const text = !hints ? "" : hints.mismatch ? `Vergil shows ${hints.mismatch}` : hudConflicts ? `${hudConflicts} conflict${hudConflicts === 1 ? "" : "s"}` : "No conflicts";
    if (hud.status.textContent !== text) hud.status.textContent = text;
    hud.status.className = "status" + (hudConflicts ? " alert" : "");
    hud.dot.className = "dot" + (hudConflicts ? " alert" : "");
  }

  function hideHud() {
    hud?.host.remove();
    hud = null;
  }

  async function syncHud() {
    let settings = {};
    try { settings = (await chrome.storage.local.get("settings")).settings || {}; } catch { return; }
    if (settings.vergilHud === false) hideHud();
    else showHud();
  }

  /* ---------- messaging ---------- */

  function send(message) {
    try {
      return chrome.runtime.sendMessage(message).catch(() => null);
    } catch {
      // Extension was reloaded or removed; this copy of the script is orphaned.
      stop();
      return Promise.resolve(null);
    }
  }

  function stop() {
    alive = false;
    observer.disconnect();
    document.querySelectorAll(HOST).forEach((el) => el.remove());
    lens?.host.remove();
    lens = null;
    hideSync();
    hideHud();
  }

  function tick() {
    timer = 0;
    if (!alive) return;
    let data;
    try { data = collect(); } catch { return; }
    const key = JSON.stringify(data);
    if (key !== last) {
      last = key;
      send({ type: "vergil-page", report: data }).then((res) => {
        if (!res) return;
        hints = res.hints || null;
        draw();
        updateHudStatus();
      });
      // Seats, trend and reviews come second: the public files can take a moment the first time.
      if (!run) send({ type: "planner-offer", report: data }).then((res) => {
        if (!res || run) return;
        offer = res.offer || null;
        if (syncView === "review" && !offer?.items.length) syncView = "offer";
        drawSync();
      });
      const asked = key;
      send({ type: "vergil-intel", report: data }).then((res) => {
        if (!res || asked !== last) return;
        intel = res.intel || null;
        draw();
      });
    }
    draw(); // Angular may have re-rendered rows; put hints back.
  }

  const schedule = () => { if (!timer && alive) timer = setTimeout(tick, 300); };
  const observer = new MutationObserver((records) => {
    // Ignore our own hint hosts.
    if (records.every((r) => [...r.addedNodes, ...r.removedNodes].every((n) => [HOST, LENS_HOST, SYNC_HOST].includes(n.nodeName.toLowerCase())) && r.type === "childList")) return;
    schedule();
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("popstate", schedule);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { last = ""; schedule(); } });
  // Plan or settings changed (here, in the side panel or by sync): ask for fresh hints.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && (changes.plans || changes.settings || changes.sitePlan)) { last = ""; schedule(); }
      if (area === "local" && changes.settings) syncHud();
    });
  } catch { /* orphaned */ }
  schedule();
  syncHud();
  resumeSync();
})();
