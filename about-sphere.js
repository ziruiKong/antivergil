// About page: upright photographs on three rings around the viewer (near, middle, far), so they
// overlap with depth as the view turns. Drag (or use the arrow keys) to look around; Home resets.
// The four feature cards link into the planner through sign-in.

/* Privacy settings (same behaviour as before) */
const dialog = document.querySelector('#consent');
const categories = ['preferences', 'statistics', 'marketing'];
const defaults = { preferences: true, statistics: true, marketing: true };
const consentKey = 'antivergil-consent-v1';
let choices;
try { choices = JSON.parse(localStorage.getItem(consentKey)); } catch {}

function applyChoices(value = defaults) {
  for (const name of categories) dialog.querySelector('[name="' + name + '"]').checked = Boolean(value?.[name] ?? defaults[name]);
}
function currentSelection() {
  return Object.fromEntries(categories.map(name => [name, dialog.querySelector('[name="' + name + '"]').checked]));
}
function persist(value) {
  choices = { necessary: true, ...value };
  if (window.AntivergilPrivacy?.save) window.AntivergilPrivacy.save(value);
  else try { localStorage.setItem(consentKey, JSON.stringify(choices)); } catch {}
  document.querySelector('#cookies').setAttribute('aria-label', 'Cookie settings saved');
}
function showConsent() {
  applyChoices(choices);
  if (!dialog.open) dialog.showModal();
}
dialog.addEventListener('click', event => {
  if (!event.target.closest('button[data-choice]')) return;
  persist(currentSelection());
  dialog.close();
});
dialog.addEventListener('cancel', event => { if (!choices) event.preventDefault(); });
// Enter saves from anywhere in the panel, as the key hint on the Save row says.
dialog.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.target.closest('a, button')) return;
  event.preventDefault();
  dialog.querySelector('button[data-choice]').click();
});
document.querySelector('#cookies').addEventListener('click', showConsent);
if (!choices) showConsent();

/* Sign-in links remember where to go next */
const rememberNext = route => { try { sessionStorage.setItem('antivergil-next', route || '/browse/'); } catch {} };
document.getElementById('enter').addEventListener('click', () => rememberNext('/browse/'));

