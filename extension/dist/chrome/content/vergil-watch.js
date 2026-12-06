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
    return { term, focus, visible, calls, planner };
  }

  const plannerCards = () => [...document.querySelectorAll("mat-card.planner-class-card")];
  function plannerEntry(card) {
    const code = text(card.querySelector(".identifier"));
    const section = [...card.querySelectorAll("strong")].map(text).map((t) => t.match(/^Section\s+([A-Z0-9]{3})$/)?.[1]).find(Boolean) || null;
    return CODE.test(code) ? { code, section } : null;
  }

  /* ---------- hints ---------- */

  const STYLE = `
    :host { all: initial; display: inline-flex; gap: 4px; margin-left: 8px; vertical-align: middle; }
    :host([data-block]) { display: flex; flex-wrap: wrap; margin: 6px 0 0; }
    :host([data-block]) .pill { white-space: normal; height: auto; min-height: 20px; }
    .pill, button {
      font: 500 11px/18px Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
      height: 20px; padding: 0 7px; border-radius: 6px; border: 1px solid transparent; white-space: nowrap;
      display: inline-flex; align-items: center; gap: 4px;
    }
    .ok { background: rgba(101,136,181,.12); color: #4F719D; }
    .bad { background: rgba(181,74,74,.10); color: #B54A4A; }
    .warn { background: rgba(196,145,40,.13); color: #9A6A12; }
    .muted { background: #F0F2F5; color: #717780; }
    button { cursor: pointer; background: #FFFFFF; color: #4F719D; border-color: #E3E6EA; }
    button:hover { border-color: #6588B5; }
    button:focus-visible { outline: 2px solid #6588B5; outline-offset: 1px; }
    button[disabled] { opacity: .6; cursor: default; }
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

  function draw() {
    if (!hints || hints.mismatch) {
      document.querySelectorAll(HOST).forEach((el) => el.remove());
      return;
    }
    for (const panel of panelsOnPage()) {
      const code = codeOf(panel);
      const anchor = panel.querySelector("mat-panel-description") || panel.querySelector("mat-panel-title");
      const info = code && hints.courses[code];
      const hint = info && courseHint(info);
      if (!anchor) continue;
      if (!hint) remove(anchor);
      else place(anchor, hint.join("|"), () => [pill(hint[1], hint[0], hint[2])]);

      for (const row of rowsOf(panel)) {
        const call = callOf(row);
        // The Day/Time/Location cell is the widest; hints go on their own line under it.
        const cell = row.querySelector(".cdk-column-meeting_details") || row.querySelector(".cdk-column-section");
        const s = call && hints.sections[call];
        if (!cell) continue;
        if (!s || s.missing) { remove(cell); continue; }
        const key = JSON.stringify(s);
        place(cell, key, () => {
          const out = [];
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
      // Own line under the card's title row, so the course title keeps its width.
      const anchor = card.querySelector(".identifier")?.parentElement;
      if (!anchor) continue;
      remove(anchor); // hints placed inside the title row by older versions
      if (!info || info.missing || !info.clashes.length) { remove(anchor, { after: true }); continue; }
      place(anchor, JSON.stringify(info.clashes), () => [overlapPill(info.clashes)], { after: true });
    }
  }

  /* ---------- HUD: floating window over the page ---------- */

  const HUD_HOST = "vergil-ext-hud";
  const HUD_STYLE = `
    :host { all: initial; position: fixed; z-index: 2147483000; font: 13px/1.4 Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
    .win { box-sizing: border-box; display: flex; flex-direction: column; width: 100%; height: 100%; background: #F8F9FB; border: 1px solid #E3E6EA;
      border-radius: 10px; box-shadow: 0 8px 24px rgba(23,25,28,.16); overflow: hidden; resize: both; min-width: 300px; min-height: 240px; max-width: 640px; }
    .bar { display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 6px 0 10px; background: #FFFFFF; border-bottom: 1px solid #E3E6EA;
      cursor: grab; user-select: none; color: #17191C; font-weight: 600; font-size: 12px; flex: none; }
    .bar:active { cursor: grabbing; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #6588B5; }
    .title { flex: 1; }
    .bar button, .tab { all: unset; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; color: #717780; }
    .bar button { width: 24px; height: 24px; }
    .bar button:hover { background: #F0F2F5; color: #17191C; }
    button:focus-visible, .tab:focus-visible { outline: 2px solid #6588B5; outline-offset: 1px; }
    iframe { flex: 1; width: 100%; border: 0; background: #F8F9FB; }
    .tab { position: fixed; right: 0; top: 45%; padding: 10px 6px; writing-mode: vertical-rl; background: #6588B5; color: #FFFFFF;
      border-radius: 8px 0 0 8px; font-weight: 600; font-size: 12px; letter-spacing: .04em; box-shadow: 0 4px 12px rgba(23,25,28,.18); }
    .tab:hover { background: #4F719D; }
    @media (prefers-color-scheme: dark) {
      .win, iframe { background: #15171A; border-color: #30353D; }
      .bar { background: #1C1F24; border-color: #30353D; color: #F1F3F5; }
      .bar button { color: #959BA5; } .bar button:hover { background: #252930; color: #F1F3F5; }
    }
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
    render(state.collapsed);
  }

  function render(collapsed) {
    const { host, root } = hud;
    root.querySelector(".win, .tab")?.remove();
    if (collapsed) {
      host.style.cssText = "";
      const tab = document.createElement("button");
      tab.className = "tab";
      tab.type = "button";
      tab.textContent = "Vergil";
      tab.title = "Open the Vergil Extension window";
      tab.addEventListener("click", () => { saveHud({ collapsed: false }); render(false); });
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
    title.textContent = "Vergil Extension";
    const min = document.createElement("button");
    min.type = "button";
    min.title = "Minimize";
    min.setAttribute("aria-label", "Minimize");
    min.append(lineIcon("M5 12h14"));
    min.addEventListener("click", () => { saveHud({ collapsed: true }); render(true); });
    bar.append(dot, title, min);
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
      });
    }
    draw(); // Angular may have re-rendered rows; put hints back.
  }

  const schedule = () => { if (!timer && alive) timer = setTimeout(tick, 300); };
  const observer = new MutationObserver((records) => {
    // Ignore our own hint hosts.
    if (records.every((r) => [...r.addedNodes, ...r.removedNodes].every((n) => n.nodeName === HOST.toUpperCase()) && r.type === "childList")) return;
    schedule();
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("popstate", schedule);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { last = ""; schedule(); } });
  // Plan or settings changed (here, in the side panel or by sync): ask for fresh hints.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && (changes.plans || changes.settings)) { last = ""; schedule(); }
      if (area === "local" && changes.settings) syncHud();
    });
  } catch { /* orphaned */ }
  schedule();
  syncHud();
})();
