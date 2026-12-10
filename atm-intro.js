// Points kiosk intro: a guided walk around the ATM, acted out for real. A demo hand picks up the
// member card and drags it into the reader, the screen opens, the hand presses Eject, then drags
// the card onto the contactless reader. Shares the look of the Browse intro (browse-intro.css).
(function () {
  const SEEN_KEY = "antivergil-atm-intro-v1";
  const STEP_MS = 4600;
  const host = () => document.getElementById("recharge-page");
  const atm = () => document.querySelector("#recharge-page .av-atm");
  const q = (sel) => () => document.querySelector(`#recharge-page ${sel}`);
  const has = (name) => Boolean(atm()?.classList.contains(name));
  const inserted = () => has("is-inserted");
  const visible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  };
  const centre = (el) => {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };
  const menuShown = () => inserted() && visible(q(".atm-os-step.is-services .atm-menu")());
  const idleShown = () => !inserted() && has("card-out") && visible(q(".atm-held-card")());

  // `needs`: the state the kiosk must be in before the step ("idle": card out on the welcome
  // screen; "in": card read, services menu on screen). `act`: what the demo hand does, for real.
  const MENU = ".atm-os-step.is-services .atm-menu";
  const STEPS = [
    { needs: "idle", target: () => atm(), title: "The points kiosk", body: () =>
      "Your points, member cards and membership all live on this machine. Here is everything it does." },
    { needs: "idle", target: q(".atm-held-card"), title: "Your member card", body: () =>
      "This card is yours. Pick it up and drag it anywhere." },
    { needs: "idle", act: "insert", target: q(".atm-port.is-card"), title: "Sign in with the card", body: () =>
      "Drag the card into the slot. It slides in and the screen wakes up." },
    { needs: "in", target: q(MENU), title: "The menu", body: () =>
      "Four services: member cards, adding points, your history and membership. Let's open each one." },
    { needs: "in", act: "cards", target: q(".atm-card-wheel"), title: "Member cards", body: () =>
      "Every card you can own. The one in use is marked; tap Use on another to switch." },
    { needs: "in", keep: () => inserted() && has("is-cards-view"), act: "browse", target: q(".atm-card-wheel"), title: "Unlock and buy", body: () =>
      "Swipe or use the arrows. Locked cards show your progress; claim one once you reach it, or buy it with points." },
    { needs: "in", act: "add", target: q(".atm-os-step.is-select"), title: "Add points", body: () =>
      "Pick a package: a one-time top-up, or the monthly Supporter plan for the most points." },
    { needs: "in", keep: () => inserted() && !has("is-services"), act: "confirm", target: q(".atm-os-step.is-confirm"), title: "Check and pay", body: () =>
      "Points and price are shown before you pay. Pay opens a secure Stripe checkout; nothing is charged in this tour." },
    { needs: "in", act: "history", target: q(".atm-os-step.is-history"), title: "Points history", body: () =>
      "Your balance over time and every point earned or spent: uploads, top-ups and card purchases." },
    { needs: "in", target: q('.atm-option[data-service="membership"]'), title: "Membership", body: () =>
      "Supporter plan and its benefits. Opens the membership page, where you can join or manage it." },
    { needs: "in", target: q(".atm-os-account"), title: "Your balance", body: () => {
      const pts = (q(".atm-os-account b")()?.textContent || "").trim();
      return pts ? `You have ${pts} right now. It stays in this corner on every screen.` : "Your balance stays in this corner on every screen.";
    } },
    { needs: "in", act: "eject", target: () => (inserted() ? q(".atm-os-key.is-cancel")() : q(".atm-held-card")()), title: "Eject card", body: () =>
      "Done? Press Eject and the card comes back out." },
    { needs: "idle", act: "tap", target: () => (menuShown() ? q(MENU)() : q(".atm-tap")()), title: "Or just tap", body: () =>
      "No need to insert: drag the card onto the reader on the screen. It beeps and you're in." },
    { target: q(".atm-port.is-receipt"), title: "Receipts", body: () =>
      "After a top-up, a receipt prints here. Tap it to read; saved ones go into your receipt folder." },
  ];

  let tour = null;

  function build() {
    const root = document.createElement("div");
    root.className = "browse-tour course-tour atm-tour";
    root.innerHTML = `
      <div class="bt-shield"></div>
      <div class="bt-spot" aria-hidden="true"></div>
      <div class="bt-tip" role="dialog" aria-modal="true" aria-label="How the points kiosk works">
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

  // Spotlight follows the target every frame (the card moves); the caption sits beside it when
  // there is room, otherwise below or above, never on top of it.
  function place() {
    if (!tour) return;
    const { root } = tour;
    const step = tour.steps[tour.index];
    const target = tour.done ? null : (tour.focus || step?.target());
    const spot = root.querySelector(".bt-spot");
    const tip = root.querySelector(".bt-tip");
    const vw = Math.min(innerWidth, Math.round(document.body.getBoundingClientRect().right) || innerWidth); // the AI side panel narrows the page
    const vh = innerHeight;
    const tw = Math.min(340, vw - 32);
    const th = tip.offsetHeight || 180;
    if (visible(target)) {
      const raw = target.getBoundingClientRect();
      const top = Math.max(raw.top, 0);
      const bottom = Math.min(raw.bottom, vh);
      const r = { left: raw.left, right: raw.right, top, bottom, width: raw.width, height: Math.max(0, bottom - top) };
      const pad = 6;
      spot.style.opacity = "";
      spot.style.transform = `translate(${r.left - pad}px, ${r.top - pad}px)`;
      spot.style.width = `${r.width + pad * 2}px`;
      spot.style.height = `${r.height + pad * 2}px`;
      // While the hand is acting, the caption stays put so it never jumps around the card.
      if (!tour.acting) {
        const midY = Math.min(Math.max(16, r.top + r.height / 2 - th / 2), vh - th - 16);
        let x;
        let y;
        if (r.right + 24 + tw <= vw - 16) { x = r.right + 24; y = midY; }
        else if (r.left - 24 - tw >= 16) { x = r.left - 24 - tw; y = midY; }
        else if (r.bottom + 18 + th <= vh - 16) { x = Math.min(Math.max(16, r.left), vw - tw - 16); y = r.bottom + 18; }
        else if (r.top - 18 - th >= 16) { x = Math.min(Math.max(16, r.left), vw - tw - 16); y = r.top - 18 - th; }
        else { x = (vw - tw) / 2; y = vh - th - 16; }
        tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
    } else if (!tour.done) {
      spot.style.opacity = "0";
    }
    tour.frame = requestAnimationFrame(place);
  }

  const sleep = (run, ms) => new Promise((resolve) => { run.timer = setTimeout(resolve, ms); });
  const alive = (run, seq) => tour === run && run.seq === seq;
  async function waitFor(run, seq, test, ms) {
    const end = Date.now() + ms;
    while (alive(run, seq) && !test() && Date.now() < end) await sleep(run, 120);
  }

  // ---- the demo hand ----
  const helpers = () => window.AntivergilBrowseIntro;
  function hand(run) {
    if (!helpers()?.makeHand) return null;
    return run.hand || (run.hand = helpers().makeHand());
  }
  async function handTo(run, seq, x, y, glide = true) {
    const h = hand(run);
    if (!h) return;
    if (!h.classList.contains("is-in")) {
      h.classList.remove("is-gliding");
      helpers().moveHand(h, x + 90, y + 80);
      await new Promise((resolve) => requestAnimationFrame(resolve));
      h.classList.add("is-in");
    }
    h.classList.toggle("is-gliding", glide);
    helpers().moveHand(h, x, y);
    if (glide) await sleep(run, 650);
  }
  function handOut(run) {
    run.hand?.classList.remove("is-in", "is-grabbing");
  }

  // Pointer events go through the kiosk's own drag handling, so the card really is picked up,
  // carried, lights the drop target and is read when let go.
  const POINTER = 7341;
  const fire = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, composed: true, pointerId: POINTER, pointerType: "mouse",
    isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y,
  }));
  async function dragCard(run, seq, dropOn) {
    const card = q(".atm-held-card")();
    const page = host();
    const goal = dropOn();
    if (!card || !page || !goal) return false;
    const [sx, sy] = centre(card);
    await handTo(run, seq, sx, sy);
    if (!alive(run, seq)) return false;
    hand(run)?.classList.add("is-grabbing");
    // The synthetic pointer has no capture to take; skip it for this drag only.
    page.setPointerCapture = () => {};
    let released = false;
    try {
      fire(card, "pointerdown", sx, sy);
      await sleep(run, 220);
      if (!alive(run, seq)) return false;
      run.focus = card;
      const [ex, ey] = centre(goal);
      const start = performance.now();
      const ms = 1100;
      await new Promise((resolve) => {
        const frame = (now) => {
          if (!alive(run, seq)) { resolve(); return; }
          const t = Math.min(1, (now - start) / ms);
          const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          // A slight arc, the way a hand carries something.
          const lift = Math.sin(Math.PI * t) * Math.min(60, Math.abs(ex - sx) * .15);
          const x = sx + (ex - sx) * e;
          const y = sy + (ey - sy) * e - lift;
          fire(page, "pointermove", x, y);
          helpers()?.moveHand(run.hand, x, y);
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        hand(run)?.classList.remove("is-gliding");
        requestAnimationFrame(frame);
      });
      if (!alive(run, seq)) return false;
      await sleep(run, 260);
      if (!alive(run, seq)) return false;
      fire(page, "pointerup", ex, ey);
      released = true;
    } finally {
      if (!released) {
        const [x, y] = card.isConnected ? centre(card) : [sx, sy];
        fire(page, "pointercancel", x, y);
      }
      delete page.setPointerCapture;
      run.focus = null;
      hand(run)?.classList.remove("is-grabbing");
    }
    await sleep(run, 300);
    if (alive(run, seq)) handOut(run);
    return true;
  }
  async function press(run, seq, el) {
    if (!el) return;
    const [x, y] = centre(el);
    run.focus = el;
    await handTo(run, seq, x, y);
    if (!alive(run, seq)) return;
    hand(run)?.classList.add("is-grabbing");
    await sleep(run, 180);
    if (!alive(run, seq)) return;
    el.click();
    run.focus = null;
    hand(run)?.classList.remove("is-grabbing");
    await sleep(run, 300);
    if (alive(run, seq)) handOut(run);
  }

  const key = (sel) => q(`.atm-os-key${sel}`)();
  const ACTS = {
    async insert(run, seq) {
      await dragCard(run, seq, q(".atm-port.is-card"));
      run.signedIn = true;
      await waitFor(run, seq, menuShown, 6000);
    },
    async cards(run, seq) {
      await press(run, seq, q('.atm-option[data-service="cards"]')());
      await waitFor(run, seq, () => has("is-cards-view"), 2000);
      await sleep(run, 400);
    },
    async browse(run, seq) {
      if (!has("is-cards-view")) { q('.atm-option[data-service="cards"]')()?.click(); await sleep(run, 500); }
      for (let i = 0; i < 2 && alive(run, seq); i += 1) {
        const next = q(".atm-wheel-step.is-next")();
        if (!next || next.disabled) break;
        await press(run, seq, next);
        await sleep(run, 500);
      }
    },
    async add(run, seq) {
      await press(run, seq, q('.atm-option[data-service="add"]')());
      await waitFor(run, seq, () => visible(q(".atm-os-step.is-select")()), 2000);
      await sleep(run, 300);
    },
    async confirm(run, seq) {
      if (!visible(q(".atm-os-step.is-select")())) { q('.atm-option[data-service="add"]')()?.click(); await sleep(run, 500); }
      const pack = q('[data-select-pack="starter"]')() || q("[data-select-pack]")();
      await press(run, seq, pack);
      await waitFor(run, seq, () => has("is-confirming"), 2000);
      await sleep(run, 300);
    },
    async history(run, seq) {
      await press(run, seq, q('.atm-option[data-service="history"]')());
      await waitFor(run, seq, () => has("is-history-view"), 2000);
      await sleep(run, 300);
    },
    async eject(run, seq) {
      await press(run, seq, key(".is-cancel"));
      await waitFor(run, seq, idleShown, 6000);
    },
    async tap(run, seq) {
      await dragCard(run, seq, q(".atm-tap"));
      run.signedIn = true;
      await waitFor(run, seq, menuShown, 6000);
    },
  };

  // Quietly bring the kiosk to the state a step needs (used between screens and when jumping).
  async function settle(run, seq, step) {
    const kiosk = atm();
    if (!kiosk || !step.needs || step.keep?.()) return;
    if (step.needs === "in" && !menuShown()) {
      if (inserted()) {
        // Back out of whatever screen is open, one level at a time, to the menu.
        for (let i = 0; i < 4 && alive(run, seq) && !menuShown(); i += 1) {
          if (has("is-confirming") || has("is-cards-view") || has("is-history-view") || !has("is-services")) key(".is-back")?.click();
          await sleep(run, 380);
        }
      } else {
        if (has("is-services")) kiosk.querySelector(".atm-os-key.is-cancel, .atm-os-key.is-back")?.click();
        await ACTS.insert(run, seq);
      }
    } else if (step.needs === "idle" && !idleShown()) {
      if (inserted()) key(".is-cancel")?.click();
      else if (has("is-services")) kiosk.querySelector(".atm-os-key.is-cancel, .atm-os-key.is-back")?.click();
      await waitFor(run, seq, idleShown, 6000);
      await sleep(run, 300);
    }
  }

  async function show(index) {
    if (!tour) return;
    const run = tour;
    const seq = ++run.seq;
    clearTimeout(run.timer);
    handOut(run);
    run.done = false;
    run.focus = null;
    run.index = Math.max(0, Math.min(run.steps.length - 1, index));
    const step = run.steps[run.index];
    const { root } = run;
    root.classList.remove("is-done");
    root.querySelector(".bt-count").textContent = `${String(run.index + 1).padStart(2, "0")} / ${run.steps.length}`;
    root.querySelector(".bt-title").textContent = step.title;
    root.querySelector(".bt-body").textContent = step.body();
    root.querySelector(".bt-prev").disabled = run.index === 0;
    const tip = root.querySelector(".bt-tip");
    tip.classList.remove("is-swap");
    void tip.offsetWidth;
    tip.classList.add("is-swap");
    const bar = root.querySelector(".bt-bar i");
    bar.style.animation = "none";
    void bar.offsetWidth;
    await settle(run, seq, step);
    if (!alive(run, seq)) return;
    if (step.act) {
      await sleep(run, 700);
      if (!alive(run, seq)) return;
      run.acting = true;
      await ACTS[step.act](run, seq);
      if (!alive(run, seq)) return;
      run.acting = false;
    }
    bar.style.animation = "";
    bar.style.animationDuration = `${STEP_MS}ms`;
    run.timer = setTimeout(() => (run.index + 1 < run.steps.length ? show(run.index + 1) : finish()), step.act ? STEP_MS * .6 : STEP_MS);
  }

  function finish() {
    if (!tour) return;
    const { root } = tour;
    tour.done = true;
    tour.seq += 1;
    tour.acting = false;
    handOut(tour);
    clearTimeout(tour.timer);
    root.classList.add("is-done");
    root.querySelector(".bt-spot").style.opacity = "0";
    root.querySelector(".bt-count").textContent = "Done";
    root.querySelector(".bt-title").textContent = "That's the kiosk";
    root.querySelector(".bt-body").textContent = "Replay it anytime from Guide, at the top of the machine.";
    const tip = root.querySelector(".bt-tip");
    const pageW = Math.min(innerWidth, Math.round(document.body.getBoundingClientRect().right) || innerWidth);
    const tw = Math.min(340, pageW - 32);
    const th = tip.offsetHeight || 160;
    tip.style.transform = `translate(${Math.round(pageW / 2 - tw / 2)}px, ${Math.round(innerHeight / 2 - th / 2)}px)`;
    root.querySelector(".bt-start").focus({ preventScroll: true });
  }

  function onKey(event) {
    if (!tour) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); close(); }
    else if (event.key === "ArrowRight") { event.preventDefault(); event.stopImmediatePropagation(); if (!tour.done) show(tour.index + 1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); event.stopImmediatePropagation(); show(tour.done ? tour.steps.length - 1 : tour.index - 1); }
  }

  function open() {
    if (tour || !atm() || document.querySelector(".browse-tour")) return;
    const root = build();
    tour = { root, steps: STEPS, index: 0, timer: 0, frame: 0, done: false, acting: false, focus: null, hand: null, seq: 0, signedIn: false };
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
    const { root, timer, frame, hand: h, signedIn } = tour;
    tour.seq += 1;
    tour = null;
    h?.remove();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    try { localStorage.setItem(SEEN_KEY, "1"); } catch {}
    document.removeEventListener("keydown", onKey, true);
    root.classList.add("is-leaving");
    setTimeout(() => root.remove(), 300);
    // A card the tour signed in goes back out, so the kiosk is left the way it was found.
    if (signedIn && inserted()) q(".atm-os-key.is-cancel")()?.click();
  }

  const seen = () => { try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return true; } };

  // Each render of the kiosk gets a Guide button on its top bezel; the first visit plays the tour.
  function decorate() {
    const kiosk = atm();
    if (!kiosk || kiosk.querySelector(".atm-intro-open")) return;
    kiosk.insertAdjacentHTML("beforeend", '<button class="atm-intro-open" type="button" title="Tour the kiosk"><span aria-hidden="true">▶</span> Guide</button>');
  }
  let pending = 0;
  function autoplay() {
    if (pending || tour || seen() || !visible(atm()) || !idleShown()) return;
    pending = setTimeout(() => { pending = 0; if (!tour && !seen() && visible(atm()) && idleShown()) open(); }, 1200);
  }

  document.addEventListener("click", (event) => {
    if (event.target.closest(".atm-intro-open")) open();
  });
  const start = () => {
    const page = host();
    if (!page) return;
    new MutationObserver(() => { if (tour && !atm()) close(); decorate(); autoplay(); }).observe(page, { childList: true, subtree: true });
    decorate();
    autoplay();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  window.AntivergilAtmIntro = { open, close };
})();
