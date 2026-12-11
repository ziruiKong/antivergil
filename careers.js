// Careers: reveal on scroll, the principles carousel, and the role filter.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // The nav logo: the same wordmark-to-mark film as the About page (copied from about.js), played by scrolling.
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const seg = (x, a, d) => clamp((x - a) / d);
  const lerp = (a, b, x) => a + (b - a) * x;
  const ease = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- nav logo: the wordmark-to-icon film, played by scrolling ----------
     Leave the top: the far letters blur and leave first while the V+A stroke morphs into the mark.
     Back at the very top: the reverse. Same timings as the film (wm2dark). */
  const OTHERS = [{"d":"M533.5 480.4L533 610.5L737.8 610.5L738.1 584.5L737 583.4L575.5 583.5L573.8 582L574.5 558L723 557.9L724.4 557L724.6 551L724.6 533L723.5 531.7L574.5 531.6L574.3 507L735 506.7L735.5 480.6Z","cx":635.5},{"d":"M762.5 480.4L761.4 492.5L762 610.7L801.5 610.1L802 564L872 563.7L927 610.5L976.3 610.5L920.9 563L937.5 559.9L950 553.7L958.6 546L965.2 534.5L967.1 518.5L965.2 508.5L959.3 497.5L948.4 488L937 482.8L923.5 480.3ZM807.9 506.5L914 506.9L920 509L924.5 512.5L927 517L927.8 523L925.7 529.5L922.5 532.7L917 535.7L909 537.4L802.5 537.1L801.6 536L801.4 507.5Z","cx":868.9},{"d":"M783.5 324L775.5 324.1L774.4 325.5L775 452.2L809.5 451.5L810 360.4L941.5 452.3L980.3 452L980 324.3L943.7 325L943 415L811.5 324.4Z","cx":877.4},{"d":"M1045 480.5L1025.5 486L1008.4 498L998 511.2L990.8 529.5L988.9 549.5L992.8 570.5L1002 587.3L1015 599.5L1027 606.5L1045 611.5L1184.5 611.5L1197.5 607.5L1208.5 597.8L1213 589L1212.5 533L1103 533L1103 558.8L1175.6 559L1175.8 577.5L1171.5 581.6L1164.5 583.7L1064.5 583.7L1056 582.2L1045 576.7L1037 568.2L1032 556L1031.1 544.5L1033 532.8L1039 521.5L1047.3 514L1059 508.8L1211.5 507.6L1211.5 480.5Z","cx":1101},{"d":"M1004 324.2L1003.5 353L1004.5 354.4L1092 354.9L1093 452.5L1133.5 451.5L1134 354.5L1214.5 354.3L1216 353L1216.1 325.5L1215 324.1Z","cx":1109.8},{"d":"M1245.5 324.5L1244.9 610L1287 610.8L1288.2 609.5L1288.2 325Z","cx":1266.6},{"d":"M1322.5 480.5L1322.2 610.5L1490.6 610.5L1491 583.5L1490 580.1L1364 579.9L1363.4 481Z","cx":1406.6}];
  const VA = [[584,324.4],[659.5,324.4],[762.5,452],[714.5,452],[635.8,353],[607.5,353],[425.5,610.6],[382,610.5],[290,482],[339,482.5],[404.5,575]];
  // the mark, corner for corner with VA, centred on the wordmark as in the film (460 px icon on a 0.8-scale wordmark)
  const MS = 460 / .8 / 1030;
  const MARK = [[718,289],[934,289],[1140,597],[1023,597],[878,384],[776,384],[425,932],[326,932],[110,618],[248,618],[377,821]]
    .map(([x, y]) => [890 + (x - 625) * MS, 467.5 + (y - 610.5) * MS]);
  const INK = [236, 231, 220], GHOST = [70, 70, 72];
  const NS = 'http://www.w3.org/2000/svg', logo = $('#ab-logo');
  const defs = document.createElementNS(NS, 'defs'); logo.appendChild(defs);
  const G = OTHERS.map((o, i) => {
    const f = document.createElementNS(NS, 'filter'); f.id = 'ab-lf' + i;
    ['x', 'y'].forEach(a => f.setAttribute(a, '-30%')); ['width', 'height'].forEach(a => f.setAttribute(a, '160%'));
    const blur = document.createElementNS(NS, 'feGaussianBlur'); blur.setAttribute('stdDeviation', 0); f.appendChild(blur); defs.appendChild(f);
    const g = document.createElementNS(NS, 'g'), p = document.createElementNS(NS, 'path');
    p.setAttribute('d', o.d); p.setAttribute('fill-rule', 'evenodd'); p.setAttribute('filter', `url(#ab-lf${i})`);
    g.appendChild(p); logo.appendChild(g);
    return { g, p, blur, cx: o.cx };
  });
  const va = document.createElementNS(NS, 'path'); logo.appendChild(va);
  const io = x => x < .5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2;   // quint in-out: still, swift, still
  const mix = (A, B, x) => `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], x))).join(',')})`;
  // film time: 1.00–1.82 wordmark to icon, 2.90–3.70 icon back to wordmark
  const OUT = [1.0, 1.82], BACK = [2.9, 3.7];
  function renderLogo(t) {
    const go = t < 2.35;
    const k = go ? io(seg(t, 1.12, .7)) : 1 - io(seg(t, 2.9, .7));
    G.forEach(o => {
      const lag = (o.cx - 760) / 730 * .14;                            // the far letters leave first
      const f = go ? seg(t, 1.14 - lag, .3) : 1 - seg(t, 3.22 + lag, .32);
      const e = f * f * (3 - 2 * f);
      o.p.setAttribute('fill', mix(INK, GHOST, clamp(e * 1.8)));
      o.p.setAttribute('opacity', 1 - e);
      o.blur.setAttribute('stdDeviation', e * 14);
      o.g.setAttribute('transform', `translate(${(760 - o.cx) * .05 * e} 0)`);
    });
    va.setAttribute('d', 'M' + VA.map((p, i) => lerp(p[0], MARK[i][0], k).toFixed(1) + ' ' + lerp(p[1], MARK[i][1], k).toFixed(1)).join('L') + 'Z');
    va.setAttribute('fill', 'rgb(' + INK + ')'); // the icon stays ink (white), as in the dark film
  }
  let iconic = false, run = OUT, prog = 1, t0 = 0, raf = 0;
  const tickLogo = now => {
    const span = run[1] - run[0];
    const q = reduce ? 1 : clamp(prog + (now - t0) / 1000 / span);
    renderLogo(run[0] + q * span);
    raf = q < 1 ? requestAnimationFrame(tickLogo) : 0;
    if (!raf) prog = 1;
  };
  const setLogo = icon => {
    if (icon === iconic) return;
    // turning round mid-way starts the other half from the matching point
    let p = 1;
    if (raf) { cancelAnimationFrame(raf); const span = run[1] - run[0]; p = clamp(prog + (performance.now() - t0) / 1000 / span); }
    iconic = icon; run = icon ? OUT : BACK; prog = raf ? 1 - p : 0; t0 = performance.now();
    raf = requestAnimationFrame(tickLogo);
  };
  renderLogo(0);
  // icon as soon as the page moves; the wordmark only back at the very top
  const steerLogo = y => setLogo(y > 8);

  let logoQueued = false;
  addEventListener("scroll", () => { if (!logoQueued) { logoQueued = true; requestAnimationFrame(() => { logoQueued = false; steerLogo(scrollY); }); } }, { passive: true });
  steerLogo(scrollY);

  const rv = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("is-in"); rv.unobserve(e.target); }
  }), { rootMargin: "0px 0px -10% 0px" });
  $$(".ab-rv").forEach((el) => rv.observe(el));

  // Principles: Prev / Next scroll one card; the counter follows whichever card is in view.
  const track = $("[data-pr-track]");
  if (track) {
    const cards = $$(".cr-pr", track);
    const index = $("[data-pr-index]");
    $("[data-pr-total]").textContent = String(cards.length).padStart(2, "0");
    let current = 0;
    const show = (i) => {
      current = Math.max(0, Math.min(cards.length - 1, i));
      track.scrollTo({ left: cards[current].offsetLeft - track.offsetLeft, behavior: "smooth" });
    };
    const mark = () => {
      const left = track.scrollLeft;
      let best = 0;
      cards.forEach((c, i) => { if (Math.abs(c.offsetLeft - track.offsetLeft - left) < Math.abs(cards[best].offsetLeft - track.offsetLeft - left)) best = i; });
      current = best;
      index.textContent = String(best + 1).padStart(2, "0");
      cards.forEach((c, i) => c.classList.toggle("is-current", i === best));
    };
    track.addEventListener("scroll", () => requestAnimationFrame(mark), { passive: true });
    $("[data-pr-prev]").addEventListener("click", () => show(current - 1));
    $("[data-pr-next]").addEventListener("click", () => show(current + 1));
    mark();
  }

  // Role filter: show one team's roles; the open role list keeps its order.
  const filter = $("[data-role-filter]");
  if (filter) {
    filter.addEventListener("click", (event) => {
      const button = event.target.closest("[data-team]");
      if (!button) return;
      const team = button.dataset.team;
      $$("[data-team]", filter).forEach((b) => b.classList.toggle("is-on", b === button));
      $$("[data-role-list] .cr-role").forEach((role) => { role.hidden = team !== "all" && role.dataset.team !== team; });
    });
  }

  // A link to a role (#roles) opens the list; ?role=ai-engineer style links are not needed yet.
})();