/* Photo rings */
const viewport = document.querySelector('.av-viewport');
const scene = document.querySelector('.av-scene');
const hover = document.querySelector('.av-hover');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const FEATURES = [
  { title: 'Course catalog', route: '/browse/', photo: 'premium-low-library.webp', credit: 'Santeri' },
  { title: 'Instructor rankings', route: '/rankings/', photo: 'premium-campus.webp', credit: 'Zamir Karimov' },
  { title: 'Semester plan', route: '/planner/', photo: 'premium-butler.webp', credit: 'Chenyu Guan' },
  { title: 'Campus map', route: '/map/', photo: 'premium-night.webp', credit: 'Mikheil Kuzmidi' },
];
// [file, photographer]; sources and licences are listed in assets/intro-columbia/README.md.
const PHOTOS = [
  ["columbia-01.jpg", "Beyond My Ken"],
  ["columbia-02.jpg", "Beyond My Ken"],
  ["columbia-03.jpg", "Marco Almbauer"],
  ["columbia-04.jpg", "InSapphoWeTrust"],
  ["columbia-05.jpg", "InSapphoWeTrust"],
  ["columbia-06.jpg", "InSapphoWeTrust"],
  ["columbia-07.jpg", "InSapphoWeTrust"],
  ["columbia-08.jpg", "InSapphoWeTrust"],
  ["columbia-09.jpg", "Ajay Suresh"],
  ["columbia-10.jpg", "Gryffindor"],
  ["columbia-11.jpg", "Nandaro"],
  ["columbia-12.jpg", "Nandaro"],
  ["columbia-13.jpg", "Nandaro"],
  ["columbia-14.jpg", "NHRHS2010"],
  ["columbia-16.jpg", "Ad Meskens"],
  ["columbia-17.jpg", "jamesbmayr"],
  ["columbia-18.jpg", "Ad Meskens"],
  ["columbia-19.jpg", "Ilan Costica"],
  ["columbia-20.jpg", "King of Hearts"],
  ["columbia-21.jpg", "Paul Sableman"],
  ["columbia-22.jpg", "Daniel"],
  ["columbia-23.jpg", "Another Believer"],
  ["columbia-26.jpg", "Ctrl build"],
  ["columbia-28.jpg", "Nightscream"],
  ["columbia-29.jpg", "Beraldoleal"],
  ["columbia-31.jpg", "ptrdpictures"],
  ["columbia-32.jpg", "olekinderhook"],
  ["columbia-34.jpg", "M.M.Dwyer-Architect"],
  ["columbia-35.jpg", "M.M.Dwyer"],
  ["columbia-36.jpg", "Infratec"],
  ["columbia-37.jpg", "Bohao Zhao"],
  ["columbia-38.jpg", "NHRHS2010"],
  ["columbia-40.jpg", "InSapphoWeTrust"],
  ["columbia-41.jpg", "ajay_suresh"],
  ["columbia-42.jpg", "ajay_suresh"],
  ["columbia-43.jpg", "ajay_suresh"],
  ["columbia-44.jpg", "Bitterteayen"],
  ["columbia-45.jpg", "Beyond My Ken"],
  ["columbia-46.jpg", "Columbia Admissions"],
  ["columbia-47.jpg", "Karen Green"],
  ["columbia-48.jpg", "Sean Shapiro"],
  ["columbia-49.jpg", "Eileen Barroso"],
  ["columbia-50.jpg", "Pixabay"],
  ["columbia-51.jpg", "Pixabay"],
  ["columbia-52.jpg", "Momos"],
  ["columbia-53.jpg", "Rangilo Gujarati"],
  ["columbia-54.jpg", "Another Believer"],
  ["columbia-55.jpg", "Another Believer"],
  ["columbia-56.jpg", "King of Hearts"],
  ["columbia-57.jpg", "olekinderhook"],
  ["columbia-58.jpg", "olekinderhook"],
  ["columbia-59.jpg", "Bohao Zhao"],
  ["columbia-60.jpg", "Ashley98lee"],
  ["columbia-61.jpg", "ajay_suresh"],
  ["columbia-62.jpg", "Columbia Admissions"],
  ["columbia-63.jpg", "Z3lvs"],
  ["columbia-64.jpg", "Z3lvs"],
  ["columbia-65.jpg", "NevinThompson"],
  ["columbia-66.jpg", "NevinThompson"],
  ["columbia-67.jpg", "Panboy414"],
  ["columbia-68.jpg", "InSapphoWeTrust"],
  ["columbia-69.jpg", "Alex Proimos"],
  ["columbia-70.jpg", "Alex Proimos"],
  ["columbia-71.jpg", "Beyond My Ken"],
  ["columbia-72.jpg", "Beyond My Ken"],
  ["columbia-73.jpg", "Beyond My Ken"],
  ["columbia-74.jpg", "Beyond My Ken"],
  ["columbia-75.jpg", "Beyond My Ken"],
  ["columbia-76.jpg", "Beyond My Ken"],
  ["columbia-77.jpg", "Onefaithlove"],
  ["columbia-78.jpg", "Ajay Suresh"],
  ["columbia-79.jpg", "Ajay Suresh"],
  ["columbia-80.jpg", "Bitterteayen"],
  ["columbia-81.jpg", "PCN02WPS"],
  ["columbia-82.jpg", "Karen Green"],
  ["columbia-83.jpg", "Z3lvs"],
  ["columbia-84.jpg", "Z3lvs"],
  ["columbia-85.jpg", "Z3lvs"],
  ["columbia-86.jpg", "NevinThompson"],
  ["columbia-87.jpg", "Billy Hathorn"],
  ["columbia-88.jpg", "Vikas Bhardwaj"],
  ["columbia-89.jpg", "Bitterteayen"],
  ["columbia-90.jpg", "Alphalfalfa"],
  ["columbia-91.jpg", "Z3lvs"],
  ["columbia-92.jpg", "Z3lvs"],
  ["columbia-93.jpg", "Z3lvs"],
];


