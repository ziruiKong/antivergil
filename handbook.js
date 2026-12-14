// Antivergil Handbook: a book that opens and turns its pages. It runs inside the app's floating
// handbook window (an iframe of /handbook.html?embed=1, opened from the book icon on the AI bar).
//
// The faces in #faces are in reading order. Each sheet of paper carries two of them: the front
// (a right-hand page) and the back (the left-hand page you see once it has turned). `opened` counts
// the sheets turned to the left: 0 is the closed front cover, sheets.length the closed back cover.
//
// Paper is soft. A turning sheet is drawn in WebGL by handbook-paper.js: a mesh bent around a cone
// whose tip sits past the corner you hold, lit, with a soft shadow on the pages below. Where WebGL
// cannot draw the pages (or before a page's picture is ready) the sheet is drawn as a row of thin
// DOM strips instead, each rotated a little further than the one nearer the spine.
// Pages turn by clicking, by dragging a page across the spine, with the arrow keys, the controls,
// the contents page and the index tabs. Hovering a page's outer edge lifts its corner.
(() => {
  const PAGE_W = 600, PAGE_H = 860, DUR = 1100, FAST = 520, STRIPS = 14, FAST_STRIPS = 7, OVERLAP = 2.5;
  const STORE = "antivergil-handbook-checks";
  const TABS = ["#cfae6e", "#9fae8e", "#c48e7c", "#94a6b2", "#aa9cae", "#c99f72", "#a9a983", "#bf9396"];
  const embed = document.documentElement.classList.contains("embed");

  const stage = document.getElementById("stage");
  const book = document.getElementById("book");
  const facesBox = document.getElementById("faces");
  const where = document.getElementById("where");
  const hint = document.getElementById("hint");
  const reader = document.getElementById("reader");
  const readerSheet = document.getElementById("reader-sheet");
  if (!stage || !book || !facesBox) return;

  // ── Checklist ticks are remembered in this browser.
  const list = facesBox.querySelector("#checklist");
  if (list) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE) || "{}") || {}; } catch { saved = {}; }
    for (const box of list.querySelectorAll("input[data-key]")) {
      box.checked = saved[box.dataset.key] === true;
      box.addEventListener("change", () => {
        saved[box.dataset.key] = box.checked;
        try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* private mode */ }
      });
    }
  }

  // ── Number the pages, then bind the faces into sheets.
  const faces = [...facesBox.children];
  let total = 0;
  for (const face of faces) {
    const folio = face.querySelector(":scope > .folio");
    if (folio) folio.textContent = String(total += 1);
  }
  const sheets = [];
  let tabCount = 0;
  // The tabs share the fore-edge between them, top to bottom.
  const tabsAll = faces.filter((face, i) => i % 2 && face.dataset.tab).length;
  const tabStep = Math.min(100, (PAGE_H - 140 - 92) / Math.max(1, tabsAll - 1));
  for (let i = 0; i < faces.length; i += 2) {
    const sheet = document.createElement("div");
    sheet.className = "sheet";
    const front = faces[i];
    const back = faces[i + 1] || Object.assign(document.createElement("section"), { className: "face endpaper" });
    sheet.append(front, back);
    const label = back.dataset.tab;
    if (label) {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "tab";
      tab.dataset.go = String(sheets.length + 1);
      tab.setAttribute("aria-label", `Go to ${label}`);
      tab.style.setProperty("--ty", `${Math.round(70 + tabCount * tabStep)}px`);
      tab.style.setProperty("--tab", TABS[tabCount % TABS.length]);
      tab.innerHTML = `<span>${label}</span><span aria-hidden="true">${label}</span>`;
      sheet.append(tab);
      tabCount += 1;
    }
    book.append(sheet);
    sheets.push(sheet);
  }
  const N = sheets.length;
  const paper = window.AntivergilPaper?.create({ book, sheets }) || null;
  const hard = (sheet) => !!sheet.querySelector(":scope > .cover-face");
  // A tick on the checklist, a card pulled from its pocket or a line of ink changes that page's picture.
  const repaint = (el) => { const sheet = el?.closest?.(".sheet"); if (sheet) paper?.invalidate(sheets.indexOf(sheet)); };
  book.addEventListener("change", (event) => repaint(event.target));
  // Chapter ids (#start, #find…) → how many sheets to turn to show them on the left.
  const chapterAt = new Map();
  sheets.forEach((sheet, i) => { const id = sheet.children[1]?.id; if (id) chapterAt.set(id, i + 1); });
  // The contents page links to chapters by id; fill in where they land.
  for (const btn of document.querySelectorAll(".toc [data-chapter]")) {
    const at = chapterAt.get(btn.dataset.chapter);
    if (!at) continue;
    btn.dataset.go = String(at);
    const no = sheets[at - 1].children[1].querySelector(":scope > .folio")?.textContent;
    const b = btn.querySelector("b");
    if (b && no) b.textContent = no;
  }

  let opened = 0;
  let focus = "L"; // narrow windows: which page of the spread is centred
  let z = 0;
  const narrow = () => window.innerWidth < (embed ? 480 : 760);

  const stackL = book.querySelector(".stack-l"), stackR = book.querySelector(".stack-r");
  function stack() {
    // A few pixels of page edge per sheet on each side, like a real book's thickness.
    // Under the paper, the leather board shows a few pixels past it all round.
    const edges = (count, dir) => {
      const out = [];
      const deep = Math.min(count, 10);
      for (let k = 1; k <= deep; k += 1) out.push(`${dir * k}px ${k}px 0 ${k % 2 ? "#e6dcc6" : "#f5eedf"}`);
      const b = deep + 1;
      out.push(`${dir * b}px ${b}px 0 6px #4c2019`, `${dir * b}px ${b}px 0 7px rgba(26, 7, 4, .72)`, `${dir * (b + 2)}px ${b + 4}px 6px 6px rgba(20, 8, 0, .35)`);
      return out.join(", ");
    };
    const left = opened > 1 ? Math.ceil((opened - 1) / 1.6) : 0; // the cover does not count as paper
    const right = opened < N - 1 ? Math.ceil((N - 1 - opened) / 1.6) : 0;
    // Set on the stacks themselves: a custom property changed on the book would be inherited by every
    // page in it, and Chrome then repaints the lot (a tenth of a second, in the middle of a turn).
    stackL?.style.setProperty("--edge-l", left ? edges(left, -1) : "0 0 0 transparent");
    stackR?.style.setProperty("--edge-r", right ? edges(right, 1) : "0 0 0 transparent");
    stackL?.style.setProperty("--shadow-l", opened > 0 ? "1" : "0");
    stackR?.style.setProperty("--shadow-r", opened < N ? "1" : "0");
  }

  function order() {
    sheets.forEach((sheet, i) => {
      sheet.style.zIndex = String(sheet.classList.contains("flipped") ? i + 1 : 2 * N - i);
    });
  }

  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const room = vh - (embed ? 78 : 150);
    let s, shift = 0;
    if (narrow()) {
      s = Math.min((vw - 16) / PAGE_W, room / PAGE_H);
      if (opened === 0) shift = -PAGE_W / 2;
      else if (opened === N) shift = PAGE_W / 2;
      else shift = focus === "L" ? PAGE_W / 2 : -PAGE_W / 2;
    } else {
      s = Math.min((vw - (embed ? 60 : 120)) / (PAGE_W * 2), room / PAGE_H, 1.1);
      if (opened === 0) shift = -PAGE_W / 2;
      else if (opened === N) shift = PAGE_W / 2;
    }
    // The transform itself, not custom properties: those would be inherited by every page (see stack).
    stage.style.transform = `scale(${s.toFixed(4)}) translateX(${shift}px)`;
    paper?.fit(s);
  }

  function label() {
    const prev = document.querySelector('[data-turn="-1"]');
    const next = document.querySelector('[data-turn="1"]');
    if (prev) prev.disabled = opened === 0;
    if (next) next.disabled = opened === N;
    if (!where) return;
    if (opened === 0) { where.textContent = "Front cover"; return; }
    if (opened === N) { where.textContent = "Back cover"; return; }
    const leftNo = sheets[opened - 1].children[1].querySelector(":scope > .folio")?.textContent;
    const rightNo = sheets[opened].children[0].querySelector(":scope > .folio")?.textContent;
    if (narrow()) {
      const no = focus === "L" ? leftNo : rightNo;
      where.textContent = no ? `Page ${no} of ${total}` : opened === 1 ? "Contents" : "Notes";
    } else if (leftNo && rightNo) where.textContent = `Pages ${leftNo}–${rightNo} of ${total}`;
    else where.textContent = leftNo ? `Page ${leftNo} · Notes` : "Contents";
  }

  function update() {
    stack(); order(); fit(); label();
    if (!paper) return;
    // Shadows fall on paper only; and the sheets around the spread are drawn ready for turning.
    paper.base(opened === 0 ? PAGE_W : 0, opened === N ? PAGE_W : 2 * PAGE_W);
    paper.prepare([opened, opened - 1, opened + 1, opened - 2, opened + 2]);
  }

  // ── Soft paper: a turning sheet drawn as strips.
  function cloneFace(face, left) {
    const copy = face.cloneNode(true);
    copy.removeAttribute("id");
    copy.setAttribute("aria-hidden", "true");
    copy.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
    copy.querySelectorAll("img").forEach((img) => { img.loading = "eager"; });
    copy.style.cssText += `;left:${left}px;top:0;right:auto;bottom:auto;width:${PAGE_W}px;height:${PAGE_H}px`;
    return copy;
  }
  function cloneTab(tab, side, left) {
    const copy = tab.cloneNode(true);
    copy.removeAttribute("data-go");
    copy.setAttribute("aria-hidden", "true");
    copy.children[1 - side].remove();
    copy.firstElementChild.style.transform = "none";
    copy.style.right = "auto";
    copy.style.left = `${left}px`;
    return copy;
  }
  // One side of the sheet (with its index tab), as a page-sized layer that can be moved and turned.
  function leaf(face, side, tab) {
    const box = document.createElement("div");
    box.className = `leaf ${side ? "gb" : "gf"}`;
    box.append(cloneFace(face, 0));
    if (tab) box.append(cloneTab(tab, side, side ? -34 : PAGE_W));
    return box;
  }
  // Where you take hold of a page decides how it folds. Grab the bottom corner and the fold runs
  // diagonally up to the top of the spine, so the bottom corner lifts first; grab the top corner and
  // it is the other way round; grab the middle of the edge and the page bends straight. As the page
  // crosses over, the fold swings back to the spine.
  const TILT = 17 * Math.PI / 180;
  const REACH = PAGE_W * Math.cos(TILT) + PAGE_H * Math.sin(TILT) + 44; // the page, measured across a tilted fold
  const TALL = PAGE_H + PAGE_W * Math.sin(TILT) + 40; // above and below the pivot
  let pull = 0.7; // where the current turn was taken hold of: -1 top corner … 1 bottom corner
  const hold = (y) => Math.max(-1, Math.min(1, (y / PAGE_H) * 2 - 1));
  let strips = 0, leafStrips = false;
  // While its bend is drawn, the sheet itself steps aside. Faded out rather than hidden: hiding a
  // page makes Chrome paint it all over again (a dropped frame as the page lifts and again as it
  // lands), while fading a page that has a layer of its own costs next to nothing.
  const conceal = (sheet) => { sheet.style.opacity = "0"; sheet.style.pointerEvents = "none"; };
  const reveal = (sheet) => { sheet.style.opacity = ""; sheet.style.pointerEvents = ""; };
  function makeBend(sheet, count, cy = pull) {
    const i = sheets.indexOf(sheet);
    let bend;
    if (paper && !strips && !leafStrips && paper.ready(i)) bend = paper.begin(i, { cy, hard: hard(sheet) });
    else { strips += 1; bend = makeStrips(sheet, count, cy); }
    conceal(sheet);
    return bend;
  }
  function render(bend, t, dir) {
    if (bend.gl) bend.set(t, dir); else renderStrips(bend, t, dir);
  }
  function dropBend(bend) {
    if (bend.gl) { bend.end(); return; }
    strips -= 1;
    bend.nodes.forEach((node) => node.remove());
  }
  function makeStrips(sheet, count, cy) {
    const el = document.createElement("div");
    el.className = "bend";
    const [front, back] = sheet.children;
    const tab = sheet.querySelector(":scope > .tab");
    const w = REACH / count;
    const parts = [];
    for (let k = 0; k < count; k += 1) {
      const f = document.createElement("div");
      const b = document.createElement("div");
      f.className = b.className = "strip";
      // Each strip reaches OVERLAP px past both of its joints, so no gap opens where two meet.
      f.style.width = b.style.width = `${w + 2 * OVERLAP}px`;
      f.style.height = b.style.height = `${2 * TALL}px`;
      const fLeaf = leaf(front, 0, tab);
      const bLeaf = leaf(back, 1, tab);
      const fl = document.createElement("b");
      const bl = document.createElement("b");
      fl.className = bl.className = "lit";
      // The shading lives on the paper itself, so it ends where the page ends.
      fLeaf.append(fl);
      bLeaf.append(bl);
      f.append(fLeaf);
      b.append(bLeaf);
      el.append(f, b);
      parts.push({ f, b, fl, bl, fLeaf, bLeaf });
    }
    // The part of the page on the spine side of a tilted fold stays flat; it is drawn on its own.
    const flatF = leaf(front, 0, null);
    const flatB = leaf(back, 1, null);
    flatF.classList.add("bend-flat");
    flatB.classList.add("bend-flat");
    flatF.style.left = `${PAGE_W}px`;
    flatB.style.left = "0px";
    const shade = document.createElement("div");
    shade.className = "bend-shade";
    const shadow = document.createElement("i");
    shadow.className = "bend-shadow";
    shadow.style.height = `${2 * TALL}px`;
    shade.append(shadow);
    const zi = 1000 + (z += 2);
    shade.style.zIndex = flatF.style.zIndex = flatB.style.zIndex = String(zi - 1);
    el.style.zIndex = String(zi);
    book.append(shade, flatF, flatB, el);
    return { el, parts, w, shadow, count, cy, nodes: [shade, flatF, flatB, el], flatF, flatB };
  }
  const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  // t: 0 = lying on the right, 1 = lying on the left. dir: which way the hand is pulling, so the
  // outer edge leads and the paper near the fold follows.
  function renderStrips(bend, t, dir) {
    const lift = Math.sin(Math.PI * t);
    const progress = dir > 0 ? t : 1 - t;
    const top = bend.cy >= 0; // hold at the bottom: the fold pivots at the top of the spine
    const yP = top ? 0 : PAGE_H;
    const beta = TILT * Math.min(1, Math.abs(bend.cy) * 1.25) * (1 - smooth(0.05, 0.7, progress));
    const phi = top ? -beta : beta; // the fold's tilt on the page
    const psi = -phi; // page → fold coordinates
    bend.el.style.transformOrigin = `0 ${yP}px`;
    // Look from level with the middle of the page, so a lifted page grows evenly at top and bottom.
    bend.el.style.perspectiveOrigin = `0 ${(yP + Math.sin(-phi) * PAGE_W / 2 + Math.cos(phi) * (PAGE_H / 2 - yP)).toFixed(1)}px`;
    bend.el.style.transform = `rotate(${phi}rad)`;

    const angles = [];
    for (let k = 0; k < bend.count; k += 1) {
      const s = (k + 0.5) / bend.count;
      angles.push(180 * Math.min(1, Math.max(0, t + dir * (0.13 + 0.07 * beta / TILT) * lift * s * s)));
    }
    const dark = (a) => (0.26 * Math.pow(Math.sin(a * Math.PI / 180), 2) + 0.03 * lift).toFixed(3);
    const cos = Math.cos(psi), sin = Math.sin(psi);
    let x = 0, zz = 0;
    for (let k = 0; k < bend.count; k += 1) {
      const a = angles[k];
      const p = bend.parts[k];
      const at = `translate3d(${x.toFixed(2)}px,${(yP - TALL).toFixed(2)}px,${zz.toFixed(2)}px) rotateY(${(-a).toFixed(3)}deg)`;
      p.f.style.transform = `${at} translateX(${-OVERLAP}px)`;
      p.b.style.transform = `${at} translateX(${bend.w + OVERLAP}px) rotateY(180deg)`;
      // Each strip shows its slice of the page, counter-turned so the print stays put on the paper.
      p.fLeaf.style.transform = `translate(${OVERLAP - k * bend.w}px,${TALL}px) rotate(${psi}rad) translate(0,${-yP}px)`;
      const c = (k + 1) * bend.w + OVERLAP;
      p.bLeaf.style.transform = `translate(${c - PAGE_W * cos}px,${PAGE_W * sin + TALL}px) rotate(${-psi}rad) translate(0,${-yP}px)`;
      const back = a > 90;
      p.f.style.visibility = back ? "hidden" : "visible";
      p.b.style.visibility = back ? "visible" : "hidden";
      const near = k ? (angles[k - 1] + a) / 2 : a;
      const far = k < bend.count - 1 ? (a + angles[k + 1]) / 2 : a;
      // Shade across the strip. The shade sits on the counter-turned paper, so its gradient is turned
      // back by psi and its stops are placed on this strip's slice (OVERLAP … w + OVERLAP across the strip).
      const span = PAGE_W * Math.abs(cos) + PAGE_H * Math.abs(sin);
      const mid = 0.5 * PAGE_W * cos;
      const xc = back
        ? c - PAGE_W * cos + mid + sin * (PAGE_H / 2 - yP)
        : OVERLAP - k * bend.w + mid - sin * (PAGE_H / 2 - yP);
      const p0 = (OVERLAP - xc + span / 2).toFixed(1);
      const p1 = (bend.w + OVERLAP - xc + span / 2).toFixed(1);
      const deg = (90 + (back ? 1 : -1) * psi * 180 / Math.PI).toFixed(2);
      const [c0, c1] = back ? [dark(far), dark(near)] : [dark(near), dark(far)];
      (back ? p.bl : p.fl).style.background =
        `linear-gradient(${deg}deg, rgba(20,12,0,${c0}) ${p0}px, rgba(20,12,0,${c1}) ${p1}px)`;
      const r = a * Math.PI / 180;
      x += bend.w * Math.cos(r);
      zz += bend.w * Math.sin(r);
    }
    // The triangle between the spine and a tilted fold lies flat: on the right while turning
    // forward, on the left (the other side of the paper) while turning back.
    const run = PAGE_H * Math.tan(beta);
    const flat = beta > 0.002 ? (dir > 0 ? bend.flatF : bend.flatB) : null;
    bend.flatF.style.display = flat === bend.flatF ? "" : "none";
    bend.flatB.style.display = flat === bend.flatB ? "" : "none";
    if (flat === bend.flatF) {
      bend.flatF.style.clipPath = top ? `polygon(0 0, ${run}px ${PAGE_H}px, 0 ${PAGE_H}px)` : `polygon(0 0, ${run}px 0, 0 ${PAGE_H}px)`;
    } else if (flat === bend.flatB) {
      bend.flatB.style.clipPath = top
        ? `polygon(${PAGE_W}px 0, ${PAGE_W}px ${PAGE_H}px, ${PAGE_W - run}px ${PAGE_H}px)`
        : `polygon(${PAGE_W}px 0, ${PAGE_W - run}px 0, ${PAGE_W}px ${PAGE_H}px)`;
    }
    // The lifted edge throws a shadow, along the fold, on whatever page lies under it.
    const strength = 0.24 * lift;
    const width = Math.max(0, Math.min(90 + 160 * lift, x >= 0 ? REACH - x : REACH + x));
    const sh = bend.shadow;
    sh.style.width = `${width}px`;
    sh.style.transform = `translate(${PAGE_W}px,${yP}px) rotate(${phi}rad) translate(${x >= 0 ? x : x - width}px,${-TALL}px)`;
    const ink = (k) => `rgba(30,18,4,${(strength * k).toFixed(3)})`;
    sh.style.background = `linear-gradient(${x >= 0 ? 90 : 270}deg, ${ink(1)}, ${ink(0.55)} 18%, ${ink(0.22)} 45%, ${ink(0.06)} 75%, ${ink(0)})`;
  }
  const busy = new Set();
  // A turn runs along a cubic Hermite curve: it leaves with the speed it was given (a flick keeps
  // going, a click sets off briskly) and lands with none, with no jolt anywhere in between.
  function run(sheet, dir, t0, t1, fast, bend, v0 = null) {
    busy.add(sheet);
    const b = bend || makeBend(sheet, fast ? FAST_STRIPS : STRIPS);
    const span = t1 - t0;
    const dur = (fast ? FAST : DUR) * (0.35 + 0.65 * Math.abs(span));
    const m0 = v0 == null ? 0.55 * span : Math.sign(span) * Math.min(3 * Math.abs(span), Math.max(0, v0 * Math.sign(span) * dur));
    const at = (x) => {
      const x2 = x * x, x3 = x2 * x;
      return t0 * (2 * x3 - 3 * x2 + 1) + m0 * (x3 - 2 * x2 + x) + t1 * (3 * x2 - 2 * x3);
    };
    render(b, t0, dir);
    const start = performance.now();
    const frame = (now) => {
      const x = Math.min(1, (now - start) / dur);
      render(b, at(x), dir);
      if (x < 1) { requestAnimationFrame(frame); return; }
      sheet.classList.toggle("flipped", t1 === 1);
      sheet.classList.toggle("show-back", t1 === 1);
      reveal(sheet);
      dropBend(b);
      busy.delete(sheet);
      order();
    };
    requestAnimationFrame(frame);
  }

  function turn(dir, fast = false, from, bend, v0) {
    if (dir > 0 && opened >= N) return false;
    if (dir < 0 && opened <= 0) return false;
    const sheet = sheets[dir > 0 ? opened : opened - 1];
    if (busy.has(sheet) && !bend) return false;
    opened += dir;
    focus = dir > 0 ? "L" : "R";
    hint?.classList.add("gone");
    run(sheet, dir, from ?? (dir > 0 ? 0 : 1), dir > 0 ? 1 : 0, fast, bend, v0);
    update();
    return true;
  }
  function next() {
    if (narrow() && opened > 0 && opened < N && focus === "L") { focus = "R"; update(); return; }
    endPeek();
    turn(1);
  }
  function prev() {
    if (narrow() && opened > 0 && opened < N && focus === "R") { focus = "L"; update(); return; }
    endPeek();
    turn(-1);
  }

  // Leafing through several sheets, one after another.
  let leafTimer = null;
  function go(target) {
    target = Math.max(0, Math.min(N, Number(target) || 0));
    clearTimeout(leafTimer);
    endPeek();
    const lo = Math.min(opened, target), hi = Math.max(opened, target);
    leafStrips = false;
    for (let i = lo; i < hi; i += 1) if (!paper?.ready(i)) leafStrips = true;
    const step = () => {
      if (opened === target) { leafStrips = false; focus = "L"; update(); return; }
      const far = Math.abs(target - opened) > 1;
      if (!turn(target > opened ? 1 : -1, far)) { leafTimer = setTimeout(step, 60); return; }
      leafTimer = setTimeout(step, far ? 120 : 0);
    };
    step();
  }

  // ── Pointer: hover the outer edge to lift a corner, click to turn, drag to pull a page over.
  function local(event) {
    const rect = book.getBoundingClientRect();
    const s = rect.width / (PAGE_W * 2);
    return { x: (event.clientX - (rect.left + rect.width / 2)) / s, y: (event.clientY - rect.top) / s };
  }
  const curve = (x) => Math.acos(Math.max(-1, Math.min(1, x / PAGE_W))) / Math.PI;

  let peek = null; // { sheet, dir, bend, t }
  function endPeek() {
    if (!peek) return;
    const p = peek;
    peek = null;
    run(p.sheet, p.dir, p.t, p.dir > 0 ? 0 : 1, false, p.bend);
  }
  function peekAt(sheet, dir, t, cy) {
    if (peek && peek.sheet !== sheet) endPeek();
    if (!peek) {
      if (busy.has(sheet)) return;
      peek = { sheet, dir, bend: makeBend(sheet, STRIPS, cy), t };
      busy.add(sheet);
    }
    peek.t = t;
    peek.bend.cy = cy;
    render(peek.bend, t, dir);
  }

  let drag = null;
  book.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    if (event.target.closest("a, input, label, textarea, select, button, [data-hold]")) return;
    const p = local(event);
    const forward = p.x >= 0;
    const sheet = sheets[forward ? opened : opened - 1];
    if (!sheet) return;
    const fromPeek = peek && peek.sheet === sheet;
    if (busy.has(sheet) && !fromPeek) return;
    pull = hold(p.y);
    drag = { sheet, forward, cy: pull, x0: event.clientX, moved: false, id: event.pointerId, grab: curve(p.x), t: forward ? 0 : 1, bend: null, vx: 0, vt: 0, lastX: event.clientX, lastT: performance.now(),
      u: Math.min(PAGE_W, Math.max(40, Math.abs(p.x))), v: Math.min(PAGE_H, Math.max(0, p.y)) };
    if (fromPeek) { drag.bend = peek.bend; drag.t = peek.t; drag.grab -= peek.t - (forward ? 0 : 1); drag.u = PAGE_W; peek = null; }
  });
  window.addEventListener("pointermove", (event) => {
    if (drag && event.pointerId === drag.id) {
      if (!drag.moved && Math.abs(event.clientX - drag.x0) < 8) return;
      if (!drag.moved) {
        drag.moved = true;
        if (!drag.bend) { drag.bend = makeBend(drag.sheet, STRIPS, drag.cy); busy.add(drag.sheet); }
        try { book.setPointerCapture(drag.id); } catch { /* fine */ }
      }
      const now = performance.now();
      const dt = Math.max(1, now - drag.lastT);
      drag.vx = (event.clientX - drag.lastX) / dt;
      drag.lastX = event.clientX;
      drag.lastT = now;
      const dir = drag.forward ? 1 : -1;
      const at = local(event);
      // The fold follows the hand: drag upward and the top corner leads.
      drag.bend.cy = hold(at.y);
      const was = drag.t;
      drag.t = drag.bend.gl
        ? drag.bend.solve(drag.u, drag.v, at.x, dir)
        : Math.max(0, Math.min(1, (drag.forward ? 0 : 1) + curve(at.x) - drag.grab));
      drag.vt = 0.6 * drag.vt + 0.4 * ((drag.t - was) / dt);
      render(drag.bend, drag.t, dir);
      return;
    }
    // Lift the corner when the mouse rests near a page's outer edge.
    if (drag || event.pointerType !== "mouse" || narrow()) return;
    // Writing on the Notes page: the pen near the edge must not lift the page.
    if (event.target.closest?.("[data-hold]")) { endPeek(); return; }
    const p = local(event);
    const inside = p.y > 0 && p.y < PAGE_H;
    if (inside && opened < N && p.x > PAGE_W - 70 && p.x < PAGE_W + 4) {
      peekAt(sheets[opened], 1, 0.012 + 0.05 * (1 - (PAGE_W - p.x) / 70), hold(p.y));
    } else if (inside && opened > 0 && p.x < -PAGE_W + 70 && p.x > -PAGE_W - 4) {
      peekAt(sheets[opened - 1], -1, 1 - (0.012 + 0.05 * (1 - (p.x + PAGE_W) / 70)), hold(p.y));
    } else endPeek();
  });
  document.addEventListener("pointerleave", () => { if (!drag) endPeek(); });
  const release = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      if (d.bend) {
        // A click on a lifted corner: let the corner go and turn the page from there.
        if (d.forward ? opened < N : opened > 0) { turn(d.forward ? 1 : -1, false, d.t, d.bend); return; }
        run(d.sheet, d.forward ? 1 : -1, d.t, d.forward ? 0 : 1, false, d.bend);
      }
      if (d.forward) next(); else prev();
      return;
    }
    // A flick counts as a turn even when the page has not gone far.
    const flick = d.forward ? d.vx < -0.5 : d.vx > 0.5;
    const commit = d.forward ? d.t > 0.3 || flick : d.t < 0.7 || flick;
    if (commit) turn(d.forward ? 1 : -1, false, d.t, d.bend, d.vt);
    else run(d.sheet, d.forward ? 1 : -1, d.t, d.forward ? 0 : 1, false, d.bend, d.vt);
  };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);

  // ── Buttons, tabs and the contents page.
  document.addEventListener("click", (event) => {
    const goBtn = event.target.closest("[data-go]");
    if (goBtn) { event.preventDefault(); go(goBtn.dataset.go); return; }
    pull = 0.7;
    const turnBtn = event.target.closest("[data-turn]");
    if (turnBtn) { if (turnBtn.dataset.turn === "1") next(); else prev(); return; }
    if (event.target.closest("[data-lens]")) { openReader(); return; }
    if (event.target.closest("[data-reader-close]") || event.target === reader) { closeReader(); return; }
    // A card slides up out of its pocket; another press tucks it back.
    const card = event.target.closest("[data-card]");
    if (card) {
      const out = !card.classList.contains("out");
      for (const c of card.parentElement.querySelectorAll("[data-card]")) c.classList.toggle("out", c === card && out);
      repaint(card);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.target.closest?.("input, textarea")) return;
    if (!reader.hidden) { if (event.key === "Escape") closeReader(); return; }
    pull = 0.7;
    if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); next(); }
    else if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); prev(); }
    else if (event.key === "Home") go(0);
    else if (event.key === "End") go(N);
    else if (event.key === "Escape" && embed && window.parent !== window) window.parent.postMessage({ type: "handbook:close" }, location.origin);
  });

  // ── Reading glass (narrow windows): the page in front, reflowed at full size.
  function currentFace() {
    if (opened === 0) return sheets[0].children[0];
    if (opened === N) return sheets[N - 1].children[1];
    return focus === "L" ? sheets[opened - 1].children[1] : sheets[opened].children[0];
  }
  function openReader() {
    const copy = currentFace().cloneNode(true);
    copy.removeAttribute("id");
    copy.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
    readerSheet.replaceChildren(copy);
    reader.hidden = false;
    reader.scrollTop = 0;
  }
  function closeReader() { reader.hidden = true; readerSheet.replaceChildren(); }

  // ── Notes: write on the last page with any of the pens. The ink stays in this browser. A copy of
  // it as a picture sits under the canvas, so the turning page (drawn from a picture) shows it too.
  const INK = "antivergil-handbook-ink";
  const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  const inkWrap = book.querySelector(".ink-wrap");
  if (inkWrap) {
    const canvas = inkWrap.querySelector("canvas"), mirror = inkWrap.querySelector("img");
    const tray = inkWrap.parentElement.querySelector(".pen-tray");
    const K = 2; // canvas pixels per page pixel
    canvas.width = inkWrap.offsetWidth * K;
    canvas.height = inkWrap.offsetHeight * K;
    const ctx = canvas.getContext("2d");
    const under = document.createElement("canvas"); // the page as it was before this stroke
    under.width = canvas.width;
    under.height = canvas.height;
    const uctx = under.getContext("2d");
    let saved = null;
    try { saved = localStorage.getItem(INK); } catch { /* private mode */ }
    mirror.src = saved || BLANK;
    if (saved) mirror.decode().then(() => { ctx.drawImage(mirror, 0, 0); repaint(inkWrap); }, () => {});
    let pen = null, pts = null, grain = null;
    // Pencil: graphite catches on the paper's tooth, so the line is made of grains.
    const grainOf = () => {
      if (grain) return grain;
      const c = document.createElement("canvas");
      c.width = c.height = 48;
      const g = c.getContext("2d"), img = g.createImageData(48, 48);
      for (let i = 0; i < img.data.length; i += 4) {
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 64;
        img.data[i + 3] = Math.random() < 0.3 ? 0 : 130 + Math.random() * 125;
      }
      g.putImageData(img, 0, 0);
      return (grain = ctx.createPattern(c, "repeat"));
    };
    const at = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * canvas.width, y: (e.clientY - r.top) / r.height * canvas.height, t: e.timeStamp };
    };
    function draw(from) {
      ctx.lineCap = ctx.lineJoin = "round";
      if (pen === "fountain" || pen === "brush") {
        // Opaque ink, laid down a segment at a time. A fountain pen's italic nib, held at 45°, is
        // broad across that angle and fine along it; a brush swells where the hand slows.
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = pen === "brush" ? "#1b1712" : "#1d3157";
        if (pts.length === 1) { pts[0].w = (pen === "brush" ? 6 : 2) * K; pts.push({ ...pts[0], x: pts[0].x + 0.2 }); }
        for (let i = Math.max(1, from); i < pts.length; i += 1) {
          const a = pts[i - 1], b = pts[i];
          const goal = pen === "fountain"
            ? (0.8 + 3.2 * Math.abs(Math.sin(Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 4))) * K
            : Math.max(1.6, Math.min(9, 9 - 4 * Math.hypot(b.x - a.x, b.y - a.y) / K / Math.max(1, b.t - a.t))) * K;
          b.w = a.w + (goal - a.w) * 0.3;
          ctx.lineWidth = b.w;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        return;
      }
      // See-through ink and the eraser: the whole stroke again over the page as it was, so the
      // highlighter does not darken where its own stroke overlaps.
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(under, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const q of pts.length > 1 ? pts.slice(1) : [{ x: pts[0].x + 0.2, y: pts[0].y }]) ctx.lineTo(q.x, q.y);
      if (pen === "hl") { ctx.lineCap = "butt"; ctx.strokeStyle = "rgba(214, 174, 82, .48)"; ctx.lineWidth = 16 * K; }
      else if (pen === "pencil") { ctx.strokeStyle = grainOf(); ctx.lineWidth = 1.8 * K; }
      else if (pen === "erase") { ctx.globalCompositeOperation = "destination-out"; ctx.strokeStyle = "#000"; ctx.lineWidth = 24 * K; }
      else { ctx.strokeStyle = "#2b3b5e"; ctx.lineWidth = 1.7 * K; }
      ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
    }
    canvas.addEventListener("pointerdown", (event) => {
      if (!pen || event.button !== 0) return;
      event.preventDefault();
      try { canvas.setPointerCapture(event.pointerId); } catch { /* fine */ }
      uctx.globalCompositeOperation = "copy";
      uctx.drawImage(canvas, 0, 0);
      pts = [at(event)];
      draw(1);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!pts) return;
      const from = pts.length;
      for (const e of event.getCoalescedEvents?.() || [event]) pts.push(at(e));
      draw(from);
    });
    function keep(url) {
      mirror.src = url;
      try { if (url === BLANK) localStorage.removeItem(INK); else localStorage.setItem(INK, url); } catch { /* full, or private mode */ }
      mirror.decode().then(() => repaint(inkWrap), () => repaint(inkWrap));
    }
    const lift = () => { if (!pts) return; pts = null; keep(canvas.toDataURL("image/png")); };
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    tray?.addEventListener("click", (event) => {
      const b = event.target.closest("[data-pen]");
      if (!b) return;
      const word = b.querySelector("span");
      if (b.dataset.pen === "clear") {
        // Two presses, so one stray click cannot wipe the page.
        if (b.dataset.armed) {
          delete b.dataset.armed;
          if (word) word.textContent = "clear";
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          keep(BLANK);
        } else {
          b.dataset.armed = "1";
          if (word) word.textContent = "sure?";
          setTimeout(() => { if (!b.dataset.armed) return; delete b.dataset.armed; if (word) word.textContent = "clear"; }, 2600);
        }
        return;
      }
      const on = b.getAttribute("aria-pressed") !== "true";
      for (const x of tray.querySelectorAll("[aria-pressed]")) x.setAttribute("aria-pressed", String(x === b && on));
      pen = on ? b.dataset.pen : null;
      inkWrap.classList.toggle("writing", !!pen);
    });
  }

  // ── Remember the page, so the floating window reopens where you left off on the next page.
  const PLACE = "antivergil-handbook-page";
  const remember = () => { try { sessionStorage.setItem(PLACE, String(opened)); } catch { /* fine */ } };
  window.addEventListener("pagehide", remember);
  document.addEventListener("visibilitychange", () => { if (document.hidden) remember(); });

  window.addEventListener("resize", update);
  sheets.forEach((sheet) => sheet.classList.remove("flipped", "show-back"));
  let startAt = chapterAt.get(location.hash.slice(1)) ?? null;
  if (startAt == null && embed) { try { startAt = Number(sessionStorage.getItem(PLACE)) || 0; } catch { startAt = 0; } }
  if (startAt) {
    opened = Math.max(0, Math.min(N, startAt));
    sheets.forEach((sheet, i) => { const f = i < opened; sheet.classList.toggle("flipped", f); sheet.classList.toggle("show-back", f); });
    hint?.classList.add("gone");
  }
  update();
  setInterval(remember, 2000);
  // The app can ask the book to open at a chapter.
  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin) return;
    const data = event.data || {};
    if (data.type === "handbook:go") go(chapterAt.get(data.chapter) ?? data.sheet ?? 1);
  });
  window.AntivergilHandbook = { go, next, prev, get opened() { return opened; }, sheets: N, pages: total, paper };
})();
