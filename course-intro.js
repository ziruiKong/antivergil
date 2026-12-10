// Course intro: a guided walk through the course popup. The spotlight moves over each part of
// the Overview, then a demo hand taps through Materials, Reviews and Academy, and ends on the
// add buttons. Shares the look of the Browse intro (browse-intro.css).
(function () {
  const SEEN_KEY = "antivergil-course-intro-v1";
  const STEP_MS = 4200;
  const text = (node) => (node?.textContent || "").replace(/\s+/g, " ").trim();
  const fact = (m, label) => {
    const row = [...m.querySelectorAll(".course-facts > div")].find((d) => text(d.querySelector("b")) === label);
    return row ? text(row).slice(label.length).trim() : "";
  };
  const q = (sel) => (m) => m.querySelector(sel);

  // Each step: which tab it lives on, what to light up, what to say. `tap` makes the demo hand
  // press that tab first, the way a student would.
  const STEPS = [
    { tab: "overview", target: q(".m-folder-head"), title: "Everything about one course", body: (m) =>
      `${text(m.querySelector(".course-code-label"))}. Four tabs, one popup. Here's the tour.` },
    { tab: "overview", target: q(".m-dept-link"), title: "Department", body: () => "Tap it to see every course this department offers this term." },
    { tab: "overview", target: q(".course-overview-main"), title: "About", body: () => "The official catalog description, word for word." },
    { tab: "overview", target: q(".course-facts"), title: "This section at a glance", body: (m) => {
      const meets = fact(m, "Meets");
      return `Term, credits, format and meeting time${meets && meets !== "TBA" ? ` (${meets})` : ""}, all for the section you picked.`;
    } },
    { tab: "overview", target: q(".course-facts .instructor-link"), title: "Instructor", body: (m) =>
      `${text(m.querySelector(".course-facts .instructor-link"))}. Tap for ratings and every course they've taught.` },
    { tab: "overview", target: q(".course-entry-links"), title: "Straight to Vergil", body: (m) => m.querySelector("#course-email-alert")
      ? "Open the official listing, or follow the section and get an email when a seat opens."
      : "Open the official listing on Vergil to register." },
    { tab: "overview", target: (m) => m.querySelector('.ov-block[aria-label="Enrollment"] .ov-block-body > :not(.course-overview-history)') && m.querySelector('.ov-block[aria-label="Enrollment"]'),
      title: "Seats right now", body: (m) => {
        const meter = text(m.querySelector(".course-seat-meter span"));
        return meter ? `Enrolled, capacity and open seats. This section is ${meter}.` : "Enrolled, capacity and open seats, refreshed from the registrar.";
      } },
    { tab: "overview", target: q(".course-overview-history"), title: "How enrollment moved", body: () =>
      "Day by day through registration, compared with past terms. A steep early climb means it fills fast." },
    { tab: "overview", target: q('.ov-block[aria-label="Requirements"]'), title: "Can you take it?", body: () =>
      "Prerequisites, which schools it's open to, program restrictions and approvals. Check here before you plan around it." },
    { tab: "overview", target: q('.ov-block[aria-label="All sections"]'), title: "Every section", body: (m) => {
      const n = m.querySelectorAll(".sections-table tbody tr").length;
      return n > 1 ? `${n} sections. Yours is in bold; tap another to switch.` : "Only one section this term. Instructor, time, room and seats in one row.";
    } },
    { tab: "materials", tap: true, target: q("#m-panel-materials"), title: "Materials", body: () =>
      "Shared PDFs from students who took it: syllabi, notes, study guides. Upload one (1 MB max) to earn a point." },
    { tab: "reviews", tap: true, target: q("#m-panel-reviews"), title: "Reviews", body: () =>
      "Rate it and leave an anonymous comment. Ratings from other sites sit beside them." },
    { tab: "academy", tap: true, target: q("#m-panel-academy"), title: "Resources", body: () =>
      "A display shelf of free books, lecture videos and course sites. Hover one for details; videos play right here." },
    { tab: "overview", tap: true, target: q(".modal-actions"), title: "Make it yours", body: () =>
      "Add to schedule puts it on your week. Add to plan keeps it on a shortlist for later." },
  ];

  let tour = null;
  const body = () => document.getElementById("modal-body");
  const usable = (m) => STEPS.filter((step) => (!step.tab || m.querySelector(`[data-mtab="${step.tab}"]`)) && step.target(m));

  function build() {
    const root = document.createElement("div");
    root.className = "browse-tour course-tour";
    root.innerHTML = `
      <div class="bt-shield"></div>
      <div class="bt-spot" aria-hidden="true"></div>
      <div class="bt-tip" role="dialog" aria-modal="true" aria-label="How the course page works">
        <div class="bt-tip-head"><small class="bt-count"></small><span class="bt-bar"><i></i></span></div>
        <h2 class="bt-title"></h2>
        <p class="bt-body"></p>
        <div class="bt-controls">
          <button type="button" class="bt-skip" data-bt-close>Skip tour</button>
          <button type="button" class="bt-prev" data-bt-prev aria-label="Previous"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M13.5 8H3.5M8 3.5 3.5 8 8 12.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"/></svg></button>
          <button type="button" class="bt-next" data-bt-next>Next</button>
        </div>
        <div class="bt-end">
          <button type="button" class="bt-replay" data-bt-replay>Replay</button>
          <button type="button" class="bt-start" data-bt-close>Got it</button>
        </div>
      </div>`;
    return root;
  }

  // Spotlight follows the target every frame (it moves while the popup scrolls); the caption
  // sits beside it when there is room, otherwise below or above, never on top of it.
  function place() {
    if (!tour) return;
    const { root, m, steps } = tour;
    const step = steps[tour.index];
    const target = tour.done ? null : step && step.target(m);
    const spot = root.querySelector(".bt-spot");
    const tip = root.querySelector(".bt-tip");
    const vw = Math.min(innerWidth, Math.round(document.body.getBoundingClientRect().right) || innerWidth); // the AI side panel narrows the page
    const vh = innerHeight;
    if (target) {
      const raw = target.getBoundingClientRect();
      const box = document.querySelector("#modal .modal")?.getBoundingClientRect();
      const top = Math.max(raw.top, box ? box.top : 0);
      const bottom = Math.min(raw.bottom, box ? box.bottom : vh);
      const r = { left: raw.left, right: raw.right, top, bottom, width: raw.width, height: Math.max(0, bottom - top) };
      const pad = 6;
      spot.style.transform = `translate(${r.left - pad}px, ${r.top - pad}px)`;
      spot.style.width = `${r.width + pad * 2}px`;
      spot.style.height = `${r.height + pad * 2}px`;
      const tw = Math.min(340, vw - 32);
      const th = tip.offsetHeight || 180;
      const midY = Math.min(Math.max(16, r.top + r.height / 2 - th / 2), vh - th - 16);
      let x;
      let y;
      if (r.right + 24 + tw <= vw - 16) { x = r.right + 24; y = midY; }
      else if (r.left - 24 - tw >= 16) { x = r.left - 24 - tw; y = midY; }
      else if (r.bottom + 18 + th <= vh - 16) { x = Math.min(Math.max(16, r.left), vw - tw - 16); y = r.bottom + 18; }
      else if (r.top - 18 - th >= 16) { x = Math.min(Math.max(16, r.left), vw - tw - 16); y = r.top - 18 - th; }
      else { x = 16; y = vh - th - 16; }
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
    tour.frame = requestAnimationFrame(place);
  }

  const sleep = (run, ms) => new Promise((resolve) => { run.timer = setTimeout(resolve, ms); });

  // The demo hand glides to a tab, presses, and the tab really switches.
  async function tapTab(run, name, seq) {
    const tab = run.m.querySelector(`[data-mtab="${name}"]`);
    if (!tab || tab.classList.contains("active")) return;
    const helpers = window.AntivergilBrowseIntro;
    tab.scrollIntoView({ block: "nearest", behavior: "smooth" });
    if (!helpers?.makeHand) { tab.click(); return; }
    const hand = run.hand || (run.hand = helpers.makeHand());
    const r = tab.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (!hand.classList.contains("is-in")) {
      helpers.moveHand(hand, x + 80, y + 70);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      hand.classList.add("is-in");
    }
    hand.classList.add("is-gliding");
    helpers.moveHand(hand, x, y);
    await sleep(run, 600);
    if (tour !== run || run.seq !== seq) return;
    hand.classList.add("is-grabbing");
    await sleep(run, 160);
    if (tour !== run || run.seq !== seq) return;
    tab.click();
    hand.classList.remove("is-grabbing");
    await sleep(run, 200);
    if (tour !== run || run.seq !== seq) return;
    hand.classList.remove("is-in");
  }

  async function show(index) {
    if (!tour) return;
    const run = tour;
    const seq = ++run.seq;
    clearTimeout(run.timer);
    run.done = false;
    run.index = Math.max(0, Math.min(run.steps.length - 1, index));
    const step = run.steps[run.index];
    const { root, m } = run;
    root.classList.remove("is-done");
    root.querySelector(".bt-count").textContent = `${String(run.index + 1).padStart(2, "0")} / ${run.steps.length}`;
    root.querySelector(".bt-title").textContent = step.title;
    root.querySelector(".bt-body").textContent = step.body(m);
    root.querySelector(".bt-prev").disabled = run.index === 0;
    const tip = root.querySelector(".bt-tip");
    tip.classList.remove("is-swap");
    void tip.offsetWidth;
    tip.classList.add("is-swap");
    const bar = root.querySelector(".bt-bar i");
    bar.style.animation = "none";
    void bar.offsetWidth;
    bar.style.animation = "";
    bar.style.animationDuration = `${STEP_MS}ms`;
    const active = m.querySelector(".m-folder-tab.active")?.dataset.mtab;
    if (step.tab && step.tab !== active) {
      if (step.tap) await tapTab(run, step.tab, seq);
      else m.querySelector(`[data-mtab="${step.tab}"]`)?.click();
      if (tour !== run || run.seq !== seq) return;
      // A tap cut short still has to land on the right tab.
      m.querySelector(`[data-mtab="${step.tab}"]:not(.active)`)?.click();
    }
    const target = step.target(m);
    target?.scrollIntoView({ block: target.offsetHeight > innerHeight * .6 ? "start" : "center", behavior: "smooth" });
    run.timer = setTimeout(() => (run.index + 1 < run.steps.length ? show(run.index + 1) : finish()), STEP_MS);
  }

  function finish() {
    if (!tour) return;
    const { root } = tour;
    tour.done = true;
    tour.seq += 1;
    tour.hand?.classList.remove("is-in");
    clearTimeout(tour.timer);
    root.classList.add("is-done");
    root.querySelector(".bt-count").textContent = "Done";
    root.querySelector(".bt-title").textContent = "That's the course page";
    root.querySelector(".bt-body").textContent = "Replay it anytime from Guide, next to the course title.";
    const tip = root.querySelector(".bt-tip");
    const th = tip.offsetHeight || 160;
    tip.style.transform = `translate(${Math.round(Math.min(innerWidth, document.body.getBoundingClientRect().right || innerWidth) / 2 - 170)}px, ${Math.round(innerHeight / 2 - th / 2)}px)`;
    root.querySelector(".bt-start").focus({ preventScroll: true });
  }

  function onKey(event) {
    if (!tour) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    else if (event.key === "ArrowRight") { event.preventDefault(); event.stopImmediatePropagation(); tour.done ? null : show(tour.index + 1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); event.stopImmediatePropagation(); show(tour.done ? tour.steps.length - 1 : tour.index - 1); }
  }

  function open() {
    const m = body();
    if (tour || !m || document.getElementById("modal")?.hidden || m.querySelector(".course-detail-locked")) return;
    if (document.querySelector(".browse-tour")) return;
    const steps = usable(m);
    if (!steps.length) return;
    const root = build();
    tour = { root, m, steps, index: 0, timer: 0, frame: 0, done: false, hand: null, seq: 0 };
    root.addEventListener("click", (event) => {
      if (!tour) return;
      if (event.target.closest("[data-bt-close]")) close();
      else if (event.target.closest("[data-bt-replay]")) show(0);
      else if (event.target.closest("[data-bt-next]")) (tour.index + 1 < tour.steps.length ? show(tour.index + 1) : finish());
      else if (event.target.closest("[data-bt-prev]")) show(tour.index - 1);
    });
    root.addEventListener("wheel", (event) => event.preventDefault(), { passive: false });
    document.body.append(root);
    document.addEventListener("keydown", onKey, true);
    place();
    show(0);
    root.querySelector(".bt-next").focus({ preventScroll: true });
  }

  function close() {
    if (!tour) return;
    const { root, m, timer, frame, hand } = tour;
    tour = null;
    hand?.remove();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    try { localStorage.setItem(SEEN_KEY, "1"); } catch {}
    document.removeEventListener("keydown", onKey, true);
    root.classList.add("is-leaving");
    setTimeout(() => root.remove(), 300);
    // Leave the popup the way it opened: Overview, scrolled to the top.
    if (m.isConnected) {
      m.querySelector('[data-mtab="overview"]:not(.active)')?.click();
      document.querySelector("#modal .modal")?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const seen = () => { try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return true; } };

  // Each render of the popup gets a Guide button in its header; the first one also plays the tour.
  function decorate() {
    const m = body();
    const head = m?.querySelector(".m-folder-head");
    if (!head || head.querySelector(".course-intro-open") || m.querySelector(".course-detail-locked")) return;
    head.insertAdjacentHTML("beforeend", '<button class="course-intro-open" type="button" title="Tour this page"><span aria-hidden="true">▶</span> Guide</button>');
    if (!seen()) setTimeout(() => { if (!seen() && head.isConnected) open(); }, 800);
  }

  document.addEventListener("click", (event) => {
    if (event.target.closest(".course-intro-open")) open();
  });
  const start = () => {
    const m = body();
    if (!m) return;
    new MutationObserver(() => { if (tour && !tour.m.isConnected) close(); decorate(); }).observe(m, { childList: true });
    decorate();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  window.AntivergilCourseIntro = { open, close };
})();