// Sizes in design pixels at a 1280-wide screen; scaled by geo.k.
// One ring of evenly spaced columns; every card is the same 3:4 portrait size, and every other
// column is shifted down half a card, so nothing overlaps.
const RADIUS = 1000;
const COLUMNS = 16;
const GAP = 72;
const CARD_WIDTH = 2 * Math.PI * RADIUS / COLUMNS - GAP;
const CARD_HEIGHT = CARD_WIDTH / .75;
const ROW_PITCH = CARD_HEIGHT + GAP;
const CAMERA = { perspective: 820, offset: 520 };
const deg = Math.PI / 180;

const wrapTo = (value, period) => ((value + period / 2) % period + period) % period - period / 2;

// Enough rows that a card wraps from bottom to top only while off screen.
function rowsFor(halfHeightDesign) {
  const visible = halfHeightDesign * (CAMERA.perspective - CAMERA.offset + RADIUS) / CAMERA.perspective;
  return Math.max(3, Math.ceil((2 * visible + CARD_HEIGHT + GAP) / ROW_PITCH));
}

let cards = [];
let rows = 0;
function build(rowCount) {
  rows = rowCount;
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const ready = new Map(cards.map(c => [c.el.querySelector('img').src, c.readyAt]));
  // The four feature cards sit on the centre row, a quarter turn apart; Course catalog faces you.
  const featureAt = new Map(FEATURES.map((feature, i) => [`${i * COLUMNS / 4}:0`, feature]));
  // A fixed shuffle, so neighbouring cards show different places rather than one building in a row.
  const order = PHOTOS.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  let photoIndex = 0;
  scene.replaceChildren();
  cards = [];
  for (let col = 0; col < COLUMNS; col++) {
    for (let row = 0; row < rows; row++) {
      const feature = featureAt.get(`${col}:${row}`);
      const el = document.createElement(feature ? 'a' : 'div');
      el.className = 'av-card' + (feature ? ' is-feature' : '');
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.draggable = false;
      // Photos run column by column, so a repeated photo is far around the ring from its twin.
      const [file, credit] = feature ? [feature.photo, feature.credit] : order[photoIndex++ % order.length];
      img.src = 'assets/intro-columbia/' + file + '?v=20261126-1';
      el.append(img);
      el.dataset.credit = credit;
      if (feature) {
        el.href = '/login/';
        el.setAttribute('aria-label', feature.title);
        el.dataset.title = feature.title;
        el.addEventListener('click', () => rememberNext(feature.route));
      } else {
        el.setAttribute('aria-hidden', 'true');
      }
      scene.append(el);
      // Row 0 is centred; rows above and below follow, wrapping within the band.
      const offsetRow = row <= rows / 2 ? row : row - rows;
      const card = {
        el, lonDeg: col * 360 / COLUMNS,
        y: offsetRow * ROW_PITCH + (col % 2 ? ROW_PITCH / 2 : 0),
        delay: random() * .55, readyAt: ready.get(img.src) || 0,
      };
      // Show a card only once its photo is decoded, so no empty frames flash in.
      if (!card.readyAt) img.decode().catch(() => {}).then(() => { if (img.naturalWidth) card.readyAt = performance.now(); });
      cards.push(card);
    }
  }
}

let geo;
function measure() {
  const w = viewport.clientWidth, h = viewport.clientHeight;
  const k = Math.min(1.25, Math.max(.62, Math.min(w, h * 1.6) / 1280));
  geo = { k, perspective: CAMERA.perspective * k, offset: CAMERA.offset * k };
  viewport.style.perspective = geo.perspective + 'px';
  // Rebuild only when the screen got taller than the rows allow (e.g. rotating a phone).
  const needed = rowsFor(h / 2 / k);
  if (needed > rows) build(needed);
  const width = CARD_WIDTH * k, height = CARD_HEIGHT * k;
  for (const card of cards) {
    Object.assign(card.el.style, { width: width + 'px', height: height + 'px', marginLeft: -width / 2 + 'px', marginTop: -height / 2 + 'px' });
  }
}
const period = () => rows * ROW_PITCH * geo.k;

