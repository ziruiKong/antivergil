// Browse intro: a guided walk over a real course ticket. A spotlight moves across each part of
// the ticket, then the tour drags the ticket into the Course Validator with the real gesture
// (in demo mode, so nothing is added to the schedule).
(function () {
  const SEEN_KEY = "antivergil-browse-intro-v2";
  const STEP_MS = 3600;
  // A real ticket from Autumn 2026, used when the current term has no drop-rate data yet
  // (a term that has not started). It is placed at the top of the list for the tour only.
  const SAMPLE_CARD = `<div class="course-card browse-intro-sample" data-code="COMS W3261" data-section="W3261-20263-003"><span class="stamp-shape" aria-hidden="true"></span><span class="ticket-puncture" aria-hidden="true"></span><span class="course-pin" aria-hidden="true"></span><div class="cc-main"><div class="cc-title" title="COMPUTER SCIENCE THEORY" data-full-title="COMPUTER SCIENCE THEORY">COMPUTER SCIENCE THEORY</div><div class="cc-code-row"><span class="cc-code-tags"><span class="cc-code">COMS W3261</span><span class="chip section-chip">Section 003</span></span></div><div class="cc-meta"><span class="info-pill instructor-pill is-missing" title="Instructor not listed for this section"><span>Staff / TBA</span></span><span class="chip term">AU2026</span><span class="chip">Lecture</span><span class="chip credits" title="3 credits">3 cr</span></div><div class="cc-days-row"><div class="day-strip"><span class="day-box">M</span><button class="day-box active" data-day-filter="2" title="Filter by Tuesday">T</button><span class="day-box">W</span><button class="day-box active" data-day-filter="4" title="Filter by Thursday">R</button><span class="day-box">F</span><span class="day-box">S</span><span class="day-box">S</span></div><button class="time-chip" data-act="cal" title="Add this section to your schedule">11:40am–12:55pm</button></div></div><div class="cc-bottom"><div class="enroll-bar high" role="progressbar" aria-label="Seats filled" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" title="100% of seats filled · 0 open"><span style="width:100%"></span></div><span class="enroll-box enroll-combo" data-tip="72 enrolled · 70 seats total · 100% of seats filled · 0 open" title="72 enrolled · 70 seats total · 100% of seats filled · 0 open"><b>72</b><span class="enroll-capacity">/<b>70</b></span></span><span class="enroll-box drop " data-tip="Enrollment fell 4% from its opening peak to the drop deadline." title="Enrollment fell 4% from its opening peak to the drop deadline."><svg class="drop-arrow" viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v15"></path><path d="m5 13 7 7 7-7"></path></svg>4%</span><div class="card-add-wrap"><button class="card-add" type="button" aria-label="Add to…" title="Add to…"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg></button><div class="card-add-menu" hidden=""><button type="button" data-act="cal">Add to schedule</button><button type="button" data-act="plan">Add to plan</button></div></div></div></div>`;

  const text = (node) => (node?.textContent || "").replace(/\s+/g, " ").trim();
  const days = (card) => {
    const names = { M: "Monday", T: "Tuesday", W: "Wednesday", R: "Thursday", F: "Friday", S: "Weekend" };
    const on = [...card.querySelectorAll(".day-box.active")].map((node) => names[text(node)] || text(node));
    return on.length ? on.join(" & ") : "No set days";
  };
  // Each step: what to light up on the ticket, and what to say about it.
  // One step per row of the ticket. A body is either one line or a list of short points.
  const seatsLine = (c) => {
    const tip = c.querySelector(".enroll-combo")?.dataset.tip || "";
    const [enrolled, seats] = tip.split(" · ");
    const n = parseInt(enrolled, 10), cap = parseInt(seats, 10);
    if (n > cap) return `${n} / ${cap}: over capacity, expect a waitlist`;
    if (n && cap) return `${n} / ${cap}: enrolled over seats`;
    return "Enrolled over seats";
  };
  const STEPS = [
    { target: (c) => c, title: "One section, one ticket", body: () => "Everything you need to decide is on this card. We'll go row by row." },
    { target: (c) => [c.querySelector(".cc-title"), c.querySelector(".cc-code-row")], title: "Course & section", body: (c) => [
      "Title: as in the official directory",
      `${text(c.querySelector(".cc-code"))}: the course code`,
      `${text(c.querySelector(".section-chip"))}: each section is its own ticket`,
    ] },
    { target: (c) => c.querySelector(".cc-meta"), title: "Who and what", body: (c) => [
      c.querySelector(".instructor-pill.is-missing")
        ? "Staff / TBA: instructor not posted yet"
        : `${text(c.querySelector(".instructor-pill"))}: tap for ratings`,
      `${text(c.querySelector(".chip.term"))}: the term`,
      `${text(c.querySelector(".cc-meta .chip:not(.term):not(.credits):not(.warn)"))}: the format`,
      `${text(c.querySelector(".chip.credits"))}: credits toward your load`,
    ] },
    { target: (c) => c.querySelector(".cc-days-row"), title: "When it meets", body: (c) => {
      const time = text(c.querySelector(".time-chip"));
      return [
        `Filled days: ${days(c)}`,
        "Tap a day to filter the list",
        time && !/tba/i.test(time) ? `${time}: tap to add to your schedule` : "Time TBA: not scheduled yet",
      ];
    } },
    { target: (c) => c.querySelector(".cc-bottom"), title: "Seats & saving", body: (c) => {
      if (!c.querySelector(".enroll-bar")) return ["Seats show up once capacity is posted", "+ saves it to your schedule or a plan"];
      const pct = (c.querySelector(".enroll-box.drop")?.dataset.tip || "").match(/(\d+)%/)?.[1];
      return [
        "Barcode: inks in as seats fill",
        seatsLine(c),
        pct ? `↓ ${pct}%: dropped before the deadline` : "",
        "+ saves it to your schedule or a plan",
      ].filter(Boolean);
    } },
    { target: (c) => c, title: "Or feed the validator", body: () => "Drag the ticket into the slot. Watch:", drag: true },
  ];

  let tour = null;

  function pickCard() {
    const list = document.querySelector("#course-list");
    if (!list) return null;
    const live = [...list.querySelectorAll(".course-card")].find((card) =>
      card.querySelector(".enroll-box.drop:not(.up) .drop-arrow") && card.querySelector(".chip.credits") && card.querySelector(".day-box.active"));
    if (live) return { card: live, sample: false };
    list.insertAdjacentHTML("afterbegin", SAMPLE_CARD);
    return { card: list.firstElementChild, sample: true };
  }

  function build() {
    const root = document.createElement("div");
    root.className = "browse-tour";
    root.innerHTML = `
      <div class="bt-shield"></div>
      <div class="bt-spot" aria-hidden="true"></div>
      <div class="bt-tip" role="dialog" aria-modal="true" aria-label="How Browse works">
        <div class="bt-tip-head"><small class="bt-count"></small><span class="bt-bar"><i></i></span></div>
        <h2 class="bt-title"></h2>
        <div class="bt-body"></div>
        <div class="bt-controls">
          <button type="button" class="bt-skip" data-bt-close>Skip intro</button>
          <button type="button" class="bt-prev" data-bt-prev aria-label="Previous"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M13.5 8H3.5M8 3.5 3.5 8 8 12.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"/></svg></button>
          <button type="button" class="bt-next" data-bt-next>Next</button>
        </div>
        <div class="bt-end">
          <button type="button" class="bt-replay" data-bt-replay>Replay</button>
          <button type="button" class="bt-start" data-bt-close>Start browsing</button>
        </div>
      </div>`;
    return root;
  }

  function place() {
    if (!tour) return;
    const { root, card } = tour;
    const step = STEPS[tour.index];
    let target = tour.dragging ? null : (step && step.target(card)) || card;
    if (Array.isArray(target)) target = target.filter(Boolean);
    if (Array.isArray(target) && !target.length) target = card;
    const spot = root.querySelector(".bt-spot");
    const tip = root.querySelector(".bt-tip");
    const vw = Math.min(innerWidth, Math.round(document.body.getBoundingClientRect().right) || innerWidth); // the AI side panel narrows the page
    const vh = innerHeight;
    if (target) {
      const r = Array.isArray(target) ? target.map((n) => n.getBoundingClientRect()).reduce((u, b) => {
        const left = Math.min(u.left, b.left), top = Math.min(u.top, b.top);
        const right = Math.max(u.right, b.right), bottom = Math.max(u.bottom, b.bottom);
        return { left, top, right, bottom, width: right - left, height: bottom - top };
      }) : target.getBoundingClientRect();
      const pad = target === card ? 10 : 5;
      spot.style.transform = `translate(${r.left - pad}px, ${r.top - pad}px)`;
      spot.style.width = `${r.width + pad * 2}px`;
      spot.style.height = `${r.height + pad * 2}px`;
      const cr = card.getBoundingClientRect();
      const tw = Math.min(340, vw - 32);
      const th = tip.offsetHeight || 170;
      // Beside the ticket when there is room, otherwise below or above it.
      let x;
      let y;
      if (cr.right + 28 + tw <= vw - 16) {
        x = cr.right + 28;
        y = Math.min(Math.max(16, r.top + r.height / 2 - th / 2), vh - th - 16);
      } else if (cr.left - 28 - tw >= 16) {
        x = cr.left - 28 - tw;
        y = Math.min(Math.max(16, r.top + r.height / 2 - th / 2), vh - th - 16);
      } else {
        x = Math.min(Math.max(16, cr.left), vw - tw - 16);
        y = cr.bottom + 18 + th <= vh - 16 ? cr.bottom + 18 : Math.max(16, cr.top - 18 - th);
      }
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }
    tour.frame = requestAnimationFrame(place);
  }

  function show(index) {
    if (!tour) return;
    clearTimeout(tour.timer);
    tour.index = Math.max(0, Math.min(STEPS.length - 1, index));
    const step = STEPS[tour.index];
    const { root, card } = tour;
    root.classList.remove("is-done", "is-dragging");
    root.querySelector(".bt-count").textContent = `${String(tour.index + 1).padStart(2, "0")} / ${STEPS.length}`;
    root.querySelector(".bt-title").textContent = step.title;
    const body = step.body(card);
    const bodyEl = root.querySelector(".bt-body");
    bodyEl.replaceChildren();
    if (Array.isArray(body)) {
      const list = document.createElement("ul");
      list.className = "bt-points";
      body.forEach((line) => { const li = document.createElement("li"); li.textContent = line; list.append(li); });
      bodyEl.append(list);
    } else bodyEl.textContent = body;
    root.querySelector(".bt-prev").disabled = tour.index === 0;
    const bar = root.querySelector(".bt-bar i");
    bar.style.animation = "none";
    void bar.offsetWidth;
    bar.style.animation = "";
    const tip = root.querySelector(".bt-tip");
    tip.classList.remove("is-swap");
    void tip.offsetWidth;
    tip.classList.add("is-swap");
    if (step.drag) {
      tour.timer = setTimeout(runDrag, 1500);
      root.querySelector(".bt-bar i").style.animationDuration = "1.5s";
      return;
    }
    root.querySelector(".bt-bar i").style.animationDuration = `${STEP_MS}ms`;
    tour.timer = setTimeout(() => show(tour.index + 1), STEP_MS);
  }

  const wait = (ms) => new Promise((resolve) => { tour.timer = setTimeout(resolve, ms); });

  // A small hand that follows the demo pointer: open while it reaches, closed while it carries.
  // Each shape is drawn twice, a thick ink stroke underneath and a plain fill on top, so the
  // fingers and palm read as one outline.
  const HAND_SHAPES = {
    open: `<rect x="8.6" y="5.2" width="3.8" height="13" rx="1.9"/><rect x="12.4" y="2.6" width="3.8" height="15" rx="1.9"/><rect x="16.2" y="3.4" width="3.8" height="14.5" rx="1.9"/><rect x="20" y="6.4" width="3.6" height="12" rx="1.8"/><rect x="3.2" y="14.6" width="3.8" height="9.5" rx="1.9" transform="rotate(-38 5.1 19.3)"/><rect x="7.6" y="12.6" width="16.6" height="15.4" rx="6.2"/>`,
    closed: `<rect x="8.6" y="10.6" width="3.8" height="7" rx="1.9"/><rect x="12.4" y="9.6" width="3.8" height="7.6" rx="1.9"/><rect x="16.2" y="9.8" width="3.8" height="7.4" rx="1.9"/><rect x="20" y="11" width="3.6" height="6.6" rx="1.8"/><rect x="5" y="15.4" width="3.8" height="7" rx="1.9" transform="rotate(-50 6.9 18.9)"/><rect x="7.6" y="13.2" width="16.6" height="14.6" rx="6.2"/>`,
  };
  const handSvg = (shape) => `<svg viewBox="0 0 30 30" aria-hidden="true"><g fill="#242422" stroke="#242422" stroke-width="3.2" stroke-linejoin="round">${shape}</g><g fill="#fdfdfb">${shape}</g></svg>`;
  function makeHand() {
    const hand = document.createElement("div");
    hand.className = "bt-hand";
    hand.innerHTML = `<span class="bt-hand-open">${handSvg(HAND_SHAPES.open)}</span><span class="bt-hand-closed">${handSvg(HAND_SHAPES.closed)}</span>`;
    document.body.append(hand);
    return hand;
  }
  const moveHand = (hand, x, y) => { hand.style.transform = `translate(${Math.round(x - 16)}px, ${Math.round(y - 15)}px)`; };

  // Drive the real pick-up gesture: press, carry the ticket to the slot, let go.
  async function runDrag() {
    if (!tour) return;
    const run = tour;
    const { root, card } = run;
    const slot = document.querySelector("#validator-slot");
    if (!slot || document.querySelector("#course-validator")?.dataset.feeding) {
      finish();
      return;
    }
    root.classList.add("is-dragging");
    run.dragging = true;
    const title = card.querySelector(".cc-title");
    const start = title.getBoundingClientRect();
    const sx = start.left + start.width / 2;
    const sy = start.top + start.height / 2;
    // The hand glides in from below-right, settles on the ticket, then grabs.
    const hand = makeHand();
    run.hand = hand;
    moveHand(hand, sx + 90, sy + 80);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    hand.classList.add("is-in", "is-gliding");
    moveHand(hand, sx, sy);
    await wait(560);
    if (tour !== run) return;
    hand.classList.remove("is-gliding");
    const pointer = (type, x, y, target = window) => {
      moveHand(hand, x, y);
      hand.classList.toggle("is-grabbing", type === "pointerdown" || type === "pointermove");
      const event = new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7301, pointerType: "mouse", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y });
      event.antivergilDemo = true;
      target.dispatchEvent(event);
      // The drag layer appears on pickup with the same top z-index; keep the hand after it.
      if (hand.nextElementSibling) document.body.append(hand);
    };
    pointer("pointerdown", sx, sy, title);
    await wait(380);
    if (tour !== run) return;
    const steps = 70;
    let x = sx;
    let y = sy;
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const ease = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const end = slot.getBoundingClientRect();
      const ex = end.left + end.width / 2;
      const ey = end.top + end.height * .6;
      // A slight arc, like a hand lifting the ticket across.
      x = sx + (ex - sx) * ease;
      y = sy + (ey - sy) * ease - Math.sin(Math.PI * t) * 60;
      pointer("pointermove", x, y);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (tour !== run) {
        pointer("pointercancel", x, y);
        return;
      }
    }
    await wait(320);
    if (tour !== run) return;
    pointer("pointerup", x, y);
    // Let go, lift the hand away while the validator reads the ticket (about 3.3 seconds).
    await wait(260);
    hand.classList.add("is-gliding", "is-leaving");
    moveHand(hand, x + 70, y + 60);
    await wait(3340);
    if (tour !== run) return;
    finish();
  }

  function finish() {
    if (!tour) return;
    tour.dragging = false;
    tour.hand?.remove();
    tour.hand = null;
    const { root } = tour;
    root.classList.remove("is-dragging");
    root.classList.add("is-done");
    root.querySelector(".bt-count").textContent = "Done";
    root.querySelector(".bt-title").textContent = "You're ready to browse";
    root.querySelector(".bt-body").textContent = "Search with AI above, compare tickets, and build your semester.";
    root.querySelector(".bt-start").focus({ preventScroll: true });
  }

  function onKey(event) {
    if (!tour) return;
    if (event.key === "Escape") { event.preventDefault(); close(); }
    else if (!tour.dragging && event.key === "ArrowRight") { event.preventDefault(); show(tour.index + 1); }
    else if (!tour.dragging && event.key === "ArrowLeft") { event.preventDefault(); show(tour.index - 1); }
  }

  function open() {
    if (tour || document.body.dataset.view !== "browse") return;
    const picked = pickCard();
    if (!picked) return;
    const root = build();
    tour = { root, card: picked.card, sample: picked.sample, index: 0, timer: 0, frame: 0, dragging: false };
    picked.card.scrollIntoView({ block: "center", behavior: "instant" });
    root.addEventListener("click", (event) => {
      if (!tour) return;
      if (event.target.closest("[data-bt-close]")) close();
      else if (event.target.closest("[data-bt-replay]")) show(0);
      else if (event.target.closest("[data-bt-next]")) show(tour.index + 1);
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
    const { root, card, sample, timer, frame, dragging, hand } = tour;
    tour = null;
    hand?.remove();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    try { localStorage.setItem(SEEN_KEY, "1"); } catch {}
    document.removeEventListener("keydown", onKey, true);
    root.classList.add("is-leaving");
    setTimeout(() => root.remove(), 300);
    // Take the sample ticket back off the board once the validator has let it go.
    if (sample) {
      const remove = () => {
        if (document.querySelector("#course-validator")?.dataset.feeding) { setTimeout(remove, 400); return; }
        card.remove();
      };
      setTimeout(remove, dragging ? 400 : 0);
    }
  }

  function seen() {
    try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return true; }
  }

  function maybeAutoplay() {
    if (seen() || tour || document.body.dataset.view !== "browse") return;
    if (!document.querySelector("#course-list .course-card")) return;
    if (document.querySelector("dialog[open]")) return;
    open();
  }

  // A thin footer bar at the bottom of the main card holds the sync status and the Guide button.
  const dock = () => {
    const wrap = document.querySelector(".main-wrap");
    if (!wrap) return;
    let bar = wrap.querySelector(":scope > .main-footbar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "main-footbar";
      wrap.append(bar);
    }
    // The stylesheet reads this class, not .main-wrap:has(> .main-footbar): a :has() on the wrapper
    // of the whole app made Chrome restyle most of the page after every DOM change.
    wrap.classList.add("with-footbar");
    const status = document.getElementById("data-as-of");
    const button = document.getElementById("browse-intro-open");
    if (status && status.parentElement !== bar) bar.prepend(status);
    // No Guide button: the AI assistant opens the guide when asked.
    button?.remove();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", dock);
  else dock();

  document.addEventListener("click", (event) => {
    if (event.target.closest("#browse-intro-open")) open();
  });
  // Leaving Browse ends the tour there and then; it belongs to the course list only.
  new MutationObserver(() => {
    if (tour && document.body.dataset.view !== "browse") close();
    setTimeout(maybeAutoplay, 900);
  }).observe(document.body, { attributes: true, attributeFilter: ["data-view"] });
  const list = document.querySelector("#course-list");
  if (list) {
    const watch = new MutationObserver(() => {
      if (seen()) { watch.disconnect(); return; }
      setTimeout(maybeAutoplay, 900);
    });
    watch.observe(list, { childList: true });
  }
  window.AntivergilBrowseIntro = { open, close, makeHand, moveHand };
})();