const view = { yaw: 0, pan: 0, vYaw: 0, vPan: 0, target: null };
let dragging = null, suppressClick = false, last = performance.now(), introStart = last;

const ease = t => 1 - Math.pow(1 - t, 3);
function render(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  const { k, perspective, offset } = geo;

  if (view.target) {
    const delta = ((view.target.yaw - view.yaw + 540) % 360) - 180;
    view.yaw += delta * Math.min(1, dt * 6);
    view.pan += (view.target.pan - view.pan) * Math.min(1, dt * 6);
    if (Math.abs(delta) < .05 && Math.abs(view.target.pan - view.pan) < .5) view.target = null;
  } else if (!dragging) {
    view.yaw += view.vYaw * dt;
    view.pan += view.vPan * dt;
    const decay = Math.pow(.04, dt);
    view.vYaw *= decay; view.vPan *= decay;
    if (!reduced.matches && !document.hidden) view.yaw += 2.2 * dt * Math.min(1, (now - introStart) / 2400);
  }
  view.yaw = ((view.yaw % 360) + 360) % 360;

  scene.style.transform = `translateZ(${offset}px) rotateY(${view.yaw}deg)`;
  const introT = reduced.matches ? 1 : (now - introStart) / 1600;

  for (const card of cards) {
    const t = ease(Math.max(0, Math.min(1, (introT - card.delay) / (1 - card.delay * .6))));
    const r = RADIUS * k * (1 + (1 - t) * .7);
    // Fade cards that drift beside or behind the viewer.
    const z = offset - r * Math.cos((view.yaw + card.lonDeg) * deg);
    const distance = perspective - z;
    const fade = Math.max(0, Math.min(1, (distance - perspective * .5) / (perspective * .45)));
    const opacity = card.readyAt ? fade * t * Math.min(1, (now - card.readyAt) / 450) : 0;
    if (opacity <= .01) {
      if (card.el.style.visibility !== 'hidden') card.el.style.visibility = 'hidden';
      continue;
    }
    card.el.style.visibility = '';
    card.el.style.opacity = opacity.toFixed(3);
    // Scrolling up or down wraps each ring around its band, so it never runs out.
    // Scrolling up or down wraps each ring around its band, so it never runs out.
    const y = wrapTo(card.y * k + view.pan, period());
    card.el.style.transform = `rotateY(${card.lonDeg}deg) translate3d(0, ${y}px, ${-r}px)`;
  }
  requestAnimationFrame(render);
}

viewport.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, t: performance.now(), moved: false };
  view.target = null; view.vYaw = 0; view.vPan = 0;
});
window.addEventListener('pointermove', event => {
  if (!dragging || event.pointerId !== dragging.id) {
    if (event.pointerType !== 'touch') showHover(event);
    return;
  }
  const dx = event.clientX - dragging.x, dy = event.clientY - dragging.y;
  if (!dragging.moved && Math.hypot(event.clientX - dragging.startX, event.clientY - dragging.startY) > 6) {
    dragging.moved = true;
    viewport.classList.add('is-dragging');
    viewport.setPointerCapture?.(event.pointerId);
    hideHover();
  }
  if (!dragging.moved) return;
  const now = performance.now(), dt = Math.max(1, now - dragging.t) / 1000;
  const scale = .1 / geo.k;
  view.yaw -= dx * scale;
  view.pan += dy;
  view.vYaw = -dx * scale / dt * .6;
  view.vPan = dy / dt * .6;
  dragging.x = event.clientX; dragging.y = event.clientY; dragging.t = now;
});
function endDrag(event) {
  if (!dragging || event.pointerId !== dragging.id) return;
  if (dragging.moved) {
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    if (performance.now() - dragging.t > 90) { view.vYaw = 0; view.vPan = 0; }
  }
  viewport.classList.remove('is-dragging');
  dragging = null;
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);
viewport.addEventListener('click', event => {
  if (suppressClick) { event.preventDefault(); event.stopPropagation(); }
}, true);
viewport.addEventListener('wheel', event => {
  event.preventDefault();
  view.target = null;
  view.vYaw += event.deltaX * .06;
  view.vPan -= event.deltaY * 2;
}, { passive: false });

viewport.addEventListener('keydown', event => {
  const step = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, 120], ArrowDown: [0, -120] }[event.key];
  if (step) {
    event.preventDefault();
    const from = view.target || view;
    view.target = { yaw: from.yaw + step[0], pan: from.pan + step[1] * geo.k };
  } else if (event.key === 'Home') {
    event.preventDefault();
    view.target = { yaw: 0, pan: view.pan - wrapTo(view.pan, period()) };
  }
});
// Tabbing to a feature card turns it to the front.
viewport.addEventListener('focusin', event => {
  const card = cards.find(c => c.el === event.target);
  if (card) view.target = { yaw: -card.lonDeg, pan: view.pan - wrapTo(view.pan + card.y * geo.k, period()) };
});

// Every card shows who took the photo; feature cards also name the page they open.
let hoverCard = null;
function showHover(event) {
  const target = event.target.closest?.('.av-card');
  if (!target) { hideHover(); return; }
  if (target !== hoverCard) {
    hoverCard = target;
    const parts = [];
    if (target.dataset.title) {
      const title = document.createElement('span');
      title.className = 'av-hover-title';
      title.textContent = target.dataset.title + ' ↗';
      parts.push(title);
    }
    const credit = document.createElement('span');
    credit.className = 'av-hover-credit';
    credit.textContent = 'Photo · ' + target.dataset.credit;
    parts.push(credit);
    hover.replaceChildren(...parts);
  }
  hover.classList.add('is-visible');
  const box = viewport.getBoundingClientRect(), label = hover.getBoundingClientRect();
  hover.style.left = Math.max(10, Math.min(box.width - label.width - 10, event.clientX - box.left + 14)) + 'px';
  hover.style.top = Math.max(10, Math.min(box.height - label.height - 10, event.clientY - box.top + 14)) + 'px';
}
function hideHover() { hover.classList.remove('is-visible'); hoverCard = null; }
viewport.addEventListener('pointerleave', hideHover);

new ResizeObserver(measure).observe(viewport);
measure();
requestAnimationFrame(render);

// Typewriter entrance for the headline: letters appear one by one, the orange band grows behind them, a caret leads.
(() => {
  const title = document.querySelector('.av-title');
  if (!title || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  title.setAttribute('aria-label', title.textContent.replace(/\s+/g, ' ').trim());
  const lines = [...title.children];
  const chars = lines.map(line => {
    const list = [];
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const frag = document.createDocumentFragment();
      [...node.textContent].forEach(ch => {
        const s = document.createElement('span');
        s.className = 'av-ch';
        s.setAttribute('aria-hidden', 'true');
        s.textContent = ch;
        frag.appendChild(s);
        list.push(s);
      });
      node.replaceWith(frag);
    });
    return list;
  });
  const caret = document.createElement('i');
  caret.className = 'av-caret';
  caret.setAttribute('aria-hidden', 'true');
  title.classList.add('is-typing');

  const place = (line, ch) => {
    const pad = parseFloat(getComputedStyle(line).paddingRight);
    const right = ch ? ch.offsetLeft + ch.offsetWidth : parseFloat(getComputedStyle(line).paddingLeft);
    line.style.setProperty('--typed', `${right + (ch ? pad * .6 : 0)}px`);
    if (caret.parentNode !== line) line.appendChild(caret);
    caret.style.left = `${right + 1}px`;
  };

  let li = 0, ci = 0;
  const step = () => {
    const line = lines[li], list = chars[li];
    if (ci === 0) place(line, null);
    const ch = list[ci];
    ch.classList.add('is-on');
    place(line, ch);
    ci += 1;
    let delay = 38 + Math.random() * 46;
    if (ch.textContent === ' ') delay += 40;
    if (/[.]/.test(ch.textContent)) delay += 180;
    if (ci >= list.length) {
      line.style.setProperty('--typed', '100%');
      li += 1; ci = 0;
      if (li >= lines.length) {
        setTimeout(() => { title.classList.remove('is-typing'); lines.forEach(l => l.style.removeProperty('--typed')); }, 1800);
        return;
      }
      delay += 260;
    }
    setTimeout(step, delay);
  };
  setTimeout(step, 450);
})();

// Films: each corner tile plays a silent loop; clicking one grows it into a modal player with sound.
// Esc, the backdrop or the close button pause it and shrink it back into its tile.
(() => {
  const tiles = [...document.querySelectorAll('.av-film[data-film]')];
  const dlg = document.querySelector('#film');
  if (!tiles.length || !dlg) return;
  const frame = dlg.querySelector('.av-film-frame');
  const video = dlg.querySelector('video');
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = null, closing = false, fade = null;
  const from = () => {
    const a = (current.querySelector('.av-film-thumb') || current).getBoundingClientRect(), b = frame.getBoundingClientRect();
    const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
    return `translate(${dx}px,${dy}px) scale(${Math.max(.06, a.width / b.width)})`;
  };
  const loops = tiles.map(t => t.querySelector('.av-film-loop')).filter(Boolean);
  const runLoops = () => { if (still() || dlg.open || document.hidden) return; loops.forEach(l => { const q = l.play(); if (q) q.catch(() => {}); }); };
  setTimeout(runLoops, 1200);
  document.addEventListener('visibilitychange', () => (document.hidden ? loops.forEach(l => l.pause()) : runLoops()));
  // Where each film was left, so reopening one picks up from there.
  const resume = new Map();
  tiles.forEach(tile => tile.addEventListener('click', () => {
    if (dlg.open) return;
    current = tile;
    loops.forEach(l => l.pause());
    const src = tile.dataset.film;
    if (video.dataset.src !== src) {
      video.dataset.src = src;
      video.poster = tile.dataset.poster || '';
      const t = resume.get(src);
      video.src = t ? `${src}#t=${t.toFixed(2)}` : src;
    }
    dlg.setAttribute('aria-label', tile.dataset.name || 'Antivergil film');
    dlg.showModal();
    video.focus({ preventScroll: true });
    if (!still()) {
      frame.animate([{ transform: from(), opacity: 0, borderRadius: '24px' }, { transform: 'none', opacity: 1, borderRadius: '14px' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)' });
      dlg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out', pseudoElement: '::backdrop' });
    }
    const p = video.play();
    if (p) p.catch(() => {});
  }));
  const close = async () => {
    if (!dlg.open || closing) return;
    closing = true;
    video.pause();
    if (video.dataset.src) resume.set(video.dataset.src, video.ended ? 0 : video.currentTime);
    if (!still()) {
      fade = dlg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-in', pseudoElement: '::backdrop', fill: 'forwards' });
      const shrink = frame.animate([{ transform: 'none', opacity: 1 }, { transform: from(), opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
      await Promise.race([shrink.finished.catch(() => {}), new Promise(r => setTimeout(r, 420))]);
    }
    dlg.close();
    frame.getAnimations().forEach(a => a.cancel());
    if (fade) { fade.cancel(); fade = null; }
    closing = false;
    current?.focus({ preventScroll: true });
    runLoops();
  };
  dlg.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dlg.addEventListener('click', event => { if (event.target === dlg) close(); });
  dlg.querySelector('.av-film-close').addEventListener('click', close);
  video.addEventListener('ended', () => { video.currentTime = 0; });
})();
