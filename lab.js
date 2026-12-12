// Lab views (split out of app.js): Campus, Bottlenecks, Trends, Instructors, Drop-off factors,
// Time slots, Heatmap and Fill speed. A classic script loaded just before app.js: it shares app.js's
// global scope, so these functions use app.js helpers when they run. Its top-level code needs
// nothing from app.js (tests/app-split.test.mjs checks that).
/* ============================================================
 * Lab · Campus: a white massing model of the campus (data/campus-lab.json, built by
 * build-campus-lab.mjs) with this term's classes standing on it: students, seats and fill per
 * building, and how many students are in class there at a chosen weekday and time.
 * ============================================================ */
let campusLab = null;
let campusLabPromise = null;
let campusStatsCache = null;
let labCampusArea = "ms";
let labCampusMetric = "peak";
let labCampusView = 0;
let labCampusSelection = "";
let labCampusTime = { day: 2, slot: 4 };
let labCampusTimer = null;
/** Map zoom: screen = base x k + (x, y), in SVG pixels. */
let labCampusZoom = { k: 1, x: 0, y: 0 };
let labCampusDrag = null;
const CAMPUS_SLOT0 = 8 * 60;
const CAMPUS_SLOT = 30;
const CAMPUS_SLOTS = 28;
const CAMPUS_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const CAMPUS_METRICS = {
  peak: { label: "Peak hour", short: "at peak hour" },
  students: { label: "Students", short: "students" },
  seats: { label: "Seats", short: "seats" },
  fill: { label: "Seats filled", short: "filled" },
  now: { label: "In class at…", short: "in class" },
};

function loadCampusLab() {
  if (campusLab) return Promise.resolve(campusLab);
  campusLabPromise ||= fetch("data/campus-lab.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data) return null;
      const areas = {};
      for (const [key, area] of Object.entries(data.areas)) {
        areas[key] = {
          key,
          label: area.label,
          box: area.box,
          buildings: area.buildings.map(([id, name, height, flat]) => {
            const ring = [];
            for (let i = 0; i < flat.length; i += 2) ring.push([flat[i], flat[i + 1]]);
            return { id, name, height, ring };
          }),
          roads: (area.roads || []).map(([name, kind, flat]) => {
            const line = [];
            for (let i = 0; i < flat.length; i += 2) line.push([flat[i], flat[i + 1]]);
            return { name, kind, line };
          }),
        };
      }
      const placeOf = new Map();
      for (const [key, place] of Object.entries(data.places)) place.ids.forEach((id) => placeOf.set(id, key));
      campusLab = { areas, places: data.places, rules: data.rules.map(([source, key]) => [new RegExp(source, "i"), key]), placeOf };
      return campusLab;
    })
    .catch(() => null);
  return campusLabPromise;
}

function campusPlaceFor(location) {
  const first = String(location || "").split(",")[0];
  if (!first.trim()) return null;
  return campusLab.rules.find(([re]) => re.test(first))?.[1] || null;
}

const campusSlotLabel = (slot) => {
  const minutes = CAMPUS_SLOT0 + slot * CAMPUS_SLOT;
  const h = Math.floor(minutes / 60);
  return `${((h + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
};

/** Per teaching building, this term and department: sections, students, seats, and students in class per weekday half hour. */
function campusStats() {
  const dept = state.dailyDept;
  if (campusStatsCache && campusStatsCache.src === state.courses && campusStatsCache.dept === dept) return campusStatsCache;
  const places = new Map();
  const total = new Float64Array(5 * CAMPUS_SLOTS);
  let unmapped = 0;
  let sections = 0;
  for (const row of state.courses || []) {
    const code = String(row.code || "").trim();
    if (!code || (dept !== "all" && code.split(/\s+/)[0].toUpperCase() !== dept)) continue;
    sections += 1;
    const key = campusPlaceFor(row.location);
    if (!key) {
      unmapped += 1;
      continue;
    }
    const meta = campusLab.places[key];
    let p = places.get(key);
    if (!p) {
      p = { key, label: meta.label, area: meta.area, sections: 0, students: 0, seats: 0, filledStudents: 0, full: 0, capped: 0, depts: new Map(), rows: [], grid: new Float64Array(5 * CAMPUS_SLOTS) };
      places.set(key, p);
    }
    const enrolled = Number(row.enrolled) || 0;
    const capacity = Number(row.capacity) || 0;
    p.sections += 1;
    p.students += enrolled;
    if (capacity > 0) {
      p.seats += capacity;
      p.filledStudents += Math.min(enrolled, capacity);
    }
    if (capacity >= 5) {
      p.capped += 1;
      if (enrolled >= capacity) p.full += 1;
    }
    const d = code.split(/\s+/)[0].toUpperCase();
    p.depts.set(d, (p.depts.get(d) || 0) + enrolled);
    p.rows.push(row);
    if (row.start != null && row.end != null && enrolled) {
      const first = Math.max(0, Math.floor((row.start - CAMPUS_SLOT0) / CAMPUS_SLOT));
      const last = Math.min(CAMPUS_SLOTS - 1, Math.ceil((row.end - CAMPUS_SLOT0) / CAMPUS_SLOT) - 1);
      for (const day of row.days || []) {
        if (day < 1 || day > 5) continue;
        for (let s = first; s <= last; s += 1) {
          p.grid[(day - 1) * CAMPUS_SLOTS + s] += enrolled;
          total[(day - 1) * CAMPUS_SLOTS + s] += enrolled;
        }
      }
    }
  }
  places.forEach((p) => {
    p.fill = p.seats ? p.filledStudents / p.seats : null;
    // Peak: the half hour of the week with the most students in class here at once.
    let at = 0;
    p.grid.forEach((v, i) => { if (v > p.grid[at]) at = i; });
    p.peak = p.grid[at];
    p.peakDay = Math.floor(at / CAMPUS_SLOTS) + 1;
    p.peakSlot = at % CAMPUS_SLOTS;
  });
  campusStatsCache = { src: state.courses, dept, places, total, unmapped, sections };
  return campusStatsCache;
}

function campusValue(p, metric = labCampusMetric) {
  if (!p) return 0;
  if (metric === "now") return p.grid[(labCampusTime.day - 1) * CAMPUS_SLOTS + labCampusTime.slot];
  if (metric === "fill") return p.fill ?? 0;
  if (metric === "peak") return p.peak || 0;
  return p[metric] || 0;
}

function campusFormat(value, metric = labCampusMetric) {
  if (metric === "fill") return `${Math.round(value * 100)}%`;
  return labNumber(Math.round(value));
}

/** White to deep indigo. */
function campusColor(t, lift = 0) {
  const k = Math.max(0, Math.min(1, t)) * (1 - lift);
  // Flat blue: pale sky, through mid blue, to a clean royal blue.
  const stops = [[239, 246, 255], [147, 197, 253], [37, 99, 235]];
  const f = k * 2;
  const [p, q] = f < 1 ? [stops[0], stops[1]] : [stops[1], stops[2]];
  const r = f < 1 ? f : f - 1;
  return `rgb(${p.map((c, i) => Math.round(c + (q[i] - c) * r)).join(", ")})`;
}

function campusScale(list, metric) {
  if (metric === "fill") return (v) => (v - 0.4) / 0.6;
  if (metric === "now" || metric === "peak") {
    const peak = Math.max(1, ...list.map((p) => Math.max(...p.grid)));
    return (v) => Math.sqrt(v / peak);
  }
  const max = Math.max(1, ...list.map((p) => campusValue(p, metric)));
  return (v) => Math.sqrt(v / max);
}

/** Styles for the flattened city image. */
const CAMPUS_IMAGE_CSS = `.cp-ground{fill:#e6e7ea}.cp-road{fill:none;stroke:#f6f6f7;stroke-linecap:round;stroke-linejoin:round}.cp-road.k1{stroke:#f1f1f3}
.cp-road-name{fill:#8a8f98;font:italic 500 9.5px Inter,"Segoe UI",system-ui,sans-serif;text-anchor:middle;letter-spacing:.02em;paint-order:stroke;stroke:#f6f6f7;stroke-width:2px}
.cp-win{fill:url(#cp-win-p);stroke:none}.cp-wall{stroke:rgba(51,65,85,.22);stroke-width:.35;stroke-linejoin:round}.cp-roof{stroke:rgba(51,65,85,.25);stroke-width:.35;stroke-linejoin:round}
.cp-shadow{fill:#1e293b;opacity:.13}`;

/** Heat ramp for the massing: white, lavender, indigo, deep indigo. shade < 1 darkens (walls). */
function campusHeat(t, shade = 1) {
  const stops = [[0, [255, 255, 255]], [0.22, [224, 236, 255]], [0.5, [147, 197, 253]], [0.78, [59, 130, 246]], [1, [29, 78, 216]]];
  const k = Math.max(0, Math.min(1, t));
  let i = 1;
  while (i < stops.length - 1 && stops[i][0] < k) i += 1;
  const [ka, ca] = stops[i - 1];
  const [kb, cb] = stops[i];
  const f = (k - ka) / (kb - ka || 1);
  return `rgb(${ca.map((c, j) => Math.round((c + (cb[j] - c) * f) * shade)).join(", ")})`;
}

function campusMapSVG(stats, w) {
  const area = campusLab.areas[labCampusArea];
  // Fit the view to the core of campus: teaching buildings between the 10th and 90th percentile
  // of position on each axis; outliers may run past the edge (the city carries on around them).
  const teaching = area.buildings.filter((b) => campusLab.placeOf.has(b.id));
  const centre = (b) => b.ring.reduce((sum, q) => [sum[0] + q[0] / b.ring.length, sum[1] + q[1] / b.ring.length], [0, 0]);
  const cu = teaching.map((b) => centre(b)[0]).sort((a, b) => a - b);
  const cv = teaching.map((b) => centre(b)[1]).sort((a, b) => a - b);
  const q = (list, f) => list[Math.max(0, Math.min(list.length - 1, Math.round(f * (list.length - 1))))];
  // With callout columns at the sides, fit every teaching building so none sits under a card.
  const core = teaching.length > 8 && w < 640 ? teaching.filter((b) => {
    const [cx, cy] = centre(b);
    return cx >= q(cu, 0.1) && cx <= q(cu, 0.9) && cy >= q(cv, 0.1) && cy <= q(cv, 0.9);
  }) : teaching;
  const shown = core.length ? core : teaching;
  const us = shown.flatMap((b) => b.ring.map((q2) => q2[0]));
  const vs = shown.flatMap((b) => b.ring.map((q2) => q2[1]));
  const TILT = 0.6;
  const ZK = 0.9;
  const metric = labCampusMetric;
  const places = [...stats.places.values()].filter((p) => p.area === labCampusArea);
  const scale = campusScale(places, metric);
  const heatOf = (p) => (p && campusValue(p) > 0 ? Math.max(0.06, Math.min(1, scale(campusValue(p)))) : 0);
  const M = 26;
  const [u0, v0, u1, v1] = [Math.min(...us) - M, Math.min(...vs) - M, Math.max(...us) + M, Math.max(...vs) + M];
  const pad = 18;
  const maxH = Math.max(400, Math.min(760, (window.innerHeight || 800) * 0.74));
  // Callout columns: cards exactly this wide, and the model kept clear of them.
  const CARD_W = 146;
  const gutter = w >= 640 ? CARD_W + 16 : 0;
  const headroom = 70;
  // Try a few viewing angles (a quarter turn apart per "Turn") and keep the one that draws the model largest.
  const fitAt = (deg) => {
    const angle = (deg * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rot = ([u, v]) => [u * cos - v * sin, u * sin + v * cos];
    const plateR = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(rot);
    const minX = Math.min(...plateR.map((p) => p[0]));
    const maxX = Math.max(...plateR.map((p) => p[0]));
    const minY = Math.min(...plateR.map((p) => p[1]));
    const maxY = Math.max(...plateR.map((p) => p[1]));
    let riseK = 0;
    for (const bl of shown) for (const q of bl.ring) riseK = Math.max(riseK, bl.height * ZK - (maxY - rot(q)[1]) * TILT);
    const sc = Math.min((w - pad * 2 - gutter * 2) / (maxX - minX), (maxH - pad * 2 - headroom) / (riseK + (maxY - minY) * TILT));
    return { rot, plateR, minX, maxX, minY, maxY, riseK, s: sc };
  };
  const fit = [-80, -66, -52, -38, -24, -10].map((deg) => fitAt(deg + labCampusView * 90)).sort((x, y) => y.s - x.s)[0];
  const { rot, plateR, minX, maxX, minY, maxY, riseK, s } = fit;
  const left = (w - (maxX - minX) * s) / 2;
  const modelH = headroom + Math.max(0, riseK * s) + (maxY - minY) * TILT * s + pad * 2;
  const h = Math.round(Math.max(modelH, gutter ? maxH : 0));
  const top = (h - modelH) / 2 + pad + headroom + Math.max(0, riseK * s);
  const Z = labCampusZoom;
  const screen = ([x, y], z = 0) => [(left + (x - minX) * s) * Z.k + Z.x, (top + (maxY - y) * TILT * s - z * ZK * s) * Z.k + Z.y];
  const sk = s * Z.k;
  const pts = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const ringArea = (ring) => ring.reduce((sum, q, j) => sum + q[0] * ring[(j + 1) % ring.length][1] - ring[(j + 1) % ring.length][0] * q[1], 0);

  // Ground: the city floor, street ribbons, and one name per street along its longest visible run.
  let ground = `<rect class="cp-ground" x="0" y="0" width="${w}" height="${h}"/>`;
  const ROAD_W = { 3: 20, 2: 12, 1: 7 };
  const roadLabels = new Map();
  for (const road of area.roads) {
    const line = road.line.map((q) => screen(rot(q)));
    ground += `<polyline class="cp-road k${road.kind}" points="${pts(line)}" style="stroke-width:${(ROAD_W[road.kind] * sk).toFixed(1)}"/>`;
    for (let i = 1; i < line.length; i += 1) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      const len = Math.hypot(bx - ax, by - ay);
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      if (mx < 40 || mx > w - 40 || my < 70 || my > h - 20) continue;
      const best = roadLabels.get(road.name);
      if (!best || len > best.len) roadLabels.set(road.name, { len, mx, my, deg: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI });
    }
  }
  let roadText = "";
  for (const [name, l] of roadLabels) {
    if (l.len < name.length * 5.5) continue;
    const deg = l.deg > 90 ? l.deg - 180 : l.deg < -90 ? l.deg + 180 : l.deg;
    roadText += `<text class="cp-road-name" transform="translate(${l.mx.toFixed(1)} ${l.my.toFixed(1)}) rotate(${deg.toFixed(1)})" dy="3">${esc(name)}</text>`;
  }
  ground += roadText;

  // Every building in the area: the teaching ones carry data, the rest are the city around them.
  const near = 75;
  const anchors = teaching.map(centre);
  const context = area.buildings.filter((bl) => campusLab.placeOf.has(bl.id) || (() => {
    const [x, y] = centre(bl);
    return anchors.some(([ax, ay]) => Math.abs(ax - x) < near && Math.abs(ay - y) < near);
  })());
  const items = context.map((b) => {
    const ring = b.ring.map(rot);
    const base = ring.map((q2) => screen(q2));
    const lift = b.height * ZK * sk;
    if (base.every(([x]) => x < -4) || base.every(([x]) => x > w + 4) || base.every(([, y]) => y - lift > h + 4) || base.every(([, y]) => y < -40)) return null;
    const c = ring.reduce((sum, p) => [sum[0] + p[0] / ring.length, sum[1] + p[1] / ring.length], [0, 0]);
    return { b, ring, c, key: campusLab.placeOf.get(b.id) || "", size: Math.abs(ringArea(ring)) };
  }).filter(Boolean);
  const mainOf = new Map();
  for (const item of items) {
    if (!item.key) continue;
    const prev = mainOf.get(item.key);
    if (!prev || item.size > prev.size) mainOf.set(item.key, item);
  }

  // Heat glow on the ground under each building.
  let halos = "";
  for (const [key, item] of mainOf) {
    const t = heatOf(stats.places.get(key));
    if (!t) continue;
    const r = (22 + 70 * t) * sk;
    const [cx, cy] = screen(item.c);
    halos += `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${r.toFixed(1)}" ry="${(r * TILT).toFixed(1)}" fill="url(#cp-halo)" opacity="${(0.25 + 0.75 * t).toFixed(2)}"/>`;
  }

  // Window grid about one storey high, never so small it turns to noise.
  const winH = Math.max(4.2, 3.6 * ZK * sk);
  const winW = winH * 0.82;

  // Soft cast shadows toward the north-east, one blurred layer.
  const SUN = rot([0.5, 0.7]);
  let shadows = "";
  for (const { b, ring } of items) {
    const off = (q) => [q[0] + SUN[0] * b.height, q[1] + SUN[1] * b.height];
    shadows += `<polygon points="${pts(ring.map(off).map((q) => screen(q)))}"/>`;
    for (let j = 0; j < ring.length; j += 1) {
      const a = ring[j];
      const c = ring[(j + 1) % ring.length];
      shadows += `<polygon points="${pts([screen(a), screen(c), screen(off(c)), screen(off(a))])}"/>`;
    }
  }

  // Buildings far to near, tinted by their value.
  items.sort((a, b) => b.c[1] - a.c[1]);
  const ranked = places.filter((p) => campusValue(p) > 0).sort((a, b) => campusValue(b) - campusValue(a));
  const labelled = new Set(ranked.slice(0, 3).map((p) => p.key));
  if (labCampusSelection) labelled.add(labCampusSelection);
  const labels = [];
  let body = "";
  let hits = "";
  for (const item of items) {
    const { b, ring, key } = item;
    const p = stats.places.get(key);
    const t = heatOf(p);
    const dir = ringArea(ring) > 0 ? 1 : -1;
    const z = b.height;
    // Context greys: a steady light grey, a few buildings darker, as in a printed city model.
    const tone = 222 - ((Math.abs(b.id) * 2654435761) % 97 < 14 ? 52 : (Math.abs(b.id) * 40503) % 22);
    const grey = (k) => { const v = Math.max(0, Math.min(250, Math.round(tone * k))); return `rgb(${v}, ${v}, ${Math.min(252, v + 3)})`; };
    let walls = "";
    const hitQuads = [];
    for (let j = 0; j < ring.length; j += 1) {
      const a = ring[j];
      const c = ring[(j + 1) % ring.length];
      const nx = (c[1] - a[1]) * dir;
      const ny = -(c[0] - a[0]) * dir;
      if (ny >= 0) continue;
      const quad = pts([screen(a), screen(c), screen(c, z), screen(a, z)]);
      if (key) hitQuads.push(quad);
      const fillWall = key ? campusHeat(Math.max(t, 0.08) * 0.92, nx < 0 ? 0.95 : 0.84) : grey(nx < 0 ? 1 : 0.86);
      walls += `<polygon class="cp-wall" points="${quad}" style="fill:${fillWall}"/><polygon class="cp-win" points="${quad}"/>`;
    }
    if (!key) {
      body += `<g class="cp-bldg">${walls}<polygon class="cp-roof" points="${pts(ring.map((q) => screen(q, z)))}" style="fill:${grey(1.05)}"/></g>`;
      continue;
    }
    const roofPts = pts(ring.map((q) => screen(q, z)));
    body += `<g>${walls}<polygon class="cp-roof" points="${roofPts}" style="fill:${campusHeat(Math.max(t, 0.08))}"/></g>`;
    hits += `<g class="cp-hit${key === labCampusSelection ? " is-selected" : ""}" data-campus="${esc(key)}">${hitQuads.map((qd) => `<polygon points="${qd}"/>`).join("")}<polygon points="${roofPts}"/></g>`;
    if (mainOf.get(key) === item && p && campusValue(p) > 0) {
      const [lx, ly] = screen(item.c, z);
      if (lx < 4 || lx > w - 4 || ly < 4 || ly > h - 4) continue;
      labels.push({ key, x: lx, y: ly, t, named: labelled.has(key), name: p.label, value: campusFormat(campusValue(p)), when: metric === "peak" ? `${CAMPUS_DAYS[p.peakDay - 1]} ${campusSlotLabel(p.peakSlot)}` : "" });
    }
  }

  // Callouts in two side columns, each card level with its building where it can be, tied to the
  // roof by an elbow leader; the model stays clear in the middle.
  const ch = 30;
  const gap = 4;
  const minTop = 60;
  const perSide = w < 640 ? 2 : Math.max(3, Math.floor((h - minTop - 8) / (ch + gap)));
  const all = labels.map((l) => ({ ...l, line2: l.when ? `${l.value} · ${l.when}` : l.value }));
  const midX = all.length ? [...all].sort((a, b) => a.x - b.x)[Math.floor(all.length / 2)].x : w / 2;
  const sides = { left: [], right: [] };
  for (const l of all) sides[l.x < midX ? "left" : "right"].push(l);
  let chips = "";
  for (const [side, list] of Object.entries(sides)) {
    const keep = [...list].sort((a, b) => (a.key === labCampusSelection ? -1 : b.key === labCampusSelection ? 1 : b.t - a.t)).slice(0, perSide).sort((a, b) => a.y - b.y);
    if (!keep.length) continue;
    const cw = gutter ? CARD_W : Math.min(176, Math.max(...keep.map((l) => Math.max(l.name.length * 5.7, l.line2.length * 6.1))) + 20);
    const maxChars = Math.floor((cw - 20) / 5.6);
    keep.forEach((l) => { l.short = l.name.length > maxChars ? `${l.name.slice(0, maxChars - 1).trimEnd()}…` : l.name; });
    // Stack downward from each card's ideal height, then pull back up if the column runs off the bottom.
    let y = minTop;
    for (const l of keep) {
      l.cy = Math.max(y, l.y - ch / 2);
      y = l.cy + ch + gap;
    }
    let limit = h - 8 - ch;
    for (let i = keep.length - 1; i >= 0; i -= 1) {
      keep[i].cy = Math.min(keep[i].cy, limit);
      limit = keep[i].cy - ch - gap;
    }
    const x0 = side === "left" ? 8 : w - cw - 8;
    const edge = side === "left" ? x0 + cw : x0;
    const leader = (l, cy) => {
      const my = cy + ch / 2;
      const elbow = side === "left" ? Math.min(l.x - 8, edge + 18) : Math.max(l.x + 8, edge - 18);
      return [[edge, my], [elbow, my], [l.x, l.y]];
    };
    // The card slots stay where they are; buildings trade slots until no two leaders cross.
    // Each swap shortens the lines in total, so this settles quickly.
    const slots = keep.map((l) => l.cy);
    for (let pass = 0; pass < 40; pass += 1) {
      let swapped = false;
      for (let i = 0; i < keep.length; i += 1) {
        for (let j = i + 1; j < keep.length; j += 1) {
          if (!campusPathsCross(leader(keep[i], slots[i]), leader(keep[j], slots[j]))) continue;
          [keep[i], keep[j]] = [keep[j], keep[i]];
          swapped = true;
        }
      }
      if (!swapped) break;
    }
    keep.forEach((l, i) => { l.cy = slots[i]; });
    for (const l of keep) {
      const my = l.cy + ch / 2;
      const elbow = leader(l, l.cy)[1][0];
      chips += `<g class="cp-chip${l.key === labCampusSelection ? " is-selected" : ""}" data-campus="${esc(l.key)}">
        <polyline points="${edge.toFixed(1)},${my.toFixed(1)} ${elbow.toFixed(1)},${my.toFixed(1)} ${l.x.toFixed(1)},${l.y.toFixed(1)}"/><circle cx="${l.x.toFixed(1)}" cy="${l.y.toFixed(1)}" r="2.2"/>
        <rect x="${x0.toFixed(1)}" y="${l.cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch}" rx="7"/>
        <rect class="bar" x="${(x0 + 6).toFixed(1)}" y="${(l.cy + 6).toFixed(1)}" width="3" height="${ch - 12}" rx="1.5" style="fill:${campusHeat(Math.max(0.35, l.t))}"/>
        <text x="${(x0 + 14).toFixed(1)}" y="${(l.cy + 12.5).toFixed(1)}"><tspan class="n">${esc(l.short)}</tspan><title>${esc(l.name)}</title><tspan class="v" x="${(x0 + 14).toFixed(1)}" dy="12">${esc(l.line2)}</tspan></text>
      </g>`;
    }
  }

  const total = metric === "peak"
    ? (() => { const g = new Float64Array(5 * CAMPUS_SLOTS); places.forEach((p) => p.grid.forEach((v, i) => { g[i] += v; })); return Math.max(0, ...g); })()
    : places.reduce((sum, p) => sum + campusValue(p), 0);
  const big = metric === "fill"
    ? campusFormat(places.reduce((a, p) => a + p.filledStudents, 0) / Math.max(1, places.reduce((a, p) => a + p.seats, 0)))
    : labNumber(Math.round(total));
  const unit = metric === "peak" ? "in class at the busiest half hour"
    : metric === "now" ? `in class · ${CAMPUS_DAYS[labCampusTime.day - 1]} ${campusSlotLabel(labCampusTime.slot)}`
    : CAMPUS_METRICS[metric].short;
  const headline = `<g class="cp-headline"><text x="${pad + 4}" y="${pad + 12}"><tspan class="k">${esc(area.label)}</tspan><tspan class="v" x="${pad + 4}" dy="24">${big}</tspan><tspan class="u" dx="8">${esc(unit)}</tspan></text></g>`;
  const defs = `<defs>
    <pattern id="cp-win-p" width="${winW.toFixed(2)}" height="${winH.toFixed(2)}" patternUnits="userSpaceOnUse"><rect x="${(winW * 0.22).toFixed(2)}" y="${(winH * 0.2).toFixed(2)}" width="${(winW * 0.5).toFixed(2)}" height="${(winH * 0.55).toFixed(2)}" fill="#1e293b" fill-opacity=".2"/></pattern>
    <radialGradient id="cp-halo"><stop offset="0" stop-color="#3b82f6" stop-opacity=".42"/><stop offset=".5" stop-color="#60a5fa" stop-opacity=".14"/><stop offset="1" stop-color="#93c5fd" stop-opacity="0"/></radialGradient>
    <linearGradient id="cp-ao" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a" stop-opacity="0"/><stop offset=".7" stop-color="#0f172a" stop-opacity=".03"/><stop offset="1" stop-color="#0f172a" stop-opacity=".13"/></linearGradient>
    <filter id="cp-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${Math.max(1.5, 2.6 * Z.k).toFixed(1)}"/></filter>
    <filter id="cp-soft" x="-10%" y="-10%" width="120%" height="140%"><feGaussianBlur stdDeviation="10"/></filter>
  </defs>`;
  const image = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><style>${CAMPUS_IMAGE_CSS}</style>${defs}${ground}${halos}<g class="cp-shadow" filter="url(#cp-blur)">${shadows}</g>${body}</svg>`;
  const overlay = `<svg class="cp-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Massing model of ${esc(area.label)}, buildings shaded by ${esc(CAMPUS_METRICS[metric].label.toLowerCase())}"><g class="cp-world">${hits}${chips}</g>${headline}</svg>`;
  return `<div class="cp-canvas"><img class="cp-img" alt="" width="${w}" height="${h}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(image)}">${overlay}</div>`;
}

/** Whether two leader polylines ([[x, y], …]) cross anywhere. */
function campusPathsCross(a, b) {
  const turn = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const cross = (p1, p2, q1, q2) => turn(p1, p2, q1) * turn(p1, p2, q2) < 0 && turn(q1, q2, p1) * turn(q1, q2, p2) < 0;
  for (let i = 0; i < a.length - 1; i += 1) {
    for (let j = 0; j < b.length - 1; j += 1) {
      if (cross(a[i], a[i + 1], b[j], b[j + 1])) return true;
    }
  }
  return false;
}

function campusWeekSVG(grid, w, clickable) {
  const left = 30;
  const topPad = 16;
  const cw = (w - left) / CAMPUS_SLOTS;
  const ch = 14;
  const max = Math.max(1, ...grid);
  let out = "";
  for (let d = 0; d < 5; d += 1) {
    out += `<text class="cp-wk-day" x="0" y="${topPad + d * (ch + 2) + 10.5}">${CAMPUS_DAYS[d]}</text>`;
    for (let s = 0; s < CAMPUS_SLOTS; s += 1) {
      const v = grid[d * CAMPUS_SLOTS + s];
      const on = labCampusMetric === "now" && labCampusTime.day === d + 1 && labCampusTime.slot === s;
      out += `<rect class="cp-wk${on ? " on" : ""}" x="${(left + s * cw + 0.5).toFixed(1)}" y="${topPad + d * (ch + 2)}" width="${Math.max(1, cw - 1).toFixed(1)}" height="${ch}" rx="1" style="fill:${v ? campusColor(0.08 + 0.92 * Math.sqrt(v / max)) : "#f6f7f9"}"${clickable ? ` data-campus-time="${d + 1}|${s}"` : ""}><title>${CAMPUS_DAYS[d]} ${campusSlotLabel(s)}: ${labNumber(Math.round(v))} in class</title></rect>`;
    }
  }
  for (let s = 0; s <= CAMPUS_SLOTS; s += 4) out += `<text class="cp-wk-hour" x="${(left + s * cw).toFixed(1)}" y="10">${campusSlotLabel(s).replace(":00", "")}</text>`;
  return `<svg class="cp-week" viewBox="0 0 ${w} ${topPad + 5 * (ch + 2)}" width="100%" role="img" aria-label="Students in class by weekday and time">${out}</svg>`;
}

function campusPeaks(grid, count = 3) {
  return [...grid].map((v, i) => ({ v, day: Math.floor(i / CAMPUS_SLOTS) + 1, slot: i % CAMPUS_SLOTS }))
    .sort((a, b) => b.v - a.v)
    .filter((x, i, list) => x.v > 0 && !list.slice(0, i).some((y) => y.day === x.day && Math.abs(y.slot - x.slot) < 3))
    .slice(0, count);
}

function campusRowHTML(p, max) {
  const t = campusScale([], "fill")(p.fill ?? 0);
  return `<div class="cp-row${p.key === labCampusSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(p.key)}" aria-selected="${p.key === labCampusSelection}">
    <div class="ar-main"><div class="ar-title">${esc(p.label)}</div><div class="ar-code">${esc([...p.depts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => d).join(" · "))}</div></div>
    <div class="instr-num"><b>${labNumber(Math.round(p.peak || 0))}</b><small>${p.peak ? `${CAMPUS_DAYS[p.peakDay - 1]} ${campusSlotLabel(p.peakSlot)}` : ""}</small></div>
    <div class="instr-num"><b>${labNumber(p.students)}</b><small>${labNumber(p.seats)} seats</small></div>
    <div class="bn-score"><i><b style="width:${Math.min(100, Math.round((p.fill ?? 0) * 100))}%;background:${campusColor(0.3 + 0.7 * Math.max(0, t))}"></b></i><em>${p.fill == null ? "—" : `${Math.round(p.fill * 100)}%`}</em></div>
  </div>`;
}

const CAMPUS_WEEKDAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Every section placed in a building, in week order, with when, where and who. */
function campusCourseRows(p) {
  return p.rows.map((row) => {
    const days = String(row.days ?? "").split(/[^0-9]+/).map(Number).filter((d) => d >= 1 && d <= 7);
    const start = row.start === "" || row.start == null ? null : Number(row.start);
    const time = start == null ? "" : `${row.startLabel || ""}–${row.endLabel || ""}`;
    const room = String(row.location || "").split(",")[0].trim();
    const sec = String(row.classId || "").split("-").pop();
    const sub = [room, row.instructor].filter(Boolean).join(" · ");
    return {
      code: String(row.code || ""),
      title: String(row.title || ""),
      sec: sec ? ` §${sec}` : "",
      when: days.length ? `${days.map((d) => CAMPUS_WEEKDAYS[d]).join(" ")}${time ? `
${time}` : ""}` : "TBA",
      sub,
      enrolled: Number(row.enrolled) || 0,
      capacity: Number(row.capacity) || 0,
      sort: (days[0] ?? 9) * 2000 + (start ?? 1999),
      q: `${row.code} ${row.title} ${sub}`.toLowerCase(),
    };
  }).sort((x, y) => x.sort - y.sort || x.code.localeCompare(y.code));
}

function campusDeptBarsHTML(p) {
  const list = [...p.depts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = Math.max(1, ...list.map(([, v]) => v));
  return `<div class="slot-bars">${list.map(([dept, v]) => `<div class="slot-bar"><span>${esc(dept)}</span><i><b style="width:${(v / max) * 100}%;background:${campusColor(0.75)}"></b></i><em>${labNumber(v)}</em></div>`).join("")}</div>`;
}

function campusDetailHTML(stats, w) {
  const access = labHasAccess();
  const p = labCampusSelection ? stats.places.get(labCampusSelection) : null;
  if (p) {
    const courses = campusCourseRows(p);
    const peaks = campusPeaks(p.grid, 3);
    return `
      <div class="dc-detail-bar">
        <button class="dc-detail-back" type="button" data-campus-overview>
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
        </button>
      </div>
      <div class="dc-detail-head">
        <span class="dc-detail-kicker">${esc(campusLab.areas[p.area]?.label || "")} · ${esc(termLabel(state.term))}</span>
        <h3>${esc(p.label)}</h3>
      </div>
      <div class="cp-stats">
        <div><b>${labNumber(Math.round(p.peak || 0))}</b><small>at peak${p.peak ? `, ${CAMPUS_DAYS[p.peakDay - 1]} ${campusSlotLabel(p.peakSlot)}` : ""}</small></div>
        <div><b>${labNumber(p.students)}</b><small>students · ${labNumber(p.sections)} sections</small></div>
        <div><b>${p.fill == null ? "—" : `${Math.round(p.fill * 100)}%`}</b><small>seats filled</small></div>
        <div><b>${p.capped ? `${p.full}/${p.capped}` : "—"}</b><small>sections full</small></div>
      </div>
      <section class="dc-detail-block">
        <div class="dc-block-head"><b>Students in class, by time</b></div>
        ${campusWeekSVG(p.grid, w, access)}
        ${peaks.length ? `<p class="dc-detail-note">Busiest: ${peaks.map((x) => `${CAMPUS_DAYS[x.day - 1]} ${campusSlotLabel(x.slot)} (${labNumber(Math.round(x.v))})`).join(", ")}.</p>` : ""}
      </section>
      <section class="dc-detail-block">
        <div class="dc-block-head"><b>Departments here</b><span>students</span></div>
        ${campusDeptBarsHTML(p)}
      </section>
      <section class="dc-detail-block">
        <div class="dc-block-head"><b>All classes here</b><span>${labNumber(courses.length)} · by meeting time</span></div>
        ${courses.length > 8 ? `<input class="cp-course-filter" type="search" placeholder="Filter by code, title, instructor or room" aria-label="Filter classes in this building">` : ""}
        <div class="cp-courses">${courses.map((x) => `<button type="button" class="cp-course" data-campus-course="${esc(x.code)}" data-q="${esc(x.q)}">
          <span class="cp-course-when">${esc(x.when)}</span>
          <span class="cp-course-main"><b>${esc(x.code)}<small>${esc(x.sec)}</small></b><span>${esc(x.title)}</span><small>${esc(x.sub)}</small></span>
          <span class="cp-course-num"><b>${labNumber(x.enrolled)}</b><small>${x.capacity ? `of ${labNumber(x.capacity)}` : "no cap"}</small></span>
        </button>`).join("")}</div>
        <p class="cp-course-empty" hidden>No class matches.</p>
      </section>`;
  }
  const area = campusLab.areas[labCampusArea];
  const here = [...stats.places.values()].filter((x) => x.area === labCampusArea);
  const grid = new Float64Array(5 * CAMPUS_SLOTS);
  here.forEach((x) => x.grid.forEach((v, i) => { grid[i] += v; }));
  const students = here.reduce((sum, x) => sum + x.students, 0);
  const seats = here.reduce((sum, x) => sum + x.seats, 0);
  const filled = here.reduce((sum, x) => sum + x.filledStudents, 0);
  const peaks = campusPeaks(grid, 3);
  const peak = peaks[0];
  const atPeak = peak ? here.map((x) => [x, x.grid[(peak.day - 1) * CAMPUS_SLOTS + peak.slot]]).sort((a, b) => b[1] - a[1])[0] : null;
  return `
    <div class="dc-detail-bar"><b>${esc(area.label)}</b></div>
    <div class="cp-stats">
      <div><b>${labNumber(here.length)}</b><small>buildings</small></div>
      <div><b>${labNumber(here.reduce((sum, x) => sum + x.sections, 0))}</b><small>sections</small></div>
      <div><b>${labNumber(students)}</b><small>students</small></div>
      <div><b>${seats ? `${Math.round((filled / seats) * 100)}%` : "—"}</b><small>seats filled</small></div>
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Students in class, by time</b>${access ? `<span>click a cell for the map</span>` : ""}</div>
      ${campusWeekSVG(grid, w, access)}
      ${peak ? `<p class="dc-detail-note">Rush hour is ${CAMPUS_DAYS[peak.day - 1]} at ${campusSlotLabel(peak.slot)}, with ${labNumber(Math.round(peak.v))} students in class here${atPeak && atPeak[1] ? `, ${labNumber(Math.round(atPeak[1]))} of them in ${esc(atPeak[0].label)}` : ""}.${peaks.length > 1 ? ` Next: ${peaks.slice(1).map((x) => `${CAMPUS_DAYS[x.day - 1]} ${campusSlotLabel(x.slot)}`).join(", ")}.` : ""}</p>` : ""}
    </section>
    <section class="dc-detail-block">
      <p class="dc-detail-note">Each class is placed by the first room listed for it; ${labNumber(stats.unmapped)} of ${labNumber(stats.sections)} sections have no room yet, are online or meet outside these two campuses. Students = enrollment right now; a class counts for every half hour it meets. Peak hour = the half hour of the week with the most students in class in that building at once, worked out from every section's days and times. Only buildings with classes are drawn. Footprints and heights from OpenStreetMap and NYC building data; the International Affairs Building is drawn as an approximate block.</p>
    </section>`;
}

function renderLabCampus() {
  const root = $("#community-enrollment-root .dc-campus");
  if (!root) return;
  const mapBox = root.querySelector(".cp-map");
  const list = root.querySelector(".cp-list");
  const panel = root.querySelector(".cp-detail");
  if (!campusLab) {
    mapBox.innerHTML = `<div class="dc-detail-empty">Loading campus model…</div>`;
    loadCampusLab().then((data) => {
      if (data) renderLabCampus();
      else mapBox.innerHTML = `<div class="dc-detail-empty">The campus model is not available.</div>`;
    });
    return;
  }
  const access = labHasAccess();
  if (!access && labCampusMetric === "now") labCampusMetric = "students";
  const stats = campusStats();
  root.querySelectorAll("[data-campus-area]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.campusArea === labCampusArea)));
  root.querySelectorAll("[data-campus-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.campusMetric === labCampusMetric)));
  root.classList.toggle("is-now", labCampusMetric === "now");
  root.classList.toggle("is-locked", !access);
  const timeBar = root.querySelector(".cp-time");
  timeBar.querySelectorAll("[data-campus-day]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.campusDay) === labCampusTime.day)));
  const range = timeBar.querySelector("input[type=range]");
  range.value = String(labCampusTime.slot);
  const here = [...stats.places.values()].filter((p) => p.area === labCampusArea);
  const nowTotal = here.reduce((sum, p) => sum + campusValue(p, "now"), 0);
  timeBar.querySelector("[data-campus-clock]").innerHTML = `<b>${CAMPUS_DAYS[labCampusTime.day - 1]} ${campusSlotLabel(labCampusTime.slot)}</b> · ${labNumber(Math.round(nowTotal))} students in class`;
  timeBar.querySelector("[data-campus-play]").setAttribute("aria-pressed", String(Boolean(labCampusTimer)));
  const w = Math.max(300, Math.round(mapBox.clientWidth || 760));
  mapBox.classList.toggle("is-locked", !access);
  if (!access) {
    // Supporters only: a blurred glimpse of the city, without labels, hover, zoom or selection.
    labCampusZoom = { k: 1, x: 0, y: 0 };
    mapBox.innerHTML = `<div class="cp-map-glimpse" aria-hidden="true" inert>${campusMapSVG(stats, w)}</div>${labLockHTML("campusMap")}`;
    mapBox.querySelector(".cp-svg")?.remove();
  } else mapBox.innerHTML = campusMapSVG(stats, w) + `<div class="cp-tip" hidden></div>
    <div class="cp-zoom" role="group" aria-label="Zoom">
      <button type="button" data-campus-zoom="in" title="Zoom in" aria-label="Zoom in">+</button>
      <button type="button" data-campus-zoom="out" title="Zoom out" aria-label="Zoom out"${labCampusZoom.k <= 1 ? " disabled" : ""}>−</button>
      ${labCampusZoom.k > 1 ? `<button type="button" data-campus-zoom="reset" title="Show the whole campus">Reset</button>` : ""}
    </div>`;
  mapBox.classList.toggle("is-zoomed", labCampusZoom.k > 1);
  const sample = [0, 0.5, 1];
  const legendValue = (t) => {
    if (labCampusMetric === "fill") return `${Math.round((0.4 + t * 0.6) * 100)}%`;
    const max = labCampusMetric === "now" || labCampusMetric === "peak" ? Math.max(1, ...here.map((p) => Math.max(...p.grid))) : Math.max(1, ...here.map((p) => campusValue(p)));
    return labNumber(Math.round(max * t * t));
  };
  root.querySelector(".cp-legend").innerHTML = `<span>${legendValue(0)}</span><i style="background:linear-gradient(90deg, ${[0.06, 0.3, 0.55, 0.8, 1].map((t) => campusHeat(t)).join(", ")})"></i><span>${legendValue(1)}</span><em>Building colour: ${esc(CAMPUS_METRICS[labCampusMetric].short)} · double-click or pinch to zoom</em>`;
  // Ranked buildings on this campus.
  const ranked = here.sort((a, b) => campusValue(b) - campusValue(a) || b.students - a.students);
  root.querySelector("[data-cp-count]")?.setAttribute("title", "");
  const visible = access ? ranked : ranked.slice(0, LAB_FREE_ROWS);
  const teaser = access ? [] : ranked.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 4);
  if (labCampusSelection && !visible.some((p) => p.key === labCampusSelection)) labCampusSelection = "";
  list.innerHTML = (visible.map((p) => campusRowHTML(p)).join("") || `<div class="notice info">No classes with a room on this campus.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map((p) => campusRowHTML(p)).join("")}</div>${labLockHTML("campus")}` : "");
  const count = root.querySelector("[data-cp-count]");
  if (count) count.textContent = String(ranked.length);
  panel.innerHTML = `<div class="dc-detail-inner">${campusDetailHTML(stats, labChartWidth(panel))}</div>`;
}

function selectLabCampus(key) {
  if (!campusLab) return;
  if (!labHasAccess() && !$("#community-enrollment-root .cp-list")?.querySelector(`.cp-row[data-key="${CSS.escape(key)}"]`)) return;
  labCampusSelection = labCampusSelection === key ? "" : key;
  renderLabCampus();
  const panel = $("#community-enrollment-root .cp-detail");
  if (labCampusSelection && panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function zoomLabCampus(factor, cx, cy) {
  const svg = $("#community-enrollment-root .cp-svg");
  if (!svg) return;
  const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
  const z = labCampusZoom;
  const k = Math.max(1, Math.min(6, z.k * factor));
  const px = cx ?? w / 2;
  const py = cy ?? h / 2;
  labCampusZoom = k === 1 ? { k: 1, x: 0, y: 0 } : { k, x: px - ((px - z.x) * k) / z.k, y: py - ((py - z.y) * k) / z.k };
  clampLabCampusPan(w, h);
  renderLabCampus();
}

function clampLabCampusPan(w, h) {
  const z = labCampusZoom;
  z.x = Math.min(0, Math.max(w - w * z.k, z.x));
  z.y = Math.min(0, Math.max(h - h * z.k, z.y));
}

function stopLabCampusPlay() {
  if (labCampusTimer) clearInterval(labCampusTimer);
  labCampusTimer = null;
}

function bindLabCampus(root) {
  root.addEventListener("click", (event) => {
    const area = event.target.closest("[data-campus-area]");
    if (area) {
      labCampusArea = area.dataset.campusArea;
      labCampusSelection = "";
      labCampusZoom = { k: 1, x: 0, y: 0 };
      return renderLabCampus();
    }
    const metric = event.target.closest("[data-campus-metric]");
    if (metric) {
      if (metric.dataset.campusMetric === "now" && !labHasAccess()) return;
      labCampusMetric = metric.dataset.campusMetric;
      if (labCampusMetric !== "now") stopLabCampusPlay();
      return renderLabCampus();
    }
    const zoom = event.target.closest("[data-campus-zoom]");
    if (zoom) {
      if (zoom.dataset.campusZoom === "reset") {
        labCampusZoom = { k: 1, x: 0, y: 0 };
        return renderLabCampus();
      }
      return zoomLabCampus(zoom.dataset.campusZoom === "in" ? 1.6 : 1 / 1.6);
    }
    if (labCampusDrag?.moved) return;
    if (event.target.closest("[data-campus-rotate]")) {
      labCampusView = (labCampusView + 1) % 4;
      labCampusZoom = { k: 1, x: 0, y: 0 };
      return renderLabCampus();
    }
    const day = event.target.closest("[data-campus-day]");
    if (day) {
      labCampusTime.day = Number(day.dataset.campusDay);
      return renderLabCampus();
    }
    if (event.target.closest("[data-campus-play]")) {
      if (labCampusTimer) stopLabCampusPlay();
      else {
        labCampusTimer = setInterval(() => {
          const content = $("#community-enrollment-root .dc-console");
          if (content?.dataset.dcTab !== "slots" || labCampusMetric !== "now") return stopLabCampusPlay();
          labCampusTime.slot += 1;
          if (labCampusTime.slot >= CAMPUS_SLOTS) {
            labCampusTime.slot = 0;
            labCampusTime.day = (labCampusTime.day % 5) + 1;
          }
          renderLabCampus();
        }, 650);
      }
      return renderLabCampus();
    }
    const cell = event.target.closest("[data-campus-time]");
    if (cell && labHasAccess()) {
      const [d, s] = cell.dataset.campusTime.split("|").map(Number);
      labCampusTime = { day: d, slot: s };
      labCampusMetric = "now";
      return renderLabCampus();
    }
    const course = event.target.closest("[data-campus-course]");
    if (course) return openCourse(course.dataset.campusCourse);
    if (event.target.closest("[data-campus-overview]")) return selectLabCampus(labCampusSelection);
    const row = event.target.closest(".cp-row");
    if (row && !row.closest(".dc-teaser")) return selectLabCampus(row.dataset.key);
    const building = event.target.closest("[data-campus]");
    if (building) return selectLabCampus(building.dataset.campus);
  });
  root.addEventListener("input", (event) => {
    if (event.target.matches(".cp-course-filter")) {
      const q = event.target.value.trim().toLowerCase();
      const block = event.target.closest(".dc-detail-block");
      let shown = 0;
      block.querySelectorAll(".cp-course").forEach((el) => {
        const hit = !q || el.dataset.q.includes(q);
        el.hidden = !hit;
        shown += hit;
      });
      block.querySelector(".cp-course-empty").hidden = shown > 0;
      return;
    }
    if (!event.target.matches(".cp-time input[type=range]")) return;
    labCampusTime.slot = Number(event.target.value);
    renderLabCampus();
  });
  root.addEventListener("keydown", (event) => {
    const row = event.target.closest(".cp-row");
    if (!row) return;
    if (event.key === "Enter") selectLabCampus(row.dataset.key);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("cp-row")) {
        next.focus();
        selectLabCampus(next.dataset.key);
      }
    }
  });
  const mapBox = root.querySelector(".cp-map");
  const svgPoint = (event) => {
    const svg = mapBox.querySelector(".cp-svg");
    const box = svg.getBoundingClientRect();
    const w = Number(svg.getAttribute("width")) || box.width;
    return [((event.clientX - box.left) * w) / box.width, ((event.clientY - box.top) * w) / box.width, w / box.width];
  };
  // Pinch (or Ctrl + wheel) zooms at the pointer; plain wheel keeps scrolling the page.
  mapBox.addEventListener("wheel", (event) => {
    if (!event.ctrlKey || !mapBox.querySelector(".cp-svg")) return;
    event.preventDefault();
    const [x, y] = svgPoint(event);
    zoomLabCampus(Math.exp(-event.deltaY * 0.01), x, y);
  }, { passive: false });
  mapBox.addEventListener("dblclick", (event) => {
    if (!mapBox.querySelector(".cp-svg") || event.target.closest(".cp-zoom")) return;
    const [x, y] = svgPoint(event);
    zoomLabCampus(event.shiftKey ? 1 / 1.8 : 1.8, x, y);
  });
  mapBox.addEventListener("pointerdown", (event) => {
    if (labCampusZoom.k <= 1 || event.button !== 0 || event.target.closest(".cp-zoom")) return;
    const [, , ratio] = svgPoint(event);
    labCampusDrag = { x: event.clientX, y: event.clientY, zx: labCampusZoom.x, zy: labCampusZoom.y, ratio, moved: false };
  });
  window.addEventListener("pointermove", (event) => {
    if (!labCampusDrag) return;
    const dx = (event.clientX - labCampusDrag.x) * labCampusDrag.ratio;
    const dy = (event.clientY - labCampusDrag.y) * labCampusDrag.ratio;
    if (!labCampusDrag.moved && Math.hypot(dx, dy) < 4) return;
    labCampusDrag.moved = true;
    mapBox.classList.add("is-dragging");
    labCampusZoom.x = labCampusDrag.zx + dx;
    labCampusZoom.y = labCampusDrag.zy + dy;
    const svg = mapBox.querySelector(".cp-svg");
    const [, , w, h] = svg.getAttribute("viewBox").split(" ").map(Number);
    clampLabCampusPan(w, h);
    const canvas = mapBox.querySelector(".cp-canvas");
    if (canvas) canvas.style.transform = `translate(${((labCampusZoom.x - labCampusDrag.zx) / labCampusDrag.ratio).toFixed(1)}px, ${((labCampusZoom.y - labCampusDrag.zy) / labCampusDrag.ratio).toFixed(1)}px)`;
  });
  window.addEventListener("pointerup", () => {
    if (!labCampusDrag) return;
    mapBox.classList.remove("is-dragging");
    if (labCampusDrag.moved) {
      labCampusDrag.moved = false;
      renderLabCampus();
      labCampusDrag.moved = true;
    }
    // Let the click that ends a drag see it, then forget it.
    setTimeout(() => { labCampusDrag = null; }, 0);
  });
  mapBox.addEventListener("pointermove", (event) => {
    if (labCampusDrag?.moved) return;
    const tip = mapBox.querySelector(".cp-tip");
    if (!tip || !campusStatsCache) return;
    const target = event.target.closest("[data-campus]");
    const p = target ? campusStatsCache.places.get(target.dataset.campus) : null;
    if ((p?.key || "") !== mapBox.dataset.hover) {
      mapBox.dataset.hover = p?.key || "";
      mapBox.querySelectorAll(".cp-hit.is-hover, .cp-chip.is-hover").forEach((g) => g.classList.remove("is-hover"));
      if (p) mapBox.querySelectorAll(`.cp-hit[data-campus="${CSS.escape(p.key)}"], .cp-chip[data-campus="${CSS.escape(p.key)}"]`).forEach((g) => g.classList.add("is-hover"));
    }
    if (!p) {
      tip.hidden = true;
      return;
    }
    const box = mapBox.getBoundingClientRect();
    tip.hidden = false;
    tip.innerHTML = `<b>${esc(p.label)}</b><span>${labNumber(p.sections)} sections · ${labNumber(p.students)} students${p.fill == null ? "" : ` · ${Math.round(p.fill * 100)}% filled`}</span>${labCampusMetric === "now" ? `<span>${labNumber(Math.round(campusValue(p, "now")))} in class ${CAMPUS_DAYS[labCampusTime.day - 1]} ${campusSlotLabel(labCampusTime.slot)}</span>` : ""}`;
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    tip.style.left = `${Math.min(box.width - 220, Math.max(4, x + 14))}px`;
    tip.style.top = `${Math.max(4, y - 56)}px`;
  });
  mapBox.addEventListener("pointerleave", () => {
    const tip = mapBox.querySelector(".cp-tip");
    if (tip) tip.hidden = true;
    mapBox.dataset.hover = "";
    mapBox.querySelectorAll(".cp-hit.is-hover, .cp-chip.is-hover").forEach((g) => g.classList.remove("is-hover"));
  });
}

/* ============================================================
 * Lab · Bottlenecks: prerequisite courses that many others depend on and that fill early
 * (data/bottlenecks.json, built by build-bottlenecks.mjs), as a ranked table and a network.
 * ============================================================ */
let bottleData = null;
let bottlePromise = null;
let labBottleSelection = "";
const labBottleRows = new Map();

function loadBottlenecks() {
  if (bottleData) return Promise.resolve(bottleData);
  bottlePromise ||= fetch("data/bottlenecks.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data) return null;
      const nodes = new Map(Object.entries(data.nodes).map(([code, [title, dept, reach, direct, n, f, day, score]]) => [code, { code, title, dept, reach, direct, n, f, day, score }]));
      const out = new Map();
      const into = new Map();
      for (const [from, to] of data.edges) {
        if (!out.has(from)) out.set(from, []);
        if (!into.has(to)) into.set(to, []);
        out.get(from).push(to);
        into.get(to).push(from);
      }
      bottleData = { terms: data.terms, nodes, edges: data.edges, out, into };
      return bottleData;
    })
    .catch(() => null);
  return bottlePromise;
}

function bottleDescendants(code) {
  const seen = new Set();
  const stack = [code];
  while (stack.length) {
    for (const next of bottleData.out.get(stack.pop()) || []) {
      if (!seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return seen;
}

function bottleColor(score) {
  if (score == null) return "#ffffff";
  const t = Math.max(0, Math.min(1, score / 80));
  const mix = (a, b) => Math.round(a + (b - a) * t);
  return `rgb(${mix(253, 196)}, ${mix(232, 88)}, ${mix(216, 29)})`;
}

/** Courses to draw: the selection's chain, a department, or the top bottlenecks and what they unlock. */
function bottleGraphNodes(ranked) {
  const pick = new Set();
  if (labBottleSelection) {
    pick.add(labBottleSelection);
    (bottleData.into.get(labBottleSelection) || []).forEach((code) => pick.add(code));
    for (const code of bottleDescendants(labBottleSelection)) {
      if (pick.size >= 90) break;
      pick.add(code);
    }
    return pick;
  }
  const seeds = ranked.slice(0, state.dailyDept === "all" ? 18 : 30);
  seeds.forEach(({ code }) => pick.add(code));
  for (const { code } of seeds) {
    for (const next of bottleData.out.get(code) || []) {
      if (pick.size >= 110) break;
      pick.add(next);
    }
  }
  return pick;
}

/**
 * Prerequisite graph as columns read left to right: prerequisites, then what they unlock. Every course
 * drawn is labelled; links are soft curves. The overview pairs the top bottlenecks with the courses they
 * unlock; a selected course sits in the middle between what it requires and what it unlocks.
 * Hovering a course (bindLabBottlenecks) lights up its links and names it under the chart.
 */
function bottleGraphSVG(ranked, w) {
  const ROW = 18;
  const TOP = 30;
  const info = (code) => bottleData.nodes.get(code);
  const radius = (n) => (n?.score == null ? 3.2 : 3.4 + Math.min(1, n.score / 80) * 3.6);
  const yAt = (i, len, span) => TOP + (i + 0.5) * (span / Math.max(1, len));
  const dot = (code, x, y, side, extra = "") => {
    const n = info(code);
    const r = radius(n);
    const tx = side === "left" ? x - r - 6 : side === "right" ? x + r + 6 : x;
    const ty = side === "top" ? y - r - 6 : y + 3.5;
    const anchor = side === "left" ? "end" : side === "right" ? "start" : "middle";
    return `<g class="bn-node${code === labBottleSelection ? " is-selected" : ""}${n?.score == null ? " no-score" : ""}${extra}" data-bn="${esc(code)}">
      <circle class="bn-hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${bottleColor(n?.score)}"/>
      <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" style="text-anchor:${anchor}">${esc(code)}</text>
      <title>${esc(code)} · ${esc(n?.title || "")}${n?.score != null ? ` · score ${n.score}` : ""} · needed by ${n?.reach || 0}</title>
    </g>`;
  };
  const curve = (a, b, p, q, on) => {
    const mx = (p.x + q.x) / 2;
    return `<path class="bn-edge${on ? " on" : ""}" data-a="${esc(a)}" data-b="${esc(b)}" d="M${p.x.toFixed(1)} ${p.y.toFixed(1)} C${mx.toFixed(1)} ${p.y.toFixed(1)} ${mx.toFixed(1)} ${q.y.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}"/>`;
  };
  const head = (x, anchor, text) => `<text class="bn-col" x="${x.toFixed(1)}" y="12" style="text-anchor:${anchor}">${text}</text>`;
  const foot = (x, y, text, anchor = "start") => `<text class="bn-more" x="${x.toFixed(1)}" y="${y.toFixed(1)}" style="text-anchor:${anchor}">${text}</text>`;
  const svg = (h, body) => `<svg class="bn-graph" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Prerequisite network">${body}</svg>
    <div class="bn-readout" data-bn-readout>Hover a course to trace its links; click one to follow its chain.</div>`;
  const none = `<p class="dc-detail-note">No prerequisite links to draw here.</p>`;

  if (labBottleSelection) {
    const sel = labBottleSelection;
    const requires = (bottleData.into.get(sel) || []).slice(0, 14);
    const outAll = [...(bottleData.out.get(sel) || [])].sort((a, b) => (info(b)?.reach || 0) - (info(a)?.reach || 0) || a.localeCompare(b));
    const unlocks = outAll.slice(0, 20);
    const more = outAll.length - unlocks.length;
    const deeper = Math.max(0, bottleDescendants(sel).size - outAll.length);
    if (!requires.length && !unlocks.length) return none;
    const notes = [more > 0 ? `+${more} more` : "", deeper > 0 ? `${deeper} more further down the chain` : ""].filter(Boolean);
    const rows = Math.max(requires.length, unlocks.length, 1);
    const span = rows * ROW;
    const h = TOP + span + (notes.length ? notes.length * 14 + 8 : 6);
    const xL = w * 0.3;
    const xM = w * 0.5;
    const xR = w * 0.7;
    const mid = { x: xM, y: TOP + span / 2 };
    const L = requires.map((code, i) => ({ code, x: xL, y: yAt(i, requires.length, span) }));
    const R = unlocks.map((code, i) => ({ code, x: xR, y: yAt(i, unlocks.length, span) }));
    const body = (requires.length ? head(xL, "end", "Requires") : "") + (unlocks.length ? head(xR, "start", "Unlocks") : "")
      + L.map((p) => curve(p.code, sel, p, mid, true)).join("") + R.map((q) => curve(sel, q.code, mid, q, true)).join("")
      + L.map((p) => dot(p.code, p.x, p.y, "left")).join("") + R.map((q) => dot(q.code, q.x, q.y, "right")).join("")
      + dot(sel, mid.x, mid.y, "top")
      + notes.map((t, i) => foot(w - 4, TOP + span + 14 + i * 14, t, "end")).join("");
    return svg(Math.round(h), body);
  }

  const seeds = ranked.slice(0, state.dailyDept === "all" ? 12 : 16).map((n) => n.code);
  const seedSet = new Set(seeds);
  const hits = new Map();
  seeds.forEach((code, i) => (bottleData.out.get(code) || []).forEach((next) => {
    if (seedSet.has(next)) return;
    const hit = hits.get(next) || { n: 0, sum: 0 };
    hit.n += 1;
    hit.sum += i;
    hits.set(next, hit);
  }));
  if (!hits.size) return none;
  const ordered = [...hits.entries()].sort((a, b) => b[1].n - a[1].n || (info(b[0])?.reach || 0) - (info(a[0])?.reach || 0) || a[0].localeCompare(b[0]));
  const more = Math.max(0, ordered.length - 24);
  // Keep the 24 most shared, then order them by the average row of their prerequisites so links cross less.
  const unlocks = ordered.slice(0, 24).sort((a, b) => a[1].sum / a[1].n - b[1].sum / b[1].n).map(([code]) => code);
  const rows = Math.max(seeds.length, unlocks.length);
  const span = rows * ROW;
  const h = TOP + span + (more ? 22 : 6);
  const xA = w * 0.36;
  const xB = w * 0.62;
  const A = new Map(seeds.map((code, i) => [code, { x: xA, y: yAt(i, seeds.length, span) }]));
  const B = new Map(unlocks.map((code, i) => [code, { x: xB, y: yAt(i, unlocks.length, span) }]));
  let edges = "";
  for (const code of seeds) for (const next of bottleData.out.get(code) || []) if (B.has(next)) edges += curve(code, next, A.get(code), B.get(next), false);
  const body = head(xA, "end", "Bottleneck") + head(xB, "start", "Unlocks") + edges
    + seeds.map((code) => dot(code, A.get(code).x, A.get(code).y, "left")).join("")
    + unlocks.map((code) => dot(code, B.get(code).x, B.get(code).y, "right")).join("")
    + (more ? foot(xB - 4, TOP + span + 14, `+${more} more courses`) : "");
  return svg(Math.round(h), body);
}

function bottleRowHTML(node) {
  const width = node.score == null ? 0 : Math.min(100, node.score);
  return `<div class="bn-row${node.code === labBottleSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(node.code)}" aria-selected="${node.code === labBottleSelection}">
    <div class="ar-main"><div class="ar-code">${esc(node.code)}</div><div class="ar-title" title="${esc(node.title)}">${esc(node.title)}</div></div>
    <div class="instr-num"><b>${labNumber(node.reach)}</b><small>${node.direct} direct</small></div>
    <div class="instr-num"><b>${node.n ? `${node.f} of ${node.n}` : "—"}</b><small>${node.day == null ? "" : `usually day ${node.day}`}</small></div>
    <div class="bn-score"><i><b style="width:${width}%;background:${bottleColor(node.score)}"></b></i><em>${node.score ?? "—"}</em></div>
  </div>`;
}

function bottleDetailHTML(node, ranked, w) {
  const needs = (bottleData.into.get(node.code) || []).map((code) => bottleData.nodes.get(code)).filter(Boolean);
  const unlocks = (bottleData.out.get(node.code) || []).map((code) => bottleData.nodes.get(code)).filter(Boolean).sort((a, b) => b.reach - a.reach);
  const link = (n) => `<button type="button" class="slot-item" data-bn-pick="${esc(n.code)}"><span><span><b>${esc(n.code)}</b></span><small>${esc(n.title)}</small></span><span class="slot-item-num">${n.score == null ? "" : `score ${n.score}`}</span></button>`;
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-bn-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(node.code)} · ${esc(node.dept)}${node.score != null ? ` · score ${node.score}` : ""}</span>
      <h3>${esc(node.title)}</h3>
      <p>${labNumber(node.reach)} course${node.reach === 1 ? "" : "s"} list it as a prerequisite, directly or through a chain.${node.n ? ` ${node.f} of ${node.n} past sections filled${node.day == null ? "" : `, usually by day ${node.day} of registration`}.` : ""}</p>
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>What it unlocks</b><span>highlighted</span></div>
      ${bottleGraphSVG(ranked, w)}
    </section>
    ${unlocks.length ? `<section class="dc-detail-block"><div class="dc-block-head"><b>Required for</b><span>${unlocks.length}</span></div><div class="slot-list">${unlocks.slice(0, 12).map(link).join("")}</div></section>` : ""}
    ${needs.length ? `<section class="dc-detail-block"><div class="dc-block-head"><b>Requires</b></div><div class="slot-list">${needs.map(link).join("")}</div></section>` : ""}
    <button class="dc-detail-open" type="button" data-bn-open>Open course page</button>`;
}

function renderLabBottlenecks() {
  const root = $("#community-enrollment-root .dc-bottle");
  if (!root) return;
  const list = root.querySelector(".bn-list");
  const panel = root.querySelector(".bn-detail");
  if (!bottleData) {
    list.innerHTML = `<div class="dc-detail-empty">Loading prerequisite network…</div>`;
    loadBottlenecks().then((data) => {
      if (data) renderLabBottlenecks();
      else list.innerHTML = `<div class="dc-detail-empty">Prerequisite data is not available.</div>`;
    });
    return;
  }
  const query = ($("#analysis-search")?.value || "").trim().toLowerCase();
  const dept = state.dailyDept;
  const ranked = [...bottleData.nodes.values()]
    .filter((node) => node.reach > 0 && node.score != null && (dept === "all" || node.dept === dept))
    .sort((a, b) => b.score - a.score || b.reach - a.reach);
  const rows = ranked.filter((node) => !query || `${node.code} ${node.title}`.toLowerCase().includes(query));
  const access = labHasAccess();
  const visible = rows.slice(0, access ? 100 : LAB_FREE_ROWS);
  const teaser = access ? [] : rows.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 5);
  labBottleRows.clear();
  visible.forEach((node) => labBottleRows.set(node.code, node));
  if (labBottleSelection && !access && !labBottleRows.has(labBottleSelection)) labBottleSelection = "";
  list.innerHTML = (visible.map(bottleRowHTML).join("") || `<div class="notice info">No prerequisite courses with fill history here.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map(bottleRowHTML).join("")}</div>${labLockHTML("bottle")}` : "");
  const count = root.querySelector("[data-bn-count]");
  if (count) count.textContent = rows.length > visible.length ? `${visible.length} of ${rows.length}` : `${rows.length}`;
  const w = labChartWidth(panel);
  const selected = labBottleSelection ? bottleData.nodes.get(labBottleSelection) : null;
  panel.innerHTML = `<div class="dc-detail-inner">${selected ? bottleDetailHTML(selected, ranked, w) : `
    <div class="dc-detail-bar"><b>${esc(dept === "all" ? "All departments" : dept)}</b></div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Prerequisite network</b>
        <div class="flow-legend"><span><i class="bn-key low"></i>Low</span><span><i class="bn-key high"></i>High score</span><span><i class="bn-key none"></i>No fill history</span></div>
      </div>
      ${access ? bottleGraphSVG(ranked, w) : `<div class="instr-scatter-lock">${labLockHTML("bottle")}</div>`}
      <p class="dc-detail-note">Bigger, darker dots have a higher bottleneck score. ${dept === "all" ? "Showing the top bottlenecks and what they unlock; pick a department or a course to see more." : ""}</p>
    </section>
    <section class="dc-detail-block">
      <p class="dc-detail-note">Score = how many courses depend on it (directly or through a chain) × how often and how early it filled in past terms. Built from the prerequisites listed in ${esc(termLabel(bottleData.terms[0]))} to ${esc(termLabel(bottleData.terms.at(-1)))}; many courses list their prerequisites only in the description, so the network is incomplete.</p>
    </section>`}</div>`;
}

function selectLabBottle(code) {
  if (!bottleData?.nodes.has(code)) return;
  if (!labHasAccess() && !labBottleRows.has(code)) return;
  labBottleSelection = labBottleSelection === code ? "" : code;
  renderLabBottlenecks();
  const panel = $("#community-enrollment-root .bn-detail");
  if (labBottleSelection && panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindLabBottlenecks(root) {
  // Hovering a course in the graph lights up its links and neighbours and names it under the chart.
  const readoutDefault = "Hover a course to trace its links; click one to follow its chain.";
  const clearHover = (svg) => {
    svg.classList.remove("is-hovering");
    svg.querySelectorAll(".hot").forEach((el) => el.classList.remove("hot"));
    const box = svg.parentElement?.querySelector("[data-bn-readout]");
    if (box) box.textContent = readoutDefault;
  };
  root.addEventListener("mouseover", (event) => {
    const svg = event.target.closest(".bn-graph");
    if (!svg) return;
    const g = event.target.closest("[data-bn]");
    if (!g) return clearHover(svg);
    const code = g.dataset.bn;
    svg.querySelectorAll(".hot").forEach((el) => el.classList.remove("hot"));
    svg.classList.add("is-hovering");
    g.classList.add("hot");
    svg.querySelectorAll(".bn-edge").forEach((edge) => {
      if (edge.dataset.a !== code && edge.dataset.b !== code) return;
      edge.classList.add("hot");
      const other = edge.dataset.a === code ? edge.dataset.b : edge.dataset.a;
      svg.querySelector(`[data-bn="${CSS.escape(other)}"]`)?.classList.add("hot");
    });
    const box = svg.parentElement?.querySelector("[data-bn-readout]");
    const n = bottleData?.nodes.get(code);
    if (box && n) box.innerHTML = `<b>${esc(code)}</b> ${esc(n.title || "")}<span>${n.score != null ? `Score ${n.score} · ` : ""}needed by ${labNumber(n.reach || 0)} course${n.reach === 1 ? "" : "s"}</span>`;
  });
  root.addEventListener("mouseout", (event) => {
    const svg = event.target.closest(".bn-graph");
    if (svg && !svg.contains(event.relatedTarget)) clearHover(svg);
  });
  root.addEventListener("click", (event) => {
    const row = event.target.closest(".bn-row");
    if (row && !row.closest(".dc-teaser")) return selectLabBottle(row.dataset.key);
    const node = event.target.closest("[data-bn]");
    if (node) return selectLabBottle(node.dataset.bn);
    const pick = event.target.closest("[data-bn-pick]");
    if (pick) return selectLabBottle(pick.dataset.bnPick);
    if (event.target.closest("[data-bn-overview]")) return selectLabBottle(labBottleSelection);
    if (event.target.closest("[data-bn-open]") && labBottleSelection) openCourse(labBottleSelection);
  });
  root.addEventListener("keydown", (event) => {
    const row = event.target.closest(".bn-row");
    if (!row) return;
    if (event.key === "Enter") openCourse(row.dataset.key);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("bn-row")) {
        next.focus();
        selectLabBottle(next.dataset.key);
      }
    }
  });
}

/* ============================================================
 * Lab · Trends: sections, courses, new courses and seats per department over the years
 * (data/trends.json, built by build-trends.mjs), as a grid of small line charts.
 * ============================================================ */
let trendsData = null;
let trendsPromise = null;
let labTrendMetric = "u";
let labTrendSort = "growth";
let labTrendArchive = false;
const TREND_FREE = 6;
const TREND_METRICS = { s: "Sections", u: "Courses", n: "New courses", c: "Seats" };

function loadTrends() {
  if (trendsData) return Promise.resolve(trendsData);
  trendsPromise ||= fetch("data/trends.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (trendsData = data))
    .catch(() => null);
  return trendsPromise;
}

const trendShort = (term) => term.replace(/^20(\d\d)-(Spring|Fall)$/, (m, y, s) => `${s[0]}${y}`);

/** Indexes to plot: tracked terms, optionally the archive before them; "new" skips the first tracked term. */
function trendRange(metric) {
  const start = trendsData.terms.indexOf(trendsData.firstTracked);
  const from = metric === "c" ? start : labTrendArchive ? 0 : metric === "n" ? start + 1 : start;
  return { start, from, to: trendsData.terms.length - 1 };
}

/** Change between the latest Fall and the earliest tracked Fall (same season, so no Spring/Fall swing). */
function trendChange(series, metric) {
  const terms = trendsData.terms;
  const start = terms.indexOf(trendsData.firstTracked) + (metric === "n" ? 1 : 0);
  const falls = terms.map((term, i) => (i >= start && term.endsWith("Fall") ? i : -1)).filter((i) => i >= 0);
  if (falls.length < 2) return null;
  const a = series[falls[0]];
  const b = series[falls.at(-1)];
  if (a == null || b == null) return null;
  return { from: terms[falls[0]], to: terms[falls.at(-1)], a, b, pct: a ? (b - a) / a : null };
}

function trendLineSVG(series, metric, w, h, { big = false } = {}) {
  const { start, from, to } = trendRange(metric);
  const idx = [];
  for (let i = from; i <= to; i += 1) if (series[i] != null) idx.push(i);
  if (idx.length < 2) return `<svg class="trend-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"></svg>`;
  const values = idx.map((i) => series[i]);
  const trackedValues = idx.filter((i) => i >= start).map((i) => series[i]);
  const max = Math.max(1, ...(labTrendArchive ? trackedValues.concat(values.map((v) => Math.min(v, Math.max(...trackedValues) * 1.6))) : values));
  const pad = big ? { l: 4, r: 4, t: 8, b: 4 } : { l: 2, r: 2, t: 4, b: 4 };
  const x = (i) => pad.l + ((i - from) / Math.max(1, to - from)) * (w - pad.l - pad.r);
  const y = (v) => h - pad.b - (Math.min(v, max) / max) * (h - pad.t - pad.b);
  const seg = (list) => list.map((i, k) => `${k ? "L" : "M"}${x(i).toFixed(1)} ${y(series[i]).toFixed(1)}`).join(" ");
  const archive = idx.filter((i) => i < start);
  const tracked = idx.filter((i) => i >= start);
  const terms = trendsData.terms;
  const area = tracked.length > 1 ? `${seg(tracked)} L${x(tracked.at(-1)).toFixed(1)} ${h - pad.b} L${x(tracked[0]).toFixed(1)} ${h - pad.b} Z` : "";
  return `<svg class="trend-svg${big ? " big" : ""}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true">
    ${archive.length ? `<path class="trend-archive" d="${seg(archive.concat(tracked.slice(0, 1)))}"/><line class="trend-split" x1="${x(start).toFixed(1)}" x2="${x(start).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/>` : ""}
    ${area ? `<path class="trend-area" d="${area}"/>` : ""}
    <path class="trend-line" d="${seg(tracked)}"/>
    <circle class="trend-dot" cx="${x(tracked.at(-1)).toFixed(1)}" cy="${y(series[tracked.at(-1)]).toFixed(1)}" r="${big ? 3.5 : 2.5}"/>
  </svg>${big ? `<span class="trend-axis"><i>${esc(termLabel(terms[idx[0]]))}</i><i>${esc(termLabel(terms[idx.at(-1)]))}</i></span>` : ""}`;
}

function trendSinceHTML(change) {
  return change ? `${esc(termLabel(change.from))} → ${esc(termLabel(change.to))}: ${labNumber(change.a)} → ${labNumber(change.b)}` : "";
}

function trendChangeHTML(change) {
  if (!change || change.pct == null) return `<span class="trend-chg muted">—</span>`;
  const pct = Math.round(change.pct * 100);
  const tone = pct > 5 ? "up" : pct < -5 ? "down" : "flat";
  return `<span class="trend-chg ${tone}" title="${esc(termLabel(change.from))} ${labNumber(change.a)} → ${esc(termLabel(change.to))} ${labNumber(change.b)}">${pct > 0 ? "+" : pct < 0 ? "−" : ""}${Math.abs(pct)}%</span>`;
}

function trendThemeCardHTML(key) {
  const theme = trendsData.themes[key];
  const series = theme.u;
  const change = trendChange(series, "u");
  const latest = series.at(-1);
  const examples = theme.top.slice().reverse().find((list) => list.length) || [];
  return `<section class="trend-theme">
    <div class="trend-theme-head"><span>${esc(theme.label)}</span>${trendChangeHTML(change)}</div>
    <b>${labNumber(latest)} courses</b>
    <small>in ${esc(termLabel(trendsData.terms.at(-1)))}${change ? ` · ${trendSinceHTML(change)}` : ""}</small>
    ${trendLineSVG(series, "u", 320, 84, { big: true })}
    ${examples.length ? `<p>New: ${examples.map((title) => esc(title)).join(" · ")}</p>` : ""}
  </section>`;
}

function renderLabTrends() {
  const root = $("#community-enrollment-root .dc-trends");
  if (!root) return;
  const body = root.querySelector(".trend-body");
  if (!trendsData) {
    body.innerHTML = `<div class="dc-detail-empty">Loading course history…</div>`;
    loadTrends().then((data) => {
      if (data) renderLabTrends();
      else body.innerHTML = `<div class="dc-detail-empty">Course history is not available.</div>`;
    });
    return;
  }
  const metric = labTrendMetric;
  root.querySelectorAll("[data-trend-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.trendMetric === metric)));
  root.querySelectorAll("[data-trend-sort]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.trendSort === labTrendSort)));
  const archiveToggle = root.querySelector("[data-trend-archive]");
  if (archiveToggle) {
    archiveToggle.checked = labTrendArchive;
    archiveToggle.disabled = metric === "c";
  }
  const access = labHasAccess();
  const cards = Object.entries(trendsData.depts).map(([dept, d]) => {
    const series = d[metric];
    const change = trendChange(series, metric);
    return { dept, name: trendsData.names[dept] || dept, series, change, latest: series.at(-1), size: Math.max(...d.u) };
  }).filter((card) => card.size >= 3);
  const pinned = state.dailyDept !== "all" ? state.dailyDept : "";
  cards.sort((a, b) => {
    if (a.dept === pinned) return -1;
    if (b.dept === pinned) return 1;
    if (labTrendSort === "growth") {
      const rank = (card) => (card.change?.pct == null ? -Infinity : card.change.a >= 10 ? card.change.pct : card.change.pct - 1000);
      return rank(b) - rank(a);
    }
    if (labTrendSort === "size") return (b.latest || 0) - (a.latest || 0);
    return a.dept.localeCompare(b.dept);
  });
  const allChange = trendChange(trendsData.all[metric], metric);
  const terms = trendsData.terms;
  body.innerHTML = `
    <div class="trend-themes">
      <section class="trend-theme">
        <div class="trend-theme-head"><span>All departments · ${esc(TREND_METRICS[metric])}</span>${trendChangeHTML(allChange)}</div>
        <b>${labNumber(trendsData.all[metric].at(-1))}</b>
        <small>in ${esc(termLabel(terms.at(-1)))}${allChange ? ` · ${trendSinceHTML(allChange)}` : ""}</small>
        ${trendLineSVG(trendsData.all[metric], metric, 320, 84, { big: true })}
      </section>
      ${trendThemeCardHTML("ai")}
      ${trendThemeCardHTML("data")}
    </div>
    <div class="trend-grid">
      ${cards.map((card, i) => `<button type="button" class="trend-card${card.dept === pinned ? " is-pinned" : ""}${!access && i >= TREND_FREE ? " is-locked" : ""}" data-trend-dept="${esc(card.dept)}" title="${esc(card.name)}"${!access && i >= TREND_FREE ? ' tabindex="-1" aria-hidden="true"' : ""}>
        <span class="trend-card-head"><b>${esc(card.dept)}</b>${trendChangeHTML(card.change)}</span>
        <small>${esc(card.name)}</small>
        ${trendLineSVG(card.series, metric, 160, 40)}
        <span class="trend-card-foot"><em>${card.latest == null ? "—" : labNumber(card.latest)}</em><i>${esc(trendShort(terms.at(-1)))}</i></span>
      </button>${!access && i === TREND_FREE - 1 ? `<div class="trend-lock">${labLockHTML("trends")}</div>` : ""}`).join("")}
    </div>
    <p class="factor-foot">Fastest growing ranks departments that started with at least 10 first; smaller ones follow. Change compares ${esc(termLabel(allChange?.from || trendsData.firstTracked))} with ${esc(termLabel(allChange?.to || terms.at(-1)))} (Fall to Fall, so the Spring/Fall swing does not count). Tracked since ${esc(termLabel(trendsData.firstTracked))}: the same departments every term.${labTrendArchive && metric !== "c" ? " The faint line before it is an older archive whose coverage varies a lot from term to term; read its shape, not its level." : ""} Topic counts match course titles, so they are approximate.</p>`;
}

function bindLabTrends(root) {
  root.addEventListener("click", (event) => {
    const metric = event.target.closest("[data-trend-metric]");
    const sort = event.target.closest("[data-trend-sort]");
    if (metric) labTrendMetric = metric.dataset.trendMetric;
    if (sort) labTrendSort = sort.dataset.trendSort;
    if (metric || sort) renderLabTrends();
  });
  root.addEventListener("change", (event) => {
    if (!event.target.matches("[data-trend-archive]")) return;
    labTrendArchive = event.target.checked;
    renderLabTrends();
  });
}

/* ============================================================
 * Lab · Instructors: compare instructors by how full their courses get, how fast they fill and
 * how many students drop (data/instructor-lab.json, built by build-instructor-lab.mjs).
 * ============================================================ */
let instructorLab = null;
let instructorLabPromise = null;
let labInstrSort = { key: "enrolled", dir: "desc" };
let labInstrSelection = "";
const labInstrRows = new Map();
const INSTR_SORT_DEFAULT = { name: "asc", offerings: "desc", enrolled: "desc", fill: "desc", fillDay: "asc", drop: "desc" };

function loadInstructorLab() {
  if (instructorLab) return Promise.resolve(instructorLab);
  instructorLabPromise ||= fetch("data/instructor-lab.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data) return null;
      instructorLab = {
        terms: data.terms,
        rows: data.rows.map(([name, dept, depts, offerings, terms, enrolled, capacity, full, capped, fillDay, drop, dropN, codes, perTerm]) => ({
          name, dept, depts, offerings, terms, enrolled, capacity, full, capped, fillDay, drop, dropN, codes, perTerm,
          fill: capacity ? enrolled / capacity : null,
          hay: `${name} ${depts.join(" ")} ${codes.map(([code]) => code).join(" ")}`.toLowerCase(),
        })),
      };
      return instructorLab;
    })
    .catch(() => null);
  return instructorLabPromise;
}

const INSTR_SORT_VALUES = {
  name: (r) => r.name,
  offerings: (r) => r.offerings,
  enrolled: (r) => r.enrolled,
  fill: (r) => r.fill ?? -1,
  fillDay: (r) => (r.fillDay == null ? Infinity : r.fillDay),
  drop: (r) => (r.drop == null || r.dropN < 2 ? -Infinity : r.drop),
};

function instrTermBarsSVG(r, w, h) {
  const terms = instructorLab.terms;
  const byIndex = new Map(r.perTerm.map(([i, e, d]) => [i, { e, d }]));
  const max = Math.max(1, ...r.perTerm.map(([, e]) => e));
  const bw = w / terms.length;
  return `<svg class="instr-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${terms.map((_, i) => {
    const cell = byIndex.get(i);
    const bh = cell ? Math.max(2, (cell.e / max) * (h - 2)) : 1;
    return `<rect x="${(i * bw + 1).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${bh.toFixed(1)}" rx="1" class="${cell ? "" : "off"}"/>`;
  }).join("")}</svg>`;
}

function instrDropText(r) {
  if (r.drop == null) return `<span class="dc-change muted">—</span>`;
  const tone = r.dropN < 2 ? "muted" : r.drop >= 0.2 ? "high" : r.drop >= 0.1 ? "mid" : "low";
  return `<span class="instr-drop ${tone}">${(r.drop * 100).toFixed(1)}%</span><small>${r.dropN} offering${r.dropN === 1 ? "" : "s"}</small>`;
}

function instrRowHTML(r) {
  const key = r.name;
  return `
    <div class="instr-row${key === labInstrSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(key)}" aria-selected="${key === labInstrSelection}">
      <div class="ar-main">
        <div class="ar-title" title="${esc(r.name)}">${esc(r.name)}</div>
        <div class="ar-code">${esc(r.depts.slice(0, 3).join(" · "))}<span> · ${esc(r.codes.slice(0, 2).map(([code]) => code).join(", "))}</span></div>
      </div>
      <div class="instr-trend">${instrTermBarsSVG(r, 120, 26)}</div>
      <div class="instr-num"><b>${labNumber(r.offerings)}</b><small>${r.terms} term${r.terms === 1 ? "" : "s"}</small></div>
      <div class="instr-num"><b>${r.fill == null ? "—" : `${Math.round(r.fill * 100)}%`}</b><small>${r.capped ? `${r.full} of ${r.capped} full` : ""}</small></div>
      <div class="instr-num"><b>${r.fillDay == null ? "—" : `Day ${Math.round(r.fillDay)}`}</b><small>${r.fillDay == null ? "" : "median"}</small></div>
      <div class="instr-num">${instrDropText(r)}</div>
    </div>`;
}

/** Overview: every instructor as a dot, seats filled against drop-off. */
function instrScatterSVG(rows, w, h) {
  const pts = rows.filter((r) => r.fill != null && r.drop != null && r.dropN >= 2);
  const pad = { l: 38, r: 10, t: 10, b: 28 };
  const yMax = Math.max(0.3, Math.min(1, Math.ceil((Math.max(0, ...pts.map((r) => r.drop)) + 0.02) * 10) / 10));
  const sx = (v) => pad.l + Math.min(1.2, v) / 1.2 * (w - pad.l - pad.r);
  const sy = (v) => h - pad.b - (Math.min(v, yMax) / yMax) * (h - pad.t - pad.b);
  const maxE = Math.max(1, ...pts.map((r) => r.enrolled));
  const grid = [0, yMax / 2, yMax].map((v) => `<g class="fill-ytick"><line x1="${pad.l}" x2="${w - pad.r}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/><text x="${pad.l - 6}" y="${(sy(v) + 3.5).toFixed(1)}">${Math.round(v * 100)}%</text></g>`).join("");
  const xt = [0, 0.5, 1].map((v) => `<text class="fill-xtick" x="${sx(v).toFixed(1)}" y="${h - 8}">${Math.round(v * 100)}%</text>`).join("");
  return `<svg class="fill-chart instr-scatter" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Seats filled against drop-off, one dot per instructor">
    ${grid}<line class="instr-cap" x1="${sx(1).toFixed(1)}" x2="${sx(1).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/>
    ${pts.map((r) => `<circle data-instr="${esc(r.name)}" cx="${sx(r.fill).toFixed(1)}" cy="${sy(r.drop).toFixed(1)}" r="${(2 + Math.sqrt(r.enrolled / maxE) * 7).toFixed(1)}"${r.name === labInstrSelection ? ' class="on"' : ""}><title>${esc(r.name)} · ${Math.round(r.fill * 100)}% filled · ${(r.drop * 100).toFixed(1)}% drop-off</title></circle>`).join("")}
    ${xt}
  </svg>`;
}

function instrOverviewHTML(rows, access) {
  const withDrop = rows.filter((r) => r.drop != null && r.dropN >= 2).map((r) => r.drop).sort((a, b) => a - b);
  const mid = withDrop.length ? withDrop[Math.floor(withDrop.length / 2)] : null;
  const days = rows.filter((r) => r.fillDay != null).map((r) => r.fillDay).sort((a, b) => a - b);
  const w = labChartWidth($("#community-enrollment-root .instr-detail"));
  return `
    <div class="dc-detail-bar"><b>${esc(state.dailyDept === "all" ? "All departments" : state.dailyDept)}</b></div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Seats filled vs drop-off</b><span>dot size: enrollments</span></div>
      ${access ? instrScatterSVG(rows, w, Math.round(w * 0.62)) : `<div class="instr-scatter-lock">${labLockHTML("instructors")}</div>`}
      <p class="dc-detail-note">One dot per instructor with drop-off data for at least 2 offerings. Right of the line: courses over capacity on average.</p>
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv">
        <div><dt>Instructors</dt><dd>${labNumber(rows.length)}</dd></div>
        <div><dt>Median drop-off</dt><dd>${mid == null ? "—" : `${(mid * 100).toFixed(1)}%`}</dd></div>
        <div><dt>Median fill day</dt><dd>${days.length ? `Day ${Math.round(days[Math.floor(days.length / 2)])}` : "—"}</dd></div>
      </dl>
      <p class="dc-detail-note">${esc(termLabel(instructorLab.terms[0]))} to ${esc(termLabel(instructorLab.terms.at(-1)))}. Drop-off depends on the course as much as the teacher; compare instructors within the same courses.</p>
    </section>`;
}

function instrTermChartSVG(r, w, h) {
  const terms = instructorLab.terms;
  const byIndex = new Map(r.perTerm.map(([i, e, d]) => [i, { e, d }]));
  const pad = { l: 34, r: 34, t: 10, b: 24 };
  const max = Math.max(1, ...r.perTerm.map(([, e]) => e));
  const dMax = Math.max(0.2, ...r.perTerm.map(([, , d]) => d || 0));
  const bw = (w - pad.l - pad.r) / terms.length;
  const y = (v) => h - pad.b - (v / max) * (h - pad.t - pad.b);
  const yd = (v) => h - pad.b - (v / dMax) * (h - pad.t - pad.b);
  const bars = terms.map((_, i) => {
    const cell = byIndex.get(i);
    if (!cell) return "";
    return `<rect class="instr-bar" x="${(pad.l + i * bw + 2).toFixed(1)}" y="${y(cell.e).toFixed(1)}" width="${Math.max(2, bw - 4).toFixed(1)}" height="${(h - pad.b - y(cell.e)).toFixed(1)}" rx="2"><title>${esc(termLabel(terms[i]))}: ${labNumber(cell.e)} enrolled${cell.d == null ? "" : `, ${(cell.d * 100).toFixed(1)}% drop-off`}</title></rect>`;
  }).join("");
  const line = terms.map((_, i) => byIndex.get(i)?.d).map((d, i) => (d == null ? null : [pad.l + i * bw + bw / 2, yd(d)])).filter(Boolean);
  const path = line.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const labels = terms.map((term, i) => (i % 2 === 0 || terms.length < 8 ? `<text class="fill-xtick" x="${(pad.l + i * bw + bw / 2).toFixed(1)}" y="${h - 8}">${esc(term.replace(/^20(\d\d)-(Spring|Fall)$/, (m, yy, s) => `${s[0]}${yy}`))}</text>` : "")).join("");
  return `<svg class="fill-chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Enrollment and drop-off by term">
    <g class="fill-ytick"><line x1="${pad.l}" x2="${w - pad.r}" y1="${y(0)}" y2="${y(0)}"/><text x="${pad.l - 6}" y="${(y(max) + 3.5).toFixed(1)}">${labNumber(max)}</text></g>
    <text class="instr-axis-r" x="${w - pad.r + 6}" y="${(yd(dMax) + 3.5).toFixed(1)}">${Math.round(dMax * 100)}%</text>
    ${bars}
    ${path ? `<path class="instr-drop-line" d="${path}"/>${line.map((p) => `<circle class="instr-drop-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6"/>`).join("")}` : ""}
    ${labels}
  </svg>`;
}

function instrDetailHTML(r) {
  const w = labChartWidth($("#community-enrollment-root .instr-detail"));
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-instr-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(r.depts.join(" · "))}</span>
      <h3>${esc(r.name)}</h3>
      <p>${labNumber(r.offerings)} course offerings over ${r.terms} term${r.terms === 1 ? "" : "s"}.</p>
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>By term</b>
        <div class="flow-legend"><span><i class="bar"></i>Enrolled</span><span><i class="drop"></i>Drop-off</span></div>
      </div>
      ${instrTermChartSVG(r, w, Math.round(w * 0.5))}
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv dc-kv-wide">
        <div><dt>Enrollments</dt><dd>${labNumber(r.enrolled)}</dd></div>
        <div><dt>Seats filled</dt><dd>${r.fill == null ? "—" : `${Math.round(r.fill * 100)}%`}</dd></div>
        <div><dt>Reached capacity</dt><dd>${r.capped ? `${r.full} of ${r.capped}` : "—"}</dd></div>
        <div><dt>Median fill day</dt><dd>${r.fillDay == null ? "—" : `Day ${Math.round(r.fillDay)}`}</dd></div>
        <div><dt>Drop-off</dt><dd>${r.drop == null ? "—" : `${(r.drop * 100).toFixed(1)}%`}</dd></div>
        <div><dt>Offerings measured</dt><dd>${labNumber(r.dropN)}</dd></div>
      </dl>
      <p class="dc-detail-note">Fill day counts days from when registration opened to the first snapshot at capacity. Drop-off is weighted by class size.</p>
    </section>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Most taught</b></div>
      <div class="slot-list">${r.codes.map(([code, count]) => `
        <button type="button" class="slot-item" data-instr-course="${esc(code)}"><span><span><b>${esc(code)}</b></span></span><span class="slot-item-num">${count} term${count === 1 ? "" : "s"}</span></button>`).join("")}</div>
    </section>
    <button class="dc-detail-open" type="button" data-instr-profile>Open full profile</button>`;
}

function renderLabInstructors() {
  const root = $("#community-enrollment-root .dc-instr");
  if (!root) return;
  const list = root.querySelector(".instr-list");
  const panel = root.querySelector(".instr-detail");
  if (!instructorLab) {
    list.innerHTML = `<div class="dc-detail-empty">Loading instructor history…</div>`;
    loadInstructorLab().then((data) => {
      if (data) renderLabInstructors();
      else list.innerHTML = `<div class="dc-detail-empty">Instructor history is not available.</div>`;
    });
    return;
  }
  const query = ($("#analysis-search")?.value || "").trim().toLowerCase();
  const dept = state.dailyDept;
  const inDept = instructorLab.rows.filter((r) => dept === "all" || r.depts.includes(dept));
  const rows = inDept.filter((r) => !query || r.hay.includes(query));
  const value = INSTR_SORT_VALUES[labInstrSort.key];
  const sign = labInstrSort.dir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    const x = value(a);
    const y = value(b);
    const order = typeof x === "string" ? x.localeCompare(y) : x === y ? 0 : x > y ? 1 : -1;
    return order * sign || b.enrolled - a.enrolled;
  });
  root.querySelectorAll("[data-instr-sort]").forEach((button) => {
    const on = button.dataset.instrSort === labInstrSort.key;
    button.classList.toggle("is-sorted", on);
    button.dataset.dir = on ? labInstrSort.dir : "";
    button.closest("[role=columnheader]")?.setAttribute("aria-sort", on ? (labInstrSort.dir === "asc" ? "ascending" : "descending") : "none");
  });
  const access = labHasAccess();
  const visible = rows.slice(0, access ? 100 : LAB_FREE_ROWS);
  const teaser = access ? [] : rows.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 5);
  labInstrRows.clear();
  visible.forEach((r) => labInstrRows.set(r.name, r));
  if (labInstrSelection && !labInstrRows.has(labInstrSelection)) labInstrSelection = "";
  list.innerHTML = (visible.map(instrRowHTML).join("") || `<div class="notice info">No instructors match.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map(instrRowHTML).join("")}</div>${labLockHTML("instructors")}` : "");
  const count = root.querySelector("[data-instr-count]");
  if (count) count.textContent = rows.length > visible.length ? `${visible.length} of ${rows.length.toLocaleString("en-US")}` : `${rows.length.toLocaleString("en-US")}`;
  const selected = labInstrSelection ? labInstrRows.get(labInstrSelection) : null;
  panel.innerHTML = `<div class="dc-detail-inner">${selected ? instrDetailHTML(selected) : instrOverviewHTML(inDept, access)}</div>`;
}

function selectLabInstructor(key) {
  if (!labInstrRows.has(key) && key !== labInstrSelection) return;
  labInstrSelection = labInstrSelection === key ? "" : key;
  renderLabInstructors();
  const panel = $("#community-enrollment-root .instr-detail");
  if (panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindLabInstructors(root) {
  root.addEventListener("click", (event) => {
    const sort = event.target.closest("[data-instr-sort]");
    if (sort) {
      const key = sort.dataset.instrSort;
      labInstrSort = labInstrSort.key === key ? { key, dir: labInstrSort.dir === "asc" ? "desc" : "asc" } : { key, dir: INSTR_SORT_DEFAULT[key] || "desc" };
      renderLabInstructors();
      return;
    }
    const row = event.target.closest(".instr-row");
    if (row && !row.closest(".dc-teaser")) {
      selectLabInstructor(row.dataset.key);
      return;
    }
    const dot = event.target.closest("circle[data-instr]");
    if (dot && labInstrRows.has(dot.dataset.instr)) {
      selectLabInstructor(dot.dataset.instr);
      return;
    }
    if (event.target.closest("[data-instr-overview]")) selectLabInstructor(labInstrSelection);
    if (event.target.closest("[data-instr-profile]") && labInstrSelection) openInstructor(labInstrSelection);
    const course = event.target.closest("[data-instr-course]");
    if (course) openCourse(course.dataset.instrCourse);
  });
  root.addEventListener("keydown", (event) => {
    const row = event.target.closest(".instr-row");
    if (!row) return;
    if (event.key === "Enter") openInstructor(row.dataset.key);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("instr-row")) {
        next.focus();
        selectLabInstructor(next.dataset.key);
      }
    }
  });
}

/* ============================================================
 * Lab · Drop-off factors: which course traits go with higher drop-off, pooled over past terms
 * (data/drop-factors.json, built by build-drop-factors.mjs). Associations, not causes.
 * ============================================================ */
let dropFactors = null;
let dropFactorsPromise = null;
const FACTOR_MIN_GROUP = 20;
const FACTOR_FREE = 2;
const FACTOR_INFO = {
  time: { label: "Start time", order: ["Before 10am", "10am–noon", "Noon–2pm", "2–4pm", "4–6pm", "6pm or later", "No set time"] },
  days: { label: "Meetings per week", order: ["1 day a week", "2 days a week", "3+ days a week", "No set days"] },
  level: { label: "Course level", order: ["1000s", "2000s", "3000s", "4000s", "5000+", "Other"] },
  points: { label: "Credits", order: ["0 points", "1–2.5 points", "3 points", "4 points", "5+ points"] },
  size: { label: "Class size", order: ["Up to 20 seats", "21–40", "41–80", "81–150", "Over 150"] },
  type: { label: "Section type", order: ["Lecture", "Seminar", "Language", "Lab", "Discussion", "Recitation", "Other"] },
  culpa: { label: "CULPA rating", order: ["Below 3", "3–3.9", "4–4.4", "4.5 and up", "No CULPA rating"] },
};

function loadDropFactors() {
  if (dropFactors) return Promise.resolve(dropFactors);
  dropFactorsPromise ||= fetch("data/drop-factors.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => (dropFactors = data))
    .catch(() => null);
  return dropFactorsPromise;
}

/** Share of the variation in drop-off that a grouping accounts for, adjusted for its number of groups. */
function factorEffect(n, k, ssb, sst) {
  if (!sst || n <= k) return 0;
  return Math.max(0, 1 - (1 - ssb / sst) * ((n - 1) / (n - k)));
}

function factorSummary(key, groups) {
  // CULPA compares rated offerings only; it is left out when too few can be matched to a rating.
  const entries = Object.entries(groups).filter(([name]) => key !== "culpa" || name !== "No CULPA rating");
  const tooFew = key === "culpa" && entries.reduce((sum, [, g]) => sum + g[0], 0) < 200;
  const n = entries.reduce((sum, [, g]) => sum + g[0], 0);
  const total = entries.reduce((sum, [, g]) => sum + g[1], 0);
  const sumSq = entries.reduce((sum, [, g]) => sum + g[2], 0);
  const mean = n ? total / n : 0;
  const ssb = entries.reduce((sum, [, g]) => sum + g[0] * (g[1] / g[0] - mean) ** 2, 0);
  const sst = sumSq - n * mean * mean;
  const order = FACTOR_INFO[key]?.order || [];
  const rows = entries.map(([name, [count, sum, sq]]) => {
    const m = sum / count;
    const sd = Math.sqrt(Math.max(0, sq / count - m * m));
    return { name, n: count, mean: m, ci: count > 1 ? (1.96 * sd) / Math.sqrt(count) : 0 };
  }).sort((a, b) => (order.indexOf(a.name) + 1 || 99) - (order.indexOf(b.name) + 1 || 99));
  const shown = tooFew ? [] : rows.filter((row) => row.n >= FACTOR_MIN_GROUP);
  const ranked = [...shown].sort((a, b) => b.mean - a.mean);
  return { key, label: FACTOR_INFO[key]?.label || key, n, mean, effect: factorEffect(n, entries.length, ssb, sst), rows, shown, high: ranked[0], low: ranked.at(-1) };
}

function factorCardHTML(f, overall, max) {
  const x = (v) => `${Math.min(100, (v / max) * 100).toFixed(1)}%`;
  const hidden = f.rows.length - f.shown.length;
  const body = f.shown.length < 2
    ? `<p class="dc-detail-note">Not enough data: only ${labNumber(f.n)} offering${f.n === 1 ? "" : "s"} can be matched to an instructor rating with at least 3 CULPA reviews.</p>`
    : `<div class="factor-rows">${f.shown.map((row) => `
        <div class="factor-row">
          <span title="${esc(row.name)}">${esc(row.name)}</span>
          <i class="factor-track"><b style="width:${x(row.mean)}"></b><s style="left:${x(Math.max(0, row.mean - row.ci))};width:calc(${x(Math.min(max, row.mean + row.ci))} - ${x(Math.max(0, row.mean - row.ci))})"></s><u style="left:${x(overall)}"></u></i>
          <em>${(row.mean * 100).toFixed(1)}%</em>
          <small>${labNumber(row.n)}</small>
        </div>`).join("")}</div>
      ${hidden ? `<p class="dc-detail-note">${hidden} group${hidden === 1 ? "" : "s"} with fewer than ${FACTOR_MIN_GROUP} offerings not shown.</p>` : ""}`;
  return `<section class="factor-card">
    <div class="factor-card-head"><b>${esc(f.label)}</b><span>${f.shown.length < 2 ? "—" : `${(f.effect * 100).toFixed(1)}% of variation`}</span></div>
    ${body}
  </section>`;
}

function renderLabFactors() {
  const root = $("#community-enrollment-root .dc-factors");
  if (!root) return;
  if (!dropFactors) {
    root.innerHTML = `<div class="dc-detail-empty">Loading drop-off history…</div>`;
    loadDropFactors().then((data) => {
      if (data) renderLabFactors();
      else root.innerHTML = `<div class="dc-detail-empty">Drop-off history is not available.</div>`;
    });
    return;
  }
  const dept = state.dailyDept;
  const scope = dept !== "all" && dropFactors.depts[dept] ? dropFactors.depts[dept] : dropFactors.all;
  const fallback = dept !== "all" && !dropFactors.depts[dept];
  const overall = Object.values(scope.terms).reduce((s, t) => s + t[1], 0) / (scope.n || 1);
  const summaries = Object.entries(scope.factors).map(([key, groups]) => factorSummary(key, groups));
  const [n, k, ssb, sst] = scope.instructor;
  const instructor = { key: "instructor", label: "Instructor", effect: factorEffect(n, k, ssb, sst), groups: k };
  const usable = summaries.filter((f) => f.shown.length >= 2);
  const ranking = [...usable, instructor].sort((a, b) => b.effect - a.effect);
  const top = Math.max(...ranking.map((f) => f.effect), 0.01);
  const max = Math.max(0.05, ...usable.flatMap((f) => f.shown.map((r) => r.mean + r.ci))) * 1.05;
  const access = labHasAccess();
  // Traits with too little data get one line under the cards instead of an empty card of their own.
  const cards = [...usable].sort((a, b) => b.effect - a.effect);
  const leftOut = summaries.filter((f) => f.shown.length < 2);
  const termRows = Object.entries(scope.terms).sort(([a], [b]) => dropFactors.terms.indexOf(a) - dropFactors.terms.indexOf(b));
  const termMax = Math.max(...termRows.map(([, [c, s]]) => s / c), 0.01);
  const first = dropFactors.terms[0];
  const last = dropFactors.terms.at(-1);

  root.innerHTML = `
    <div class="heat-insights factor-insights">
      <div class="heat-insight"><span>Average drop-off</span><b>${(overall * 100).toFixed(1)}%</b><small>${labNumber(scope.n)} course offerings, ${esc(termLabel(first))} to ${esc(termLabel(last))}${fallback ? ` · ${esc(dept)} has too few, showing all departments` : dept !== "all" ? ` · ${esc(dept)}` : ""}</small></div>
      ${ranking[0] && ranking[0].effect >= 0.02
        ? `<div class="heat-insight"><span>Strongest link</span><b>${esc(ranking[0].label)}</b><small>accounts for ${(ranking[0].effect * 100).toFixed(1)}% of the variation in drop-off</small></div>`
        : `<div class="heat-insight"><span>Strongest link</span><b>No clear link</b><small>No single trait accounts for more than ${((ranking[0]?.effect || 0) * 100).toFixed(1)}% of the variation here.</small></div>`}
      <div class="heat-insight"><span>Read with care</span><b>Related, not causes</b><small>Factors overlap: large lectures are also 3-point, mid-level courses. Each bar compares averages one trait at a time.</small></div>
    </div>
    <div class="factor-layout">
      <section class="factor-rank">
        <div class="dc-block-head"><b>Which traits go with drop-off</b><span>Variation explained</span></div>
        ${ranking.map((f, i) => `<div class="factor-rank-row${!access && i >= 3 ? " is-locked" : ""}">
          <span>${esc(f.label)}</span>
          <i><b style="width:${((f.effect / top) * 100).toFixed(1)}%"></b></i>
          <em>${(f.effect * 100).toFixed(1)}%</em>
          <small>${f.key === "instructor" ? `${labNumber(f.groups)} instructors` : f.high && f.low ? `${esc(f.high.name)} ${(f.high.mean * 100).toFixed(0)}% · ${esc(f.low.name)} ${(f.low.mean * 100).toFixed(0)}%` : ""}</small>
        </div>`).join("")}
        <p class="dc-detail-note">Share of the differences in drop-off between offerings that each trait accounts for on its own, adjusted for how many groups it has. Instructor is high partly because each instructor teaches only a few courses.</p>
        <div class="dc-block-head factor-terms-head"><b>By term</b></div>
        <div class="factor-terms${access ? "" : " is-locked"}">${termRows.map(([term, [c, s]]) => `<div title="${esc(termLabel(term))}: ${(s / c * 100).toFixed(1)}% over ${labNumber(c)} offerings"><i style="height:${((s / c / termMax) * 100).toFixed(1)}%"></i><span>${esc(term.replace(/^20(\d\d)-(Spring|Fall)$/, (m, y, season) => `${season[0]}${y}`))}</span></div>`).join("")}</div>
      </section>
      <div class="factor-cards">
        ${cards.map((f, i) => `<div class="${!access && i >= FACTOR_FREE ? "is-locked" : ""}">${factorCardHTML(f, overall, max)}</div>`).join("")}
        ${access ? "" : `<div class="factor-lock">${labLockHTML("factors")}</div>`}
        ${leftOut.length ? `<p class="factor-left-out">${leftOut.map((f) => `<b>${esc(f.label)}</b> is left out: ${f.key === "culpa" ? `only ${labNumber(f.n)} offering${f.n === 1 ? "" : "s"} can be matched to an instructor rating with at least 3 CULPA reviews.` : "too few offerings in each group."}`).join(" ")}</p>` : ""}
      </div>
    </div>
    <p class="factor-foot">Drop-off is the fall from peak enrollment in the first two weeks of classes to the last snapshot before the drop deadline, for offerings with at least ${dropFactors.minBase} students. Bars show the average; the grey band is a 95% range for that average; the tick marks the overall average.</p>`;
}

/* ============================================================
 * Lab · Time slots: fill rate, share full and drop-off by weekday × start hour.
 * ============================================================ */
let labSlotMetric = "fill";
let labSlotSelection = "";
const SLOT_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const SLOT_COLS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat–Sun"]];
const SLOT_MIN_N = 4;
const SLOT_FREE_ROWS = 3;
const SLOT_METRICS = {
  fill: { label: "Seats filled", tone: [37, 99, 235] },
  full: { label: "Sections full", tone: [17, 24, 39] },
  drop: { label: "Drop-off", tone: [220, 38, 38] },
  count: { label: "Sections", tone: [100, 116, 139] },
};

function slotHourLabel(hour) {
  const h = hour % 12 || 12;
  return `${h}${hour < 12 ? "am" : "pm"}`;
}

/** Group the term's sections into weekday × start-hour cells. */
function slotCells() {
  const cells = new Map();
  const add = (key, item) => {
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  };
  const all = [];
  getLabSections().forEach((c) => {
    if (state.dailyDept !== "all" && c.code.split(/\s+/)[0].toUpperCase() !== state.dailyDept) return;
    const s = c.section || {};
    if (s.start == null || !s.days?.length || (c.capacityTotal || 0) < 5) return;
    const hour = Math.max(8, Math.min(20, Math.floor(s.start / 60)));
    const an = enrollAnalysis(c);
    const item = {
      c,
      hour,
      fill: Math.min(1.5, c.enrolledTotal / c.capacityTotal),
      full: c.enrolledTotal >= c.capacityTotal,
      drop: an && an.hasPostStart && !an.ended && !an.lowSample ? an.rate : null,
    };
    all.push(item);
    const cols = new Set(s.days.map((d) => (d >= 6 ? 6 : d)));
    cols.forEach((col) => add(`${col}|${hour}`, item));
  });
  return { cells, all };
}

function slotStats(items) {
  const enrolled = items.reduce((sum, x) => sum + x.c.enrolledTotal, 0);
  const capacity = items.reduce((sum, x) => sum + x.c.capacityTotal, 0);
  const drops = items.filter((x) => x.drop != null);
  return {
    n: items.length,
    fill: capacity ? enrolled / capacity : null,
    full: items.length ? items.filter((x) => x.full).length / items.length : null,
    drop: drops.length >= SLOT_MIN_N ? drops.reduce((sum, x) => sum + x.drop, 0) / drops.length : null,
    dropN: drops.length,
    count: items.length,
  };
}

function slotFormat(metric, value) {
  if (value == null) return "—";
  if (metric === "count") return labNumber(value);
  return `${Math.round(value * 100)}%`;
}

function slotInsightsHTML(all) {
  const early = all.filter((x) => x.hour < 10);
  const rest = all.filter((x) => x.hour >= 10);
  const e = slotStats(early);
  const r = slotStats(rest);
  const line = (metric, label) => (e[metric] == null || r[metric] == null ? "" : `<small>${label}: <b>${slotFormat(metric, e[metric])}</b> before 10am vs <b>${slotFormat(metric, r[metric])}</b> later</small>`);
  return { e, r, html: `
    <div class="heat-insight"><span>Classes before 10am</span><b>${labNumber(early.length)} sections</b>${line("fill", "Seats filled")}${line("drop", "Drop-off") || `<small>Drop-off appears once classes have started.</small>`}</div>` };
}

function slotDetailHTML(cells, all) {
  const [col, hour] = labSlotSelection.split("|").map(Number);
  const items = cells.get(labSlotSelection) || [];
  const s = slotStats(items);
  const colName = SLOT_COLS.find(([key]) => key === col)?.[1] || "";
  const top = [...items].sort((a, b) => b.c.enrolledTotal - a.c.enrolledTotal).slice(0, 8);
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-slot-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(termLabel(state.term))}${state.dailyDept !== "all" ? ` · ${esc(state.dailyDept)}` : ""}</span>
      <h3>${esc(colName)} · ${esc(slotHourLabel(hour))}–${esc(slotHourLabel(hour + 1))}</h3>
      <p>${labNumber(s.n)} section${s.n === 1 ? "" : "s"} start in this hour.</p>
    </div>
    <section class="dc-detail-block">
      <dl class="dc-kv dc-kv-wide">
        <div><dt>Seats filled</dt><dd>${slotFormat("fill", s.fill)}</dd></div>
        <div><dt>Sections full</dt><dd>${slotFormat("full", s.full)}</dd></div>
        <div><dt>Drop-off</dt><dd>${slotFormat("drop", s.drop)}</dd></div>
      </dl>
      <p class="dc-detail-note">Compared with ${slotFormat("fill", slotStats(all).fill)} seats filled across all time slots.</p>
    </section>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Largest sections</b></div>
      <div class="slot-list">${top.map(({ c, full }) => `
        <button type="button" class="slot-item" data-slot-open="${esc(c.code)}" data-slot-section="${esc(c.section?.classId || "")}">
          <span><span><b>${esc(c.code)}</b> <em>§${esc(sectionLabel(c.section))}</em></span><small>${esc(c.title)}</small></span>
          <span class="slot-item-num${full ? " full" : ""}">${labNumber(c.enrolledTotal)} / ${labNumber(c.capacityTotal)}</span>
        </button>`).join("") || `<p class="dc-detail-note">No sections.</p>`}</div>
    </section>`;
}

function slotOverviewHTML(all, early) {
  const s = slotStats(all);
  return `
    <div class="dc-detail-bar"><b>${esc(state.dailyDept === "all" ? "All departments" : state.dailyDept)}</b></div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>By start hour</b><span>${esc(SLOT_METRICS[labSlotMetric].label)}</span></div>
      ${slotHourBarsHTML(all)}
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv">
        <div><dt>Sections</dt><dd>${labNumber(s.n)}</dd></div>
        <div><dt>Seats filled</dt><dd>${slotFormat("fill", s.fill)}</dd></div>
        <div><dt>Drop-off</dt><dd>${slotFormat("drop", s.drop)}</dd></div>
      </dl>
      <p class="dc-detail-note">Each section counts once per meeting day, by the hour it starts. Cells with fewer than ${SLOT_MIN_N} sections are left blank. These are associations, not causes: early slots also differ in level and department.</p>
    </section>`;
}

/** One bar per start hour for the chosen measure, all weekdays together. */
function slotHourBarsHTML(all) {
  const metric = labSlotMetric;
  const rows = SLOT_HOURS.map((hour) => ({ hour, s: slotStats(all.filter((x) => x.hour === hour)) }));
  const values = rows.map(({ s }) => s[metric]).filter((v) => v != null);
  const max = Math.max(...values, metric === "count" ? 1 : 0.01);
  const access = labHasAccess();
  return `<div class="slot-bars">${rows.map(({ hour, s }, index) => {
    const v = s[metric];
    return `<div class="slot-bar${v == null || s.n < SLOT_MIN_N ? " empty" : ""}${!access && index >= SLOT_FREE_ROWS ? " is-locked" : ""}"><span>${esc(slotHourLabel(hour))}</span><i><b style="width:${v == null ? 0 : Math.round((v / max) * 100)}%" data-metric="${metric}"></b></i><em>${s.n < SLOT_MIN_N ? "—" : slotFormat(metric, v)}</em></div>`;
  }).join("")}</div>`;
}

function renderLabSlots() {
  const root = $("#community-enrollment-root .dc-slots");
  if (!root) return;
  const { cells, all } = slotCells();
  const metric = labSlotMetric;
  root.querySelectorAll("[data-slot-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.slotMetric === metric)));
  const stats = new Map([...cells].map(([key, items]) => [key, slotStats(items)]));
  // Colour range from the 5th to the 95th percentile, so one thin outlier cell does not wash out the rest.
  const values = [...stats.values()].filter((s) => s.n >= SLOT_MIN_N).map((s) => s[metric]).filter((v) => v != null).sort((a, b) => a - b);
  const pick = (q) => (values.length ? values[Math.min(values.length - 1, Math.max(0, Math.round(q * (values.length - 1))))] : 0);
  const lo = metric === "count" ? 0 : pick(0.05);
  const hi = Math.max(pick(0.95), lo + 0.01);
  const [r, g, b] = SLOT_METRICS[metric].tone;
  const color = (v) => {
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1)));
    const mix = (x) => Math.round(246 + (x - 246) * (0.08 + 0.92 * t));
    return { bg: `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`, ink: t > 0.55 ? "#fff" : "#111827" };
  };
  const access = labHasAccess();
  const insight = slotInsightsHTML(all);
  root.querySelector(".slot-insights").innerHTML = insight.html + slotRankHTML(stats, metric);
  const grid = root.querySelector(".slot-grid");
  grid.innerHTML = `<span class="slot-corner"></span>${SLOT_COLS.map(([, name]) => `<span class="slot-col">${esc(name)}</span>`).join("")}`
    + SLOT_HOURS.map((hour, row) => {
      const locked = !access && row >= SLOT_FREE_ROWS;
      return `<span class="slot-row${locked ? " is-locked" : ""}">${esc(slotHourLabel(hour))}</span>` + SLOT_COLS.map(([col]) => {
        const key = `${col}|${hour}`;
        const s = stats.get(key);
        if (!s || s.n < SLOT_MIN_N || s[metric] == null) return `<span class="slot-cell empty${locked ? " is-locked" : ""}" title="${s ? `${s.n} section${s.n === 1 ? "" : "s"}` : "No sections"}"></span>`;
        const { bg, ink } = color(s[metric]);
        return `<button type="button" class="slot-cell${key === labSlotSelection ? " is-selected" : ""}${locked ? " is-locked" : ""}" data-slot="${key}" style="background:${bg};color:${ink}" ${locked ? "tabindex=\"-1\" aria-hidden=\"true\"" : ""}>
          <b>${slotFormat(metric, s[metric])}</b><small>${labNumber(s.n)}</small></button>`;
      }).join("");
    }).join("");
  root.querySelector(".slot-legend").innerHTML = `<span>${slotFormat(metric, lo)}</span><i style="background:linear-gradient(90deg, ${color(lo).bg}, ${color(hi).bg})"></i><span>${slotFormat(metric, hi)}</span><em>Small number: sections</em>`;
  root.querySelector(".slot-lock").innerHTML = access ? "" : labLockHTML("slots");
  root.classList.toggle("is-locked", !access);
  if (labSlotSelection && (!cells.has(labSlotSelection) || (!access && SLOT_HOURS.indexOf(Number(labSlotSelection.split("|")[1])) >= SLOT_FREE_ROWS))) labSlotSelection = "";
  root.querySelector(".dc-detail").innerHTML = `<div class="dc-detail-inner">${labSlotSelection ? slotDetailHTML(cells, all) : slotOverviewHTML(all)}</div>`;
}

function slotRankHTML(stats, metric) {
  // Highest / lowest only among slots with enough sections to mean something.
  const ranked = [...stats].filter(([, s]) => s.n >= 15 && s[metric] != null).sort((a, b) => b[1][metric] - a[1][metric]);
  const name = ([key]) => {
    const [col, hour] = key.split("|").map(Number);
    return `${SLOT_COLS.find(([k]) => k === col)?.[1]} ${slotHourLabel(hour)}`;
  };
  const card = (label, entry) => `<div class="heat-insight"><span>${label}</span>${entry ? `<b>${esc(name(entry))}</b><small>${esc(SLOT_METRICS[metric].label)} ${slotFormat(metric, entry[1][metric])} · ${labNumber(entry[1].n)} sections</small>` : "<b>—</b>"}</div>`;
  return card(metric === "drop" ? "Most drop-off" : "Highest", ranked[0]) + card(metric === "drop" ? "Least drop-off" : "Lowest", ranked.at(-1));
}

function bindLabSlots(root) {
  root.addEventListener("click", (event) => {
    const metric = event.target.closest("[data-slot-metric]");
    if (metric) {
      labSlotMetric = metric.dataset.slotMetric;
      renderLabSlots();
      return;
    }
    const cell = event.target.closest(".slot-cell[data-slot]");
    if (cell && !cell.classList.contains("is-locked")) {
      labSlotSelection = labSlotSelection === cell.dataset.slot ? "" : cell.dataset.slot;
      renderLabSlots();
      if (labSlotSelection && window.matchMedia("(max-width: 980px)").matches) root.querySelector(".dc-detail")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (event.target.closest("[data-slot-overview]")) {
      labSlotSelection = "";
      renderLabSlots();
      return;
    }
    const open = event.target.closest("[data-slot-open]");
    if (open) openCourse(open.dataset.slotOpen, open.dataset.slotSection || "");
  });
}

/* ============================================================
 * Lab · Heatmap: adds and drops per department per day, from the term's daily history.
 * ============================================================ */
let labHeatMetric = "added";
let labHeatScale = "count";
const HEAT_ROW = 18;
const HEAT_FREE_DEPTS = 3;
const HEAT_COLORS = { added: [232, 112, 47], dropped: [215, 48, 66] };
let labHeatState = null;

function heatValue(entry, metric) {
  if (!entry) return 0;
  if (metric === "net") return (entry.added || 0) - (entry.dropped || 0);
  return entry[metric] || 0;
}

/** Rows of the heatmap: All first, the selected department next, then departments by activity. */
function heatRows(history, metric, scale) {
  const days = history.days || [];
  const depts = new Set();
  days.forEach((day) => Object.keys(day.depts || {}).forEach((dept) => depts.add(dept)));
  const toRow = (key, pick) => {
    const values = days.map((day) => {
      const entry = pick(day);
      const raw = heatValue(entry, metric);
      if (scale === "count") return raw;
      const enrolled = entry?.totalEnrolled || 0;
      return enrolled >= 50 ? (raw / enrolled) * 100 : 0;
    });
    const total = days.reduce((sum, day) => sum + heatValue(pick(day), metric), 0);
    const enrolled = pick(days.at(-1))?.totalEnrolled || 0;
    return { key, values, total, enrolled };
  };
  const all = toRow("ALL", (day) => day);
  const rows = [...depts].map((dept) => toRow(dept, (day) => day.depts?.[dept]))
    .filter((row) => row.enrolled >= (scale === "count" ? 1 : 50));
  rows.sort((a, b) => (scale === "count" ? Math.abs(b.total) - Math.abs(a.total) : Math.abs(b.total) / (b.enrolled || 1) - Math.abs(a.total) / (a.enrolled || 1)));
  const pinned = state.dailyDept !== "all" ? rows.findIndex((row) => row.key === state.dailyDept) : -1;
  if (pinned > 0) rows.unshift(...rows.splice(pinned, 1));
  return [all, ...rows];
}

/** Robust top of a value list: the 98th percentile of non-zero magnitudes. */
function heatTop(values) {
  const list = values.map(Math.abs).filter((v) => v > 0).sort((a, b) => a - b);
  if (!list.length) return 1;
  return list[Math.min(list.length - 1, Math.floor(list.length * 0.98))] || list.at(-1);
}

/** Registration waves, the post-start drop wave and the department where drops gather most. */
function heatInsights(history, opening) {
  const days = history.days || [];
  const start = opening ? days.findIndex((day) => day.date >= opening) : 0;
  const adds = days.map((day) => day.added || 0);
  const peaks = [];
  [...adds.keys()].filter((i) => i >= Math.max(0, start)).sort((a, b) => adds[b] - adds[a]).forEach((i) => {
    if (peaks.length < 3 && adds[i] > 0 && peaks.every((p) => Math.abs(p - i) >= 2)) peaks.push(i);
  });
  peaks.sort((a, b) => a - b);
  const classes = history.classesStart;
  const deadline = history.dropDeadline;
  const after = days.filter((day) => classes && day.date >= classes && (!deadline || day.date <= deadline));
  const dropsAfter = after.reduce((sum, day) => sum + (day.dropped || 0), 0);
  const dropsAll = days.filter((day) => !opening || day.date >= opening).reduce((sum, day) => sum + (day.dropped || 0), 0);
  const dropPeak = after.reduce((best, day) => (!best || day.dropped > best.dropped ? day : best), null);
  const deptDrops = new Map();
  days.forEach((day) => {
    if (opening && day.date < opening) return;
    Object.entries(day.depts || {}).forEach(([dept, entry]) => deptDrops.set(dept, (deptDrops.get(dept) || 0) + (entry.dropped || 0)));
  });
  const last = days.at(-1)?.depts || {};
  const rated = [...deptDrops].map(([dept, drops]) => ({ dept, drops, enrolled: last[dept]?.totalEnrolled || 0 }))
    .filter((d) => d.enrolled >= 300)
    .map((d) => ({ ...d, rate: (d.drops / d.enrolled) * 100 }))
    .sort((a, b) => b.rate - a.rate);
  return {
    peaks: peaks.map((i) => ({ date: days[i].date, added: days[i].added })),
    classesStarted: Boolean(after.length),
    dropsAfter,
    dropShare: dropsAll ? Math.round((dropsAfter / dropsAll) * 100) : null,
    dropPeak,
    topDrop: rated[0] || null,
  };
}

function heatInsightsHTML(info) {
  const peaks = info.peaks.length
    ? info.peaks.map((p) => `<b>${esc(fillShortDate(p.date))}</b><small>+${labNumber(p.added)}</small>`).join("")
    : `<b>—</b>`;
  const wave = info.classesStarted
    ? `<b>${info.dropShare == null ? "—" : `${info.dropShare}%`}</b><small>of drops came after classes began${info.dropPeak ? `; most on ${esc(fillShortDate(info.dropPeak.date))} (−${labNumber(info.dropPeak.dropped)})` : ""}</small>`
    : `<b>Not yet</b><small>Classes have not started this term</small>`;
  const top = info.topDrop
    ? `<b>${esc(info.topDrop.dept)}</b><small>${info.topDrop.rate.toFixed(1)} drops per 100 enrolled (${labNumber(info.topDrop.drops)} drops)</small>`
    : `<b>—</b>`;
  return `
    <div class="heat-insight"><span>Busiest add days</span><div class="heat-peaks">${peaks}</div></div>
    <div class="heat-insight"><span>Drop wave</span>${wave}</div>
    <div class="heat-insight"><span>Most drops for its size</span>${top}</div>`;
}

function heatColor(value, top, metric) {
  if (!value) return "rgba(118, 118, 128, 0.07)";
  const t = Math.min(1, Math.sqrt(Math.abs(value) / top));
  const [r, g, b] = metric === "net" ? (value > 0 ? HEAT_COLORS.added : HEAT_COLORS.dropped) : HEAT_COLORS[metric];
  const mix = (c) => Math.round(246 + (c - 246) * (0.14 + 0.86 * t));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function renderLabHeat() {
  const root = $("#community-enrollment-root .dc-heat");
  if (!root) return;
  // The page's history file keeps one record per day in summary (the JSON build calls it days).
  const loaded = dailyHistoryForTerm();
  const history = loaded ? { ...loaded, days: loaded.summary || loaded.days || [] } : null;
  const body = root.querySelector(".heat-body");
  if (!history && !enrollHistoryCache.has(state.term)) {
    const term = state.term;
    body.innerHTML = `<div class="dc-detail-empty">Loading daily history…</div>`;
    loadEnrollHistory(term).then(() => {
      if (state.term === term && enrollHistoryCache.has(term) && $("#community-enrollment-root .dc-console")?.dataset.dcTab === "heat") renderLabHeat();
    });
    return;
  }
  if (!history?.days?.length) {
    body.innerHTML = `<div class="dc-detail-empty">Daily history for ${esc(termLabel(state.term))} is not available yet.</div>`;
    root.querySelector(".heat-insights").innerHTML = "";
    return;
  }
  if (!fillModel) loadFillModel().then((model) => model && renderLabHeat());
  const opening = fillModel?.terms?.[state.term]?.opening || history.registrationStart;
  root.querySelector(".heat-insights").innerHTML = heatInsightsHTML(heatInsights(history, opening));
  root.querySelectorAll("[data-heat-metric]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.heatMetric === labHeatMetric)));
  root.querySelectorAll("[data-heat-scale]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.heatScale === labHeatScale)));

  const days = history.days;
  const rows = heatRows(history, labHeatMetric, labHeatScale);
  const access = labHasAccess();
  const shown = access ? rows.length : Math.min(rows.length, 1 + HEAT_FREE_DEPTS);
  const locked = access ? 0 : Math.min(rows.length - shown, 6);
  const drawn = shown + locked;
  const topAll = heatTop(rows[0].values);
  const topDept = heatTop(rows.slice(1).flatMap((row) => row.values));

  const labelW = 64;
  const totalW = 64;
  const width = (body.clientWidth || 800) - 32;
  const cell = Math.max(3, (width - labelW - totalW - 4) / days.length);
  const plotW = Math.round(cell * days.length);
  const plotH = drawn * HEAT_ROW;
  const fmt = (v) => (labHeatScale === "count" ? labNumber(Math.round(v)) : v.toFixed(1));
  const sign = labHeatMetric === "dropped" ? "−" : "";
  const totalText = (row) => labHeatScale === "count"
    ? `${row.total > 0 && labHeatMetric === "net" ? "+" : row.total < 0 ? "−" : sign}${labNumber(Math.abs(row.total))}`
    : `${((Math.abs(row.total) / (row.enrolled || 1)) * 100).toFixed(1)}`;

  // Date axis: a label at the start of each week, plus term milestones.
  const stepDays = Math.max(7, Math.ceil(56 / cell / 7) * 7);
  const ticks = days.map((day, i) => (i % stepDays === 0 ? `<span style="left:${(i * cell).toFixed(1)}px">${esc(fillShortDate(day.date))}</span>` : "")).join("");
  const markIndex = (date) => (date ? days.findIndex((day) => day.date >= date) : -1);
  const marks = [[opening, "Opened"], [history.classesStart, "Classes"], [history.dropDeadline, "Drop deadline"]]
    .map(([date, label]) => [markIndex(date), label])
    .filter(([i]) => i > 0)
    .map(([i, label]) => `<i class="heat-mark${i > days.length * 0.85 ? " is-end" : ""}" style="left:${(i * cell).toFixed(1)}px"><em>${label}</em></i>`).join("");

  body.innerHTML = `
    <div class="heat-grid" style="--heat-label:${labelW}px; --heat-total:${totalW}px; --heat-plot:${plotW}px">
      <div class="heat-head"><span>Department</span><div class="heat-marks">${marks}</div><span>${labHeatScale === "count" ? "Total" : "Per 100"}</span></div>
      <div class="heat-labels">${rows.slice(0, drawn).map((row, i) => `<span class="${i === 0 ? "is-all" : ""}${row.key === state.dailyDept ? " is-pinned" : ""}" title="${esc(row.key)}">${esc(row.key === "ALL" ? "All" : row.key)}</span>`).join("")}</div>
      <div class="heat-plot"><canvas width="${plotW}" height="${plotH}"></canvas>${marks.replace(/<em>.*?<\/em>/g, "")}<div class="heat-tip" hidden></div></div>
      <div class="heat-totals">${rows.slice(0, drawn).map((row) => `<span>${totalText(row)}</span>`).join("")}</div>
      <div class="heat-axis">${ticks}</div>
      ${locked ? `<div class="heat-veil" style="top:${38 + shown * HEAT_ROW}px; height:${locked * HEAT_ROW}px"></div>` : ""}
    </div>
    ${locked ? labLockHTML("heat") : ""}`;

  const canvas = body.querySelector("canvas");
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(plotW * ratio);
  canvas.height = Math.round(plotH * ratio);
  canvas.style.width = `${plotW}px`;
  canvas.style.height = `${plotH}px`;
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  rows.slice(0, drawn).forEach((row, r) => {
    const top = r === 0 ? topAll : topDept;
    row.values.forEach((value, c) => {
      ctx.fillStyle = heatColor(value, top, labHeatMetric);
      const w = Math.max(1, cell - (cell > 5 ? 2 : 0));
      if (cell > 5 && ctx.roundRect) { ctx.beginPath(); ctx.roundRect(c * cell, r * HEAT_ROW + 2, w, HEAT_ROW - 4, 3); ctx.fill(); }
      else ctx.fillRect(c * cell, r * HEAT_ROW + 1, w, HEAT_ROW - 2);
    });
    if (r === 0) {
      ctx.fillStyle = "rgba(40, 36, 28, 0.08)";
      ctx.fillRect(0, HEAT_ROW - 0.5, plotW, 1);
    }
  });
  labHeatState = { rows, days, cell, shown, fmt };

  const legendTop = root.querySelector("[data-heat-legend-max]");
  if (legendTop) legendTop.textContent = `${labHeatMetric === "net" ? "±" : ""}${fmt(topDept)}${labHeatScale === "count" ? "" : " per 100"}`;
  root.querySelector(".heat-legend-ramp")?.setAttribute("data-metric", labHeatMetric);
}

function bindLabHeat(root) {
  root.addEventListener("click", (event) => {
    const metric = event.target.closest("[data-heat-metric]");
    const scale = event.target.closest("[data-heat-scale]");
    if (metric) labHeatMetric = metric.dataset.heatMetric;
    if (scale) labHeatScale = scale.dataset.heatScale;
    if (metric || scale) renderLabHeat();
  });
  root.addEventListener("mousemove", (event) => {
    const canvas = event.target.closest("canvas");
    const tip = root.querySelector(".heat-tip");
    if (!tip) return;
    if (!canvas || !labHeatState) {
      tip.hidden = true;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const { rows, days, cell, shown } = labHeatState;
    const r = Math.floor(y / HEAT_ROW);
    const c = Math.floor(x / cell);
    if (r < 0 || r >= shown || c < 0 || c >= days.length) {
      tip.hidden = true;
      return;
    }
    const row = rows[r];
    const day = days[c];
    const entry = row.key === "ALL" ? day : day.depts?.[row.key];
    tip.innerHTML = `<b>${esc(row.key === "ALL" ? "All departments" : row.key)} · ${esc(labDateLabel(day.date))}</b>
      <span class="add">+${labNumber(entry?.added || 0)} added</span><span class="drop">−${labNumber(entry?.dropped || 0)} dropped</span>
      <span>${labNumber(entry?.totalEnrolled || 0)} enrolled</span>`;
    tip.hidden = false;
    const left = Math.min(x + 12, rect.width - tip.offsetWidth - 4);
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${r * HEAT_ROW + HEAT_ROW + 4}px`;
  });
  root.addEventListener("mouseleave", () => {
    const tip = root.querySelector(".heat-tip");
    if (tip) tip.hidden = true;
  });
  if ("ResizeObserver" in window) {
    let lastWidth = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - lastWidth) < 8) return;
      const first = !lastWidth;
      lastWidth = width;
      if (!first && $("#community-enrollment-root .dc-console")?.dataset.dcTab === "heat") requestAnimationFrame(renderLabHeat);
    }).observe(root.querySelector(".heat-body"));
  }
}

/* ============================================================
 * Lab · Fill speed: how fast each section is filling compared with the same course in
 * past terms (data/fill-model.json, built by build-fill-model.mjs).
 * ============================================================ */
let fillModel = null;
let fillModelPromise = null;
let labFillSelection = "";
const labFillRows = new Map();
const FILL_RARE = 0.3;
const FILL_MIN_CAPACITY = 5;

function loadFillModel() {
  if (fillModel) return Promise.resolve(fillModel);
  fillModelPromise ||= fetch("data/fill-model.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((model) => (fillModel = model))
    .catch(() => null);
  return fillModelPromise;
}

const fillDayNumber = (date) => Math.round(Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) / 86400000);
function fillDateFromDay(day) {
  return new Date(day * 86400000).toISOString().slice(0, 10);
}
function fillShortDate(value) {
  return labDateLabel(value).replace(/, \d{4}$/, "");
}

/** Where the current term stands: its opening day, the latest data day and the day offset. */
function fillTermContext() {
  const info = fillModel?.terms?.[state.term];
  if (!info) return null;
  const history = dailyHistoryForTerm();
  const latest = history?.lastDataDate || history?.days?.at(-1)?.date
    || getLabSections().reduce((max, c) => (c.enrollLastDate && c.enrollLastDate > max ? c.enrollLastDate : max), "");
  if (!latest) return null;
  const today = fillDayNumber(latest) - fillDayNumber(info.opening);
  return {
    ...info,
    latest,
    today,
    classesOffset: info.classesStart ? fillDayNumber(info.classesStart) - fillDayNumber(info.opening) : null,
    deadlineOffset: info.dropDeadline ? fillDayNumber(info.dropDeadline) - fillDayNumber(info.opening) : null,
    model: fillModel.seasons?.[info.season] || null,
  };
}

/** Value of a grid curve (percent) at a day offset, linearly interpolated. */
function fillCurveAt(curve, offset) {
  const grid = fillModel.grid;
  if (offset <= grid[0]) return curve[0];
  for (let i = 1; i < grid.length; i += 1) {
    if (offset <= grid[i]) {
      const t = (offset - grid[i - 1]) / (grid[i] - grid[i - 1]);
      return curve[i - 1] + t * (curve[i] - curve[i - 1]);
    }
  }
  return curve.at(-1);
}

/** First day offset at which a curve (percent) reaches a level, or null. */
function fillCurveReach(curve, level) {
  const grid = fillModel.grid;
  if (curve[0] >= level) return 0;
  for (let i = 1; i < grid.length; i += 1) {
    if (curve[i] >= level) {
      const span = curve[i] - curve[i - 1] || 1;
      return grid[i - 1] + ((level - curve[i - 1]) / span) * (grid[i] - grid[i - 1]);
    }
  }
  return null;
}

/** Forecast for one section: status, fill ratio, history and an estimated fill date. */
function fillForecast(c, ctx) {
  const capacity = c.capacityTotal || 0;
  const ratio = capacity ? c.enrolledTotal / capacity : null;
  const entry = ctx.model?.courses?.[c.code] || null;
  const history = entry ? { n: entry[0], f: entry[1], day: entry[2], curve: entry.slice(3) } : null;
  const base = { ratio, history, eta: null, etaDay: null, pace: "", rank: 5 };
  if (!capacity || capacity < FILL_MIN_CAPACITY) return { ...base, status: "nocap", label: "No seat limit", rank: 6 };
  if (ratio >= 1) return { ...base, status: "full", label: "Full", rank: 0 };
  if (ctx.complete) return { ...base, status: "closed", label: "Did not fill", rank: 4 };
  if (!history) return { ...base, status: "new", label: "No history", rank: 5 };
  const pct = ratio * 100;
  const expected = fillCurveAt(history.curve, Math.max(0, ctx.today));
  const gap = pct - expected;
  const pace = gap > 10 ? "ahead" : gap < -10 ? "behind" : "even";
  if (history.f / history.n < FILL_RARE || history.day == null) {
    return { ...base, status: "rare", label: "Rarely fills", pace, rank: 3 };
  }
  let remaining;
  let basis = "history";
  if (ctx.today < history.day) {
    // Still before the usual fill day: read the section's position off the course's typical
    // curve and add the typical time left to fill.
    const reached = fillCurveReach(history.curve, pct);
    const position = reached == null ? history.day : Math.min(reached, history.day);
    remaining = Math.max(1, Math.round(history.day - position));
    // Temper it with the section's own pace this past week, when it has one.
    const velocity = fillVelocity(c);
    if (velocity > 0.05) {
      const byPace = (capacity - c.enrolledTotal) / velocity;
      remaining = Math.max(1, Math.round(Math.sqrt(remaining * byPace)));
      basis = "blend";
    }
  } else {
    // Past the usual fill day and still open: the section's own adds over the last week decide.
    const velocity = fillVelocity(c);
    if (velocity <= 0.05) return { ...base, status: "stalled", label: "Stalled", pace, rank: 2 };
    remaining = Math.max(1, Math.ceil((capacity - c.enrolledTotal) / velocity));
    basis = "pace";
  }
  const etaDay = ctx.today + remaining;
  if (ctx.deadlineOffset != null && etaDay > ctx.deadlineOffset) return { ...base, status: "rare", label: "Unlikely to fill", pace, rank: 3 };
  const eta = fillDateFromDay(fillDayNumber(ctx.opening) + etaDay);
  return { ...base, status: "eta", label: fillShortDate(eta), eta, etaDay, pace, remaining, basis, rank: 1 };
}

/** Average seats taken per day over the section's last 7 days of snapshots. */
function fillVelocity(c) {
  const series = c.series || [];
  const last = series.at(-1);
  if (!last) return 0;
  const cutoff = fillDayNumber(last[0]) - 7;
  const earlier = [...series].reverse().find(([date]) => fillDayNumber(date) <= cutoff) || series[0];
  const days = Math.max(1, fillDayNumber(last[0]) - fillDayNumber(earlier[0]));
  return (last[1] - earlier[1]) / days;
}

function fillConfidence(history) {
  if (!history) return "";
  return history.n >= 6 ? "high" : history.n >= 3 ? "medium" : "low";
}

function fillRowHTML(item) {
  const { c, f } = item;
  const key = labRowKey(c);
  const pct = f.ratio == null ? null : Math.round(f.ratio * 100);
  const width = pct == null ? 0 : Math.min(100, pct);
  const tone = f.status === "full" ? "full" : f.status === "eta" && f.remaining <= 7 ? "soon" : "";
  const usually = f.history
    ? f.history.f
      ? `<b>${f.history.day == null ? "—" : `Day ${f.history.day}`}</b><small>${f.history.f} of ${f.history.n} filled</small>`
      : `<b>Never</b><small>0 of ${f.history.n} filled</small>`
    : `<b>—</b><small>New course</small>`;
  const pace = f.pace ? `<span class="fill-pace ${f.pace}">${{ ahead: "Ahead", behind: "Behind", even: "On pace" }[f.pace]}</span>` : `<span class="fill-pace none">—</span>`;
  return `
    <div class="fill-row${key === labFillSelection ? " is-selected" : ""}" role="row" tabindex="0" data-key="${esc(key)}" aria-selected="${key === labFillSelection}">
      <div class="ar-main">
        <div class="ar-code">${esc(c.code)} <span>§${esc(sectionLabel(c.section))}</span></div>
        <div class="ar-title" title="${esc(c.title)}">${esc(c.title)}</div>
      </div>
      <div class="fill-now ${tone}"><span class="fill-bar"><i style="width:${width}%"></i></span><b>${pct == null ? "—" : `${pct}%`}</b><small>${labNumber(c.enrolledTotal)}${c.capacityTotal ? ` / ${labNumber(c.capacityTotal)}` : ""}</small></div>
      <div class="fill-usual">${usually}</div>
      <div class="fill-pace-cell">${pace}</div>
      <div class="fill-eta ${f.status} ${tone}">${f.status === "eta" ? `<b>${esc(f.label)}</b><small>in ~${f.remaining} day${f.remaining === 1 ? "" : "s"}</small>` : `<b>${esc(f.label)}</b>`}</div>
    </div>`;
}

/** Share of sections full by day since registration opened: past terms faint, this term bold. */
function fillDeptChartSVG(ctx, dept, w, h) {
  const series = ctx.model?.depts?.[dept] || {};
  const grid = fillModel.grid;
  const xMax = Math.max(28, Math.min(grid.at(-1), ctx.deadlineOffset || 112));
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const sx = (d) => pad.l + Math.sqrt(Math.max(0, d) / xMax) * (w - pad.l - pad.r);
  const past = Object.entries(series).filter(([term]) => term !== state.term && fillModel.terms[term]?.complete);
  const current = series[state.term] || null;
  const values = [...past.flatMap(([, list]) => list), ...(current || [])].filter((v) => v != null);
  const top = Math.max(10, Math.ceil(Math.max(0, ...values) / 10) * 10);
  const sy = (v) => h - pad.b - (v / top) * (h - pad.t - pad.b);
  const path = (list, limit = xMax) => list
    .map((v, i) => (v == null || grid[i] > limit ? null : [sx(grid[i]), sy(v)]))
    .filter(Boolean)
    .map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const ticksY = [0, top / 2, top].map((v) => `<g class="fill-ytick"><line x1="${pad.l}" x2="${w - pad.r}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/><text x="${pad.l - 8}" y="${(sy(v) + 3.5).toFixed(1)}">${Math.round(v)}%</text></g>`).join("");
  const ticksX = (w < 460 ? [0, 14, 28, 56, 84] : [0, 7, 14, 28, 56, 84]).filter((d) => d <= xMax).map((d) => `<text class="fill-xtick" x="${sx(d).toFixed(1)}" y="${h - 8}">${d ? `Day ${d}` : "Open"}</text>`).join("");
  const marker = (offset, label, cls) => (offset != null && offset >= 0 && offset <= xMax
    ? `<g class="fill-marker ${cls}"><line x1="${sx(offset).toFixed(1)}" x2="${sx(offset).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/><text x="${(sx(offset) + 4).toFixed(1)}" y="${pad.t + 10}">${label}</text></g>`
    : "");
  // This term: grid points up to today, then today's live value.
  let currentPath = "";
  let currentDot = "";
  if (current && !ctx.complete) {
    const pts = current.map((v, i) => (v == null || grid[i] > ctx.today ? null : [grid[i], v])).filter(Boolean);
    if (ctx.today >= 0) pts.push([Math.min(ctx.today, xMax), ctx.liveShare ?? pts.at(-1)?.[1] ?? 0]);
    currentPath = pts.map((p, i) => `${i ? "L" : "M"}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join(" ");
    const last = pts.at(-1);
    if (last) currentDot = `<circle class="fill-now-dot" cx="${sx(last[0]).toFixed(1)}" cy="${sy(last[1]).toFixed(1)}" r="3.5"/>`;
  } else if (current) {
    currentPath = path(current);
  }
  return `<svg class="fill-chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Share of sections full by day since registration opened">
    ${ticksY}
    ${marker(ctx.classesOffset, "Classes", "classes")}
    ${!ctx.complete ? marker(ctx.today, "Today", "today") : ""}
    ${past.map(([term]) => `<path class="fill-past" d="${path(series[term])}"><title>${esc(termLabel(term))}</title></path>`).join("")}
    ${currentPath ? `<path class="fill-current" d="${currentPath}"/>` : ""}
    ${currentDot}
    ${ticksX}
  </svg>`;
}

/** One course: its typical fill curve against this section today. */
function fillCourseChartSVG(item, ctx, w, h) {
  const { c, f } = item;
  const grid = fillModel.grid;
  const xMax = Math.max(28, Math.min(grid.at(-1), ctx.deadlineOffset || 112));
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const sx = (d) => pad.l + Math.sqrt(Math.max(0, d) / xMax) * (w - pad.l - pad.r);
  const pct = f.ratio == null ? 0 : f.ratio * 100;
  const top = Math.max(100, Math.ceil(Math.max(pct, ...(f.history?.curve || [0])) / 25) * 25);
  const sy = (v) => h - pad.b - (Math.min(v, top) / top) * (h - pad.t - pad.b);
  const ticksY = [0, 50, 100].map((v) => `<g class="fill-ytick${v === 100 ? " cap" : ""}"><line x1="${pad.l}" x2="${w - pad.r}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/><text x="${pad.l - 8}" y="${(sy(v) + 3.5).toFixed(1)}">${v}%</text></g>`).join("");
  const ticksX = (w < 460 ? [0, 14, 28, 56, 84] : [0, 7, 14, 28, 56, 84]).filter((d) => d <= xMax).map((d) => `<text class="fill-xtick" x="${sx(d).toFixed(1)}" y="${h - 8}">${d ? `Day ${d}` : "Open"}</text>`).join("");
  const typical = f.history
    ? f.history.curve.map((v, i) => (grid[i] > xMax ? null : `${sx(grid[i]).toFixed(1)} ${sy(v).toFixed(1)}`)).filter(Boolean).map((p, i) => `${i ? "L" : "M"}${p}`).join(" ")
    : "";
  // This section: its own snapshots placed on the same day axis.
  const opening = fillDayNumber(ctx.opening);
  const own = (c.series || [])
    .map(([date, n]) => [fillDayNumber(date) - opening, c.capacityTotal ? (n / c.capacityTotal) * 100 : 0])
    .filter(([d]) => d >= 0 && d <= xMax);
  const ownPath = own.map(([d, v], i) => `${i ? "L" : "M"}${sx(d).toFixed(1)} ${sy(v).toFixed(1)}`).join(" ");
  const last = own.at(-1);
  const eta = f.status === "eta" && f.etaDay <= xMax
    ? `<g class="fill-eta-mark"><line x1="${sx(f.etaDay).toFixed(1)}" x2="${sx(f.etaDay).toFixed(1)}" y1="${sy(100).toFixed(1)}" y2="${h - pad.b}"/><circle cx="${sx(f.etaDay).toFixed(1)}" cy="${sy(100).toFixed(1)}" r="3.5"/></g>`
    : "";
  return `<svg class="fill-chart" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Fill ratio by day since registration opened">
    ${ticksY}
    ${!ctx.complete && ctx.today >= 0 && ctx.today <= xMax ? `<g class="fill-marker today"><line x1="${sx(ctx.today).toFixed(1)}" x2="${sx(ctx.today).toFixed(1)}" y1="${pad.t}" y2="${h - pad.b}"/><text x="${(sx(ctx.today) + 4).toFixed(1)}" y="${pad.t + 10}">Today</text></g>` : ""}
    ${typical ? `<path class="fill-typical" d="${typical}"/>` : ""}
    ${ownPath ? `<path class="fill-current" d="${ownPath}"/>` : ""}
    ${last ? `<circle class="fill-now-dot" cx="${sx(last[0]).toFixed(1)}" cy="${sy(last[1]).toFixed(1)}" r="3.5"/>` : ""}
    ${eta}
    ${ticksX}
  </svg>`;
}

function fillOverviewHTML(ctx, items) {
  const dept = state.dailyDept === "all" ? "ALL" : state.dailyDept;
  const withCap = items.filter(({ f }) => f.status !== "nocap");
  const full = withCap.filter(({ f }) => f.status === "full").length;
  const week = withCap.filter(({ f }) => f.status === "eta" && f.etaDay - ctx.today <= 7).length;
  const ahead = withCap.filter(({ f }) => f.pace === "ahead").length;
  const w = labChartWidth($("#community-enrollment-root .fill-detail"));
  return `
    <div class="dc-detail-bar"><b>${esc(dept === "ALL" ? "All departments" : dept)}</b></div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Sections full</b>
        <div class="flow-legend"><span><i class="line"></i>${esc(termLabel(state.term))}</span><span><i class="past"></i>Past ${esc(ctx.season)} terms</span></div>
      </div>
      ${fillDeptChartSVG(ctx, dept, w, Math.round(w * 0.56))}
      <p class="dc-detail-note">Share of sections at capacity, by days since registration opened.</p>
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv">
        <div><dt>Full now</dt><dd>${labNumber(full)}</dd></div>
        <div><dt>Likely full in 7 days</dt><dd>${labNumber(week)}</dd></div>
        <div><dt>Ahead of pace</dt><dd>${labNumber(ahead)}</dd></div>
      </dl>
      <p class="dc-detail-note">${ctx.complete ? `Final data for ${esc(termLabel(state.term))}.` : `Day ${ctx.today} of registration · data as of ${esc(labDateLabel(ctx.latest))}.`}</p>
    </section>`;
}

function fillCourseHTML(item, ctx) {
  const { c, f } = item;
  const w = labChartWidth($("#community-enrollment-root .fill-detail"));
  const conf = fillConfidence(f.history);
  const pct = f.ratio == null ? "—" : `${Math.round(f.ratio * 100)}%`;
  const headline = {
    full: "This section is full.",
    eta: `Likely full around ${labDateLabel(f.eta)}.`,
    rare: f.history && f.history.f / f.history.n >= FILL_RARE ? "Unlikely to fill before the drop deadline at its current pace." : "This course rarely fills.",
    stalled: "Past its usual fill day, with no new seats taken in the last week.",
    new: "No past terms to compare with.",
    closed: "Registration has ended without filling.",
    nocap: "No seat limit is listed.",
  }[f.status];
  return `
    <div class="dc-detail-bar">
      <button class="dc-detail-back" type="button" data-fill-overview>
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>Overview
      </button>
    </div>
    <div class="dc-detail-head">
      <span class="dc-detail-kicker">${esc(c.code)} · Section ${esc(sectionLabel(c.section))} · ${esc(c.deptCode || "")}</span>
      <h3>${esc(c.title)}</h3>
      <p>${esc(headline)}</p>
    </div>
    <section class="dc-detail-block">
      <div class="dc-block-head"><b>Fill ratio</b>
        <div class="flow-legend"><span><i class="line"></i>This section</span>${f.history ? `<span><i class="typical"></i>Typical ${esc(ctx.season)}</span>` : ""}</div>
      </div>
      ${fillCourseChartSVG(item, ctx, w, Math.round(w * 0.56))}
    </section>
    <section class="dc-detail-block">
      <dl class="dc-kv dc-kv-wide">
        <div><dt>Filled now</dt><dd>${pct}</dd></div>
        <div><dt>Open seats</dt><dd>${c.capacityTotal ? labNumber(Math.max(0, c.capacityTotal - c.enrolledTotal)) : "—"}</dd></div>
        <div><dt>Pace</dt><dd class="${f.pace === "ahead" ? "down" : f.pace === "behind" ? "up" : ""}">${f.pace ? { ahead: "Ahead", behind: "Behind", even: "On pace" }[f.pace] : "—"}</dd></div>
        <div><dt>Past sections</dt><dd>${f.history ? labNumber(f.history.n) : "—"}</dd></div>
        <div><dt>Filled before</dt><dd>${f.history ? `${f.history.f} of ${f.history.n}` : "—"}</dd></div>
        <div><dt>Usually fills</dt><dd>${f.history?.day != null && f.history.f ? `Day ${f.history.day}` : "—"}</dd></div>
      </dl>
      <p class="dc-detail-note">${f.basis === "pace" ? "Forecast from this section's adds over the last 7 days, since it is past its usual fill day. " : f.basis === "blend" ? "Combines the course's usual fill day with this section's adds over the last 7 days. " : ""}${f.history ? `Based on ${f.history.n} section${f.history.n === 1 ? "" : "s"} in past ${esc(ctx.season)} terms · ${conf} confidence. A forecast, not a guarantee.` : "Forecasts appear once a course has run in a past term."}</p>
    </section>
    <button class="dc-detail-open" type="button" data-fill-open>Open course page</button>`;
}

/* ---------- Lab · Distributions: a ridgeline of how full (or how big) every section is, by group ----------
   Each ridge is a kernel density estimate of one group's sections: Gaussian kernel, Silverman's
   bandwidth, reflected at the lower edge so the curve does not leak below 0.
   Ridges are scaled to their own peak so shapes compare; the median, the middle half (IQR) and a
   rug of every section sit on each baseline. Lower ridges are drawn in front of higher ones. */
let labDistMeasure = "fill";
let labDistGroup = "dept";
let labDistDrawn = "";
let labDistRows = [];
const DIST_MIN_N = 12;
const DIST_MAX_ROWS = 16;
const DIST_FILL_MAX = 1.25;
const DIST_TIMES = [[600, "Before 10am"], [720, "10am–noon"], [840, "Noon–2pm"], [960, "2–4pm"], [1080, "4–6pm"], [1e9, "6pm or later"]];

function distQuantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function distGroupMode() {
  return labDistGroup === "dept" && state.dailyDept !== "all" ? "level" : labDistGroup;
}

function distGroupOf(c, mode) {
  if (mode === "level") {
    const level = c.level || levelOf(c.code);
    if (level >= 5000) return ["5000+", "Graduate", 5];
    if (level >= 1000) return [`${Math.floor(level / 1000)}000s`, ["Intro", "Intermediate", "Advanced", "Undergrad + grad"][Math.floor(level / 1000) - 1], Math.floor(level / 1000)];
    return ["Other", "Unnumbered", 6];
  }
  if (mode === "time") {
    const start = c.section?.start;
    if (start == null) return ["TBA", "No set time", 7];
    const index = DIST_TIMES.findIndex(([end]) => start < end);
    return [DIST_TIMES[index][1], "", index];
  }
  const subject = c.code.split(/\s+/)[0].toUpperCase();
  return [subject, String(c.dept || "").replace(/\s*\([^)]*\)\s*$/, ""), 0];
}

function distValue(c) {
  return labDistMeasure === "fill" ? Math.min(DIST_FILL_MAX, c.enrolledTotal / c.capacityTotal) : Math.log10(c.enrolledTotal);
}

function distStats(items, lo, hi) {
  const values = items.map((x) => x.v).sort((a, b) => a - b);
  const n = values.length;
  const mean = values.reduce((sum, v) => sum + v, 0) / n;
  let m2 = 0, m3 = 0, m4 = 0;
  values.forEach((v) => { const d = v - mean; m2 += d * d; m3 += d * d * d; m4 += d * d * d * d; });
  m2 /= n; m3 /= n; m4 /= n;
  const sd = Math.sqrt(m2);
  const q1 = distQuantile(values, 0.25);
  const med = distQuantile(values, 0.5);
  const q3 = distQuantile(values, 0.75);
  // Sarle's bimodality coefficient: above 5/9 suggests two humps rather than one.
  const skew = m2 ? m3 / m2 ** 1.5 : 0;
  const kurt = m2 ? m4 / (m2 * m2) - 3 : 0;
  const bc = n > 3 ? (skew * skew + 1) / (kurt + (3 * (n - 1) ** 2) / ((n - 2) * (n - 3))) : null;
  const spread = Math.min(sd, (q3 - q1) / 1.34) || sd || 0.1;
  const h = Math.max(labDistMeasure === "fill" ? 0.022 : 0.05, 0.9 * spread * n ** -0.2);
  const steps = 140;
  const density = new Float64Array(steps + 1);
  const cut = 4 * h;
  values.forEach((v) => {
    [v, 2 * lo - v].forEach((center) => {
      const from = Math.max(0, Math.floor(((center - cut - lo) / (hi - lo)) * steps));
      const to = Math.min(steps, Math.ceil(((center + cut - lo) / (hi - lo)) * steps));
      for (let i = from; i <= to; i += 1) {
        const z = (lo + ((hi - lo) * i) / steps - center) / h;
        density[i] += Math.exp(-0.5 * z * z);
      }
    });
  });
  const peak = Math.max(...density) || 1;
  return { n, values, mean, sd, q1, med, q3, bc, h, density: [...density].map((d) => d / peak), full: items.filter((x) => x.c.enrolledTotal >= x.c.capacityTotal).length };
}

function distFormat(v, short = false) {
  if (v == null) return "—";
  if (labDistMeasure === "fill") return `${Math.round(v * 100)}%${!short && v >= DIST_FILL_MAX ? "+" : ""}`;
  const people = 10 ** v;
  return people >= 100 ? labNumber(Math.round(people)) : people >= 10 ? String(Math.round(people)) : people.toFixed(1).replace(/\.0$/, "");
}

function distRows() {
  const mode = distGroupMode();
  const items = getLabSections().filter((c) => {
    if ((c.capacityTotal || 0) < 5) return false;
    if (state.dailyDept !== "all" && c.code.split(/\s+/)[0].toUpperCase() !== state.dailyDept) return false;
    return labDistMeasure === "fill" || c.enrolledTotal >= 1;
  }).map((c) => ({ c, v: distValue(c), g: distGroupOf(c, mode) }));
  if (items.length < DIST_MIN_N) return { items, rows: [], mode, lo: 0, hi: 1 };
  const lo = 0;
  const hi = labDistMeasure === "fill" ? DIST_FILL_MAX : Math.max(2, Math.ceil(Math.max(...items.map((x) => x.v)) * 2) / 2);
  const groups = new Map();
  items.forEach((x) => {
    if (!groups.has(x.g[0])) groups.set(x.g[0], { key: x.g[0], name: x.g[1], order: x.g[2], items: [] });
    groups.get(x.g[0]).items.push(x);
  });
  let rows = [...groups.values()].filter((g) => g.items.length >= DIST_MIN_N);
  if (mode === "dept") rows = rows.sort((a, b) => b.items.length - a.items.length).slice(0, DIST_MAX_ROWS);
  rows.forEach((row) => Object.assign(row, distStats(row.items, lo, hi)));
  if (mode === "dept") rows.sort((a, b) => b.med - a.med || b.n - a.n);
  else rows.sort((a, b) => a.order - b.order);
  const all = { key: "All", name: state.dailyDept !== "all" ? `All ${state.dailyDept} sections` : "All sections", items, all: true, ...distStats(items, lo, hi) };
  return { items, rows: [all, ...rows], mode, lo, hi, shown: rows.length };
}

function distTicks(lo, hi) {
  if (labDistMeasure === "fill") return [0, 0.25, 0.5, 0.75, 1, 1.25].map((v) => [v, v === 1.25 ? "125%+" : `${v * 100}%`]);
  const ticks = [];
  for (let p = 0; p <= hi + 1e-9; p += 1) {
    ticks.push([p, labNumber(10 ** p)]);
    if (p + Math.log10(3) <= hi + 1e-9) ticks.push([p + Math.log10(3), labNumber(3 * 10 ** p)]);
  }
  return ticks.filter(([v]) => v >= lo);
}

function distSVG(model, width, animate) {
  const { rows, lo, hi } = model;
  const narrow = width < 640;
  const L = narrow ? 64 : 200;
  const R = narrow ? 46 : 112;
  const step = narrow ? 30 : 34;
  const amp = step * 1.75;
  const top = amp - step + 26;
  const height = top + rows.length * step + 40;
  const x = (v) => L + ((v - lo) / (hi - lo)) * (width - L - R);
  const base = (i) => top + (i + 1) * step;
  const fillStops = labDistMeasure === "fill"
    ? [[0, "#eef2ff"], [0.4, "#c7d2fe"], [0.64, "#93c5fd"], [0.8, "#1d4ed8"], [0.8, "#fb923c"], [1, "#c2410c"]]
    : [[0, "#ecfeff"], [0.35, "#a5f3fc"], [0.65, "#38bdf8"], [1, "#1e3a8a"]];
  const ticks = distTicks(lo, hi);
  const xs = rows[0].density.map((_, i) => x(lo + ((hi - lo) * i) / (rows[0].density.length - 1)));
  const rowSVG = (row, i) => {
    const y = base(i);
    const pts = row.density.map((d, k) => `${xs[k].toFixed(1)},${(y - d * amp).toFixed(1)}`);
    const line = `M${pts.join("L")}`;
    const area = `M${xs[0].toFixed(1)},${y}L${pts.join("L")}L${xs.at(-1).toFixed(1)},${y}Z`;
    const at = (v) => {
      const t = ((v - lo) / (hi - lo)) * (row.density.length - 1);
      const k = Math.min(row.density.length - 2, Math.floor(t));
      return row.density[k] + (row.density[k + 1] - row.density[k]) * (t - k);
    };
    const rug = row.values.length > 400 ? row.values.filter((_, k) => k % Math.ceil(row.values.length / 400) === 0) : row.values;
    const aria = `${row.all ? row.name : `${row.key}${row.name ? ` ${row.name}` : ""}`}: ${labNumber(row.n)} sections, median ${distFormat(row.med)}, middle half ${distFormat(row.q1)} to ${distFormat(row.q3)}`;
    return `<g class="dist-row${row.all ? " is-all" : ""}" data-dist-row="${i}" tabindex="0" role="listitem" aria-label="${esc(aria)}" style="--i:${i}">
      <rect class="dist-hit" x="0" y="${y - step}" width="${width}" height="${step}"/>
      <g class="dist-ridge">
        <path class="dist-area" d="${area}"/>
        <path class="dist-line" d="${line}"/>
        <path class="dist-rug" d="${rug.map((v) => `M${x(v).toFixed(1)},${y - 4}v3.5`).join("")}"/>
        <line class="dist-iqr" x1="${x(row.q1).toFixed(1)}" x2="${x(row.q3).toFixed(1)}" y1="${y - 0.5}" y2="${y - 0.5}"/>
        <line class="dist-med" x1="${x(row.med).toFixed(1)}" x2="${x(row.med).toFixed(1)}" y1="${y}" y2="${(y - at(row.med) * amp).toFixed(1)}"/>
        <circle class="dist-med-dot" cx="${x(row.med).toFixed(1)}" cy="${y - 0.5}" r="3"/>
      </g>
      <text class="dist-label" x="${narrow ? 0 : 0}" y="${y - 5}"><tspan class="dist-key">${esc(narrow ? row.key : row.all ? row.name : row.key)}</tspan>${!narrow && !row.all && row.name ? `<tspan class="dist-name" dx="7">${esc(row.name.length > 21 ? `${row.name.slice(0, 20)}…` : row.name)}</tspan>` : ""}</text>
      <text class="dist-stat" x="${width}" y="${y - 5}" text-anchor="end"><tspan class="dist-stat-med">${esc(distFormat(row.med))}</tspan>${narrow ? "" : `<tspan class="dist-stat-n" dx="8">n=${labNumber(row.n)}</tspan>`}</text>
    </g>`;
  };
  return `<svg class="dist-svg${animate ? " is-entering" : ""}" data-hi="${hi}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="list" aria-label="Distribution of ${labDistMeasure === "fill" ? "seats filled" : "class size"} by group">
    <defs><linearGradient id="dist-grad" gradientUnits="userSpaceOnUse" x1="${x(lo)}" x2="${x(hi)}" y1="0" y2="0">${fillStops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient></defs>
    <g class="dist-grid">${ticks.map(([v]) => `<line x1="${x(v).toFixed(1)}" x2="${x(v).toFixed(1)}" y1="${top - amp + step - 6}" y2="${height - 30}"/>`).join("")}</g>
    ${rows.map(rowSVG).join("")}
    ${labDistMeasure === "fill" ? `<g class="dist-cap"><line x1="${x(1).toFixed(1)}" x2="${x(1).toFixed(1)}" y1="${top - amp + step - 10}" y2="${height - 30}"/><text x="${x(1).toFixed(1)}" y="${top - amp + step - 16}" text-anchor="middle">Capacity</text></g>` : ""}
    <g class="dist-axis">${ticks.map(([v, t]) => `<text x="${x(v).toFixed(1)}" y="${height - 12}" text-anchor="middle">${esc(t)}</text>`).join("")}</g>
    <line class="dist-cross" x1="0" x2="0" y1="${top - amp + step - 6}" y2="${height - 30}"/>
  </svg>
  <div class="dist-tip" hidden></div>`;
}

function distInsightsHTML(model) {
  const all = model.rows[0];
  if (!all) return "";
  const cell = (label, value, note) => `<div class="heat-insight"><span>${esc(label)}</span><b>${value}</b><small>${note}</small></div>`;
  const ranked = model.rows.slice(1);
  const topRow = ranked.slice().sort((a, b) => b.med - a.med)[0];
  const lowRow = ranked.slice().sort((a, b) => a.med - b.med)[0];
  const shape = all.bc == null ? "—" : all.bc > 5 / 9 ? "Two humps" : "One hump";
  const shapeNote = all.bc == null ? "" : `Bimodality coefficient ${all.bc.toFixed(2)}. ${all.bc > 5 / 9
    ? labDistMeasure === "fill" ? "Sections split into ones that fill and ones that stay half empty." : "Small seminars and big lectures form two separate clusters."
    : "Above 0.56 would point to two separate clusters."}`;
  if (labDistMeasure === "fill") {
    return cell("Typical section", `${distFormat(all.med)} full`, `Middle half of sections: ${distFormat(all.q1)} to ${distFormat(all.q3)}.`)
      + cell("At or over capacity", `${Math.round((all.full / all.n) * 100)}%`, `${labNumber(all.full)} of ${labNumber(all.n)} sections.${topRow && lowRow && topRow !== lowRow ? ` Fullest: ${esc(topRow.key)} (median ${distFormat(topRow.med)}); emptiest: ${esc(lowRow.key)} (${distFormat(lowRow.med)}).` : ""}`)
      + cell("Shape", shape, shapeNote);
  }
  return cell("Typical class", `${distFormat(all.med)} students`, `Middle half of sections: ${distFormat(all.q1)} to ${distFormat(all.q3)} students.`)
    + cell("Biggest classes", topRow ? esc(topRow.key) : "—", topRow ? `Median ${distFormat(topRow.med)} students${lowRow && lowRow !== topRow ? `; smallest: ${esc(lowRow.key)} (${distFormat(lowRow.med)}).` : "."}` : "")
    + cell("Shape", shape, shapeNote);
}

function renderLabDist({ animate } = {}) {
  const root = $("#community-enrollment-root .dc-dist");
  if (!root) return;
  root.querySelectorAll("[data-dist-measure]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.distMeasure === labDistMeasure)));
  const mode = distGroupMode();
  root.querySelectorAll("[data-dist-group]").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.distGroup === mode));
    b.disabled = b.dataset.distGroup === "dept" && state.dailyDept !== "all";
  });
  const body = root.querySelector(".dist-body");
  const model = distRows();
  labDistRows = model.rows;
  root.querySelector(".dist-insights").innerHTML = distInsightsHTML(model);
  if (!model.rows.length) {
    body.innerHTML = `<div class="notice info">Not enough sections with capacity data to draw a distribution.</div>`;
    root.querySelector(".dist-note").textContent = "";
    return;
  }
  const key = [state.term, state.dailyDept, labDistMeasure, mode].join("|");
  const enter = animate ?? key !== labDistDrawn;
  labDistDrawn = key;
  const width = Math.max(300, Math.floor(body.clientWidth || 900));
  body.innerHTML = distSVG(model, width, enter && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  body.dataset.width = width;
  const groupWord = { dept: "department", level: "course level", time: "start time" }[mode];
  root.querySelector(".dist-note").textContent = `Each ridge is a kernel density estimate of one ${groupWord}'s sections (Gaussian kernel, Silverman bandwidth), scaled to its own peak so shapes compare. The dark bar on each baseline is the middle half (25th–75th percentile), the dot and line the median, the ticks individual sections. ${labDistMeasure === "fill" ? "Seats filled = enrolled ÷ capacity right now; over-full sections are drawn at 125%." : "Class size = students enrolled right now, on a log scale; sections with nobody enrolled yet are left out."} Sections with a capacity under 5 are left out${mode === "dept" ? `; the ${model.shown} largest departments with at least ${DIST_MIN_N} sections are shown, fullest first` : `; groups with fewer than ${DIST_MIN_N} sections are hidden`}.`;
}

function distTipAt(root, rowIndex, clientX) {
  const svg = root.querySelector(".dist-svg");
  const tip = root.querySelector(".dist-tip");
  const row = labDistRows[rowIndex];
  if (!svg || !tip || !row) return;
  const box = svg.getBoundingClientRect();
  const width = Number(svg.getAttribute("width"));
  const narrow = width < 640;
  const L = narrow ? 64 : 200;
  const R = narrow ? 46 : 112;
  const lo = 0;
  const hi = Number(svg.dataset.hi) || DIST_FILL_MAX;
  const px = clientX == null ? L + ((row.med - lo) / (hi - lo)) * (width - L - R) : Math.max(L, Math.min(width - R, clientX - box.left));
  const v = lo + ((px - L) / (width - L - R)) * (hi - lo);
  let best = row.items[0];
  row.items.forEach((item) => { if (Math.abs(item.v - v) < Math.abs(best.v - v)) best = item; });
  const below = row.values.filter((x) => x <= v).length;
  svg.querySelectorAll(".dist-row").forEach((g) => g.classList.toggle("is-on", Number(g.dataset.distRow) === rowIndex));
  svg.classList.add("is-hovering");
  const cross = svg.querySelector(".dist-cross");
  cross.setAttribute("x1", px.toFixed(1));
  cross.setAttribute("x2", px.toFixed(1));
  const c = best.c;
  tip.innerHTML = `<b>${esc(row.all ? row.name : row.key)}</b><span>${Math.round((below / row.n) * 100)}% of sections at or below ${esc(distFormat(v))}</span><em>Nearest: <strong>${esc(c.code)}</strong> ${esc(c.title || "")}</em><i>${labNumber(c.enrolledTotal)} / ${labNumber(c.capacityTotal)} seats · click to open</i>`;
  tip.hidden = false;
  tip.dataset.code = c.code;
  tip.dataset.section = c.section?.classId || "";
  const bodyBox = root.querySelector(".dist-body").getBoundingClientRect();
  const rowBox = svg.querySelector(`[data-dist-row="${rowIndex}"] .dist-hit`).getBoundingClientRect();
  const tipWidth = tip.offsetWidth;
  const left = Math.max(4, Math.min(bodyBox.width - tipWidth - 4, box.left - bodyBox.left + px - tipWidth / 2));
  tip.style.left = `${left}px`;
  tip.style.top = `${rowBox.top - bodyBox.top - tip.offsetHeight - 8}px`;
}

function distTipOff(root) {
  root.querySelector(".dist-svg")?.classList.remove("is-hovering");
  root.querySelectorAll(".dist-row.is-on").forEach((g) => g.classList.remove("is-on"));
  const tip = root.querySelector(".dist-tip");
  if (tip) tip.hidden = true;
}

function bindLabDist(root) {
  root.addEventListener("click", (event) => {
    const measure = event.target.closest("[data-dist-measure]");
    if (measure) {
      labDistMeasure = measure.dataset.distMeasure;
      renderLabDist();
      return;
    }
    const group = event.target.closest("[data-dist-group]");
    if (group && !group.disabled) {
      labDistGroup = group.dataset.distGroup;
      renderLabDist();
      return;
    }
    const row = event.target.closest(".dist-row");
    const tip = root.querySelector(".dist-tip");
    if (row && tip && !tip.hidden && tip.dataset.code) openCourse(tip.dataset.code, tip.dataset.section || "");
  });
  root.addEventListener("pointermove", (event) => {
    const row = event.target.closest?.(".dist-row");
    if (!row) return distTipOff(root);
    distTipAt(root, Number(row.dataset.distRow), event.clientX);
  });
  root.addEventListener("pointerleave", () => distTipOff(root));
  root.addEventListener("focusin", (event) => {
    const row = event.target.closest?.(".dist-row");
    if (row) distTipAt(root, Number(row.dataset.distRow), null);
  });
  root.addEventListener("focusout", () => distTipOff(root));
  root.addEventListener("keydown", (event) => {
    const row = event.target.closest?.(".dist-row");
    if (!row) return;
    if (event.key === "Enter" && root.querySelector(".dist-tip")?.dataset.code) {
      const tip = root.querySelector(".dist-tip");
      openCourse(tip.dataset.code, tip.dataset.section || "");
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      root.querySelector(`[data-dist-row="${Number(row.dataset.distRow) + (event.key === "ArrowDown" ? 1 : -1)}"]`)?.focus();
    }
  });
  if ("ResizeObserver" in window) {
    let last = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - last) < 8) return;
      const first = !last;
      last = width;
      if (!first && $("#community-enrollment-root .dc-console")?.dataset.dcTab === "dist") requestAnimationFrame(() => renderLabDist({ animate: false }));
    }).observe(root.querySelector(".dist-body"));
  }
}

/* ---------- Lab · Fill speed · Forecast: machine-learned enrollment forecast for the term in progress ----------
   data/forecast-model.json, built by build-forecast-model.mjs: gradient-boosted trees trained on
   past terms' daily enrollment curves, with backtested (split-conformal) ranges, isotonic-calibrated
   chances of filling and out-of-sample diagnostics. Drawn at the top of the Fill speed tab. */
let forecastModel = null;
let forecastModelPromise = null;
let labForecastDrawn = "";

function loadForecastModel() {
  if (forecastModel) return Promise.resolve(forecastModel);
  forecastModelPromise ||= fetch("data/forecast-model.json")
    .then((response) => (response.ok ? response.json() : null))
    .then((model) => (forecastModel = model))
    .catch(() => null);
  return forecastModelPromise;
}

function forecastDate(day, long = false) {
  const date = fillDateFromDay(fillDayNumber(forecastModel.opening) + day);
  return long ? labDateLabel(date) : fillShortDate(date);
}

function forecastSeries() {
  const dept = state.dailyDept !== "all" && forecastModel.depts[state.dailyDept] ? state.dailyDept : "ALL";
  return { dept, ...forecastModel.depts[dept] };
}

function forecastSectionRow(id) {
  const row = forecastModel?.sections?.[id];
  if (!row) return null;
  const [code, enrolled, capacity, cLow, cMid, cHigh, low, mid, high, chance] = row;
  return { id, code, enrolled, capacity, cLow, cMid, cHigh, low, mid, high, chance };
}

function forecastSections() {
  return Object.keys(forecastModel.sections).map(forecastSectionRow)
    .filter((s) => state.dailyDept === "all" || s.code.split(/\s+/)[0].toUpperCase() === state.dailyDept);
}

const fcPct = (v) => `${Math.round(v * 100)}%`;

function forecastFanSVG(series, width) {
  const m = forecastModel;
  const narrow = width < 560;
  const height = narrow ? 230 : 290;
  const pad = { l: narrow ? 40 : 52, r: narrow ? 12 : 20, t: 26, b: 28 };
  const lastDays = series.last ? series.last.length - 1 : 0;
  const xMax = Math.max(m.dropDeadline, lastDays);
  const values = [...series.actual, ...series.fan.flatMap((f) => f.slice(1)), ...(series.last || [])];
  const yMax = Math.max(1, ...values) * 1.06;
  const step = [1, 2, 5].flatMap((k) => [1, 10, 100, 1000, 10000, 100000].map((p) => k * p)).sort((a, b) => a - b).find((s) => yMax / s <= 5) || 100000;
  const top = Math.ceil(yMax / step) * step;
  const x = (d) => pad.l + (d / xMax) * (width - pad.l - pad.r);
  const y = (v) => pad.t + (1 - v / top) * (height - pad.t - pad.b);
  const line = (points) => points.map(([d, v], i) => `${i ? "L" : "M"}${x(d).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const today = m.today;
  const now = series.actual[today];
  const fan = [[today, now, now, now, now, now], ...series.fan];
  const band = (lo, hi) => `${line(fan.map((f) => [f[0], f[lo]]))}${fan.slice().reverse().map((f) => `L${x(f[0]).toFixed(1)},${y(f[hi]).toFixed(1)}`).join("")}Z`;
  const ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
  const marks = [[today, "Today"], [m.classesStart, narrow ? "Classes" : "Classes start"], [m.dropDeadline, narrow ? "Drop" : "Drop deadline"]];
  const end = series.fan.at(-1);
  const fmt = (v) => (v >= 1000 ? `${labNumber(Math.round(v / 100) / 10)}k` : labNumber(v));
  return `<svg class="fc-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Enrollment so far and forecast to the drop deadline: ${labNumber(end[3])} expected, 80% range ${labNumber(end[1])} to ${labNumber(end[5])}." data-xmax="${xMax}" data-l="${pad.l}" data-r="${pad.r}">
    <g class="fc-grid">${ticks.map((v) => `<line x1="${pad.l}" x2="${width - pad.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text x="${pad.l - 8}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${fmt(v)}</text>`).join("")}</g>
    <g class="fc-marks">${marks.map(([d, label], i) => `<line x1="${x(d).toFixed(1)}" x2="${x(d).toFixed(1)}" y1="${pad.t - 8}" y2="${height - pad.b}"/><text x="${x(d).toFixed(1)}" y="${pad.t - 12}" text-anchor="${i === 2 ? "end" : i === 0 ? "start" : "middle"}">${label}</text>`).join("")}</g>
    ${series.last ? `<path class="fc-last" d="${line(series.last.map((v, d) => [d, v]))}"/>` : ""}
    <path class="fc-band80 fc-grow" d="${band(1, 5)}"/>
    <path class="fc-band50 fc-grow" d="${band(2, 4)}"/>
    <path class="fc-mid fc-grow" d="${line(fan.map((f) => [f[0], f[3]]))}"/>
    <path class="fc-actual" d="${line(series.actual.map((v, d) => [d, v]))}"/>
    <circle class="fc-now" cx="${x(today).toFixed(1)}" cy="${y(now).toFixed(1)}" r="4"/>
    <circle class="fc-end fc-grow" cx="${x(end[0]).toFixed(1)}" cy="${y(end[3]).toFixed(1)}" r="3.5"/>
    <text class="fc-end-label fc-grow" x="${(x(end[0]) - 6).toFixed(1)}" y="${(y(end[5]) - 6).toFixed(1)}" text-anchor="end">${labNumber(end[3])}</text>
    <g class="fc-axis">${[0, 0.25, 0.5, 0.75, 1].map((k) => Math.round(k * xMax)).map((d, i) => `<text x="${x(d).toFixed(1)}" y="${height - 8}" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}">${esc(forecastDate(d))}</text>`).join("")}</g>
    <line class="fc-cross" x1="0" x2="0" y1="${pad.t}" y2="${height - pad.b}"/>
  </svg>
  <div class="fc-tip" hidden></div>`;
}

function forecastImportanceHTML() {
  const list = forecastModel.importance.slice(0, 9);
  const max = list[0]?.[2] || 1;
  return `<div class="dc-block-head"><b>What the model weighs</b><span>share of split gain</span></div>
    <div class="fc-imp">${list.map(([, label, share]) => `<div class="fc-imp-row" title="${esc(label)}"><span>${esc(label)}</span><i><b style="width:${Math.round((share / max) * 100)}%"></b></i><em>${Math.round(share * 100)}%</em></div>`).join("")}</div>`;
}

/** Forest plot: each department's expected growth to the drop deadline with its 80% range. */
function forecastOutlookHTML(width) {
  const m = forecastModel;
  const sizes = new Map();
  Object.values(m.sections).forEach(([code]) => { const d = code.split(/\s+/)[0].toUpperCase(); sizes.set(d, (sizes.get(d) || 0) + 1); });
  const rows = Object.entries(m.depts).filter(([d, s]) => d !== "ALL" && s.actual[m.today] >= 150)
    .sort((a, b) => (sizes.get(b[0]) || 0) - (sizes.get(a[0]) || 0)).slice(0, 14)
    .map(([d, s]) => { const now = s.actual[m.today]; const e = s.fan.at(-1); return { d, lo: e[1] / now - 1, mid: e[3] / now - 1, hi: e[5] / now - 1 }; })
    .sort((a, b) => b.mid - a.mid);
  if (!rows.length) return "";
  const all = m.depts.ALL;
  const allMid = all.fan.at(-1)[3] / all.actual[m.today] - 1;
  const lo = Math.min(0, ...rows.map((r) => r.lo));
  const hi = Math.max(0.05, ...rows.map((r) => r.hi));
  const L = 52, R = 44, rowH = 20, top = 8;
  const height = top + rows.length * rowH + 22;
  const x = (v) => L + ((v - lo) / (hi - lo)) * (width - L - R);
  const ticks = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1].filter((v) => v >= lo && v <= hi);
  return `<div class="dc-block-head"><b>Department outlook</b><span>growth to drop deadline · 80% range</span></div>
    <svg class="fc-mini fc-forest" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="list" aria-label="Expected growth by department">
      ${ticks.map((v) => `<line class="fc-mini-grid" x1="${x(v).toFixed(1)}" x2="${x(v).toFixed(1)}" y1="${top}" y2="${height - 20}"/><text class="fc-mini-axis" x="${x(v).toFixed(1)}" y="${height - 6}" text-anchor="middle">${v ? `+${fcPct(v)}` : "0"}</text>`).join("")}
      <line class="fc-forest-all" x1="${x(allMid).toFixed(1)}" x2="${x(allMid).toFixed(1)}" y1="${top}" y2="${height - 20}"><title>All sections: +${fcPct(allMid)}</title></line>
      ${rows.map((r, i) => {
        const cy = top + i * rowH + rowH / 2;
        const selected = state.dailyDept === r.d;
        return `<g class="fc-forest-row${selected ? " is-on" : ""}" role="listitem" tabindex="0" data-fc-dept="${esc(r.d)}" aria-label="${esc(`${r.d}: ${r.mid >= 0 ? "+" : ""}${fcPct(r.mid)} expected, ${fcPct(r.lo)} to ${fcPct(r.hi)}`)}">
          <rect x="0" y="${cy - rowH / 2}" width="${width}" height="${rowH}"/>
          <text class="fc-forest-key" x="0" y="${cy + 4}">${esc(r.d)}</text>
          <line class="fc-forest-ci" x1="${x(r.lo).toFixed(1)}" x2="${x(r.hi).toFixed(1)}" y1="${cy}" y2="${cy}"/>
          <circle class="fc-forest-dot" cx="${x(r.mid).toFixed(1)}" cy="${cy}" r="4"/>
          <text class="fc-forest-val" x="${width}" y="${cy + 4}" text-anchor="end">${r.mid >= 0 ? "+" : ""}${fcPct(r.mid)}</text>
        </g>`;
      }).join("")}
    </svg>
    <p class="fc-mini-note">Dashed line: all sections (+${fcPct(allMid)}). Click a department to focus on it.</p>`;
}

/** Grouped bars: average miss per section at the drop deadline, by stage of registration. */
function forecastAccuracyHTML(width) {
  const phases = forecastModel.backtest.byPhase;
  const series = [["model", "This model"], ["seasonal", "Same fill as last year"], ["naive", "No change from today"]];
  const max = Math.max(...phases.flatMap((p) => series.map(([k]) => p[k])));
  const L = 74, R = 34, groupH = 40, top = 4;
  const height = top + phases.length * groupH + 4;
  const x = (v) => L + (v / max) * (width - L - R);
  return `<div class="dc-block-head"><b>Accuracy by stage</b><span>avg. miss per section, students</span></div>
    <svg class="fc-mini" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(phases.map((p) => `${p.label}: model ${p.model.toFixed(1)}, last year ${p.seasonal.toFixed(1)}, no change ${p.naive.toFixed(1)}`).join("; "))}">
      ${phases.map((p, i) => {
        const y0 = top + i * groupH;
        return `<text class="fc-acc-label" x="0" y="${y0 + 20}">${esc(p.label)}</text>` + series.map(([k], j) => `<rect class="fc-acc-bar is-${k}" x="${L}" y="${y0 + 4 + j * 11}" width="${(x(p[k]) - L).toFixed(1)}" height="8" rx="2"/><text class="fc-mini-axis" x="${(x(p[k]) + 4).toFixed(1)}" y="${y0 + 11 + j * 11}">${p[k].toFixed(1)}</text>`).join("");
      }).join("")}
    </svg>
    <div class="fc-legend">${series.map(([k, label]) => `<span><i class="is-${k}"></i>${esc(label)}</span>`).join("")}</div>`;
}

/** Reliability diagram: predicted chance of filling against how often those sections really filled. */
function forecastCalibrationHTML(width) {
  const d = forecastModel.diagnostics;
  if (!d?.reliability?.length) return "";
  const size = Math.min(width, 230);
  const pad = 26;
  const s = (v) => pad + v * (size - pad - 8);
  const y = (v) => size - pad - v * (size - pad - 8);
  const maxN = Math.max(...d.reliability.map((r) => r[2]));
  const dot = (cls) => ([p, o, n]) => `<circle class="${cls}" cx="${s(p).toFixed(1)}" cy="${y(o).toFixed(1)}" r="${(2.5 + 6 * Math.sqrt(n / maxN)).toFixed(1)}"><title>${fcPct(p)} predicted → ${fcPct(o)} filled (${labNumber(n)} forecasts)</title></circle>`;
  const path = (list) => list.map(([p, o], i) => `${i ? "L" : "M"}${s(p).toFixed(1)},${y(o).toFixed(1)}`).join("");
  const skill = d.brier && d.brierBase ? Math.round((1 - d.brier / d.brierBase) * 100) : null;
  return `<div class="dc-block-head"><b>Are the chances honest?</b><span>reliability, out of sample</span></div>
    <div class="fc-calib">
      <svg class="fc-mini" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Predicted chance of filling against the share that filled.">
        ${[0, 0.25, 0.5, 0.75, 1].map((v) => `<line class="fc-mini-grid" x1="${s(v)}" x2="${s(v)}" y1="${y(0)}" y2="${y(1)}"/><line class="fc-mini-grid" x1="${s(0)}" x2="${s(1)}" y1="${y(v)}" y2="${y(v)}"/><text class="fc-mini-axis" x="${s(v)}" y="${size - 10}" text-anchor="middle">${fcPct(v)}</text><text class="fc-mini-axis" x="${pad - 5}" y="${y(v) + 3}" text-anchor="end">${v ? fcPct(v) : ""}</text>`).join("")}
        <line class="fc-diag" x1="${s(0)}" y1="${y(0)}" x2="${s(1)}" y2="${y(1)}"/>
        ${d.reliabilityRaw ? `<path class="fc-calib-raw" d="${path(d.reliabilityRaw)}"/>${d.reliabilityRaw.map(dot("fc-calib-raw-dot")).join("")}` : ""}
        <path class="fc-calib-line" d="${path(d.reliability)}"/>${d.reliability.map(dot("fc-calib-dot")).join("")}
      </svg>
      <div class="fc-calib-side">
        <p><b>${skill != null ? `${skill}%` : "—"}</b> better Brier score than guessing the average fill rate.</p>
        <div class="fc-legend fc-legend-col"><span><i class="is-model"></i>Calibrated (isotonic)</span><span><i class="is-raw"></i>Raw model</span><span><i class="is-diag"></i>Perfect</span></div>
        <p class="fc-mini-note">Dots on the diagonal mean a “30%” really fills 3 times in 10. Few forecasts go above 50%, so those points are rougher.</p>
      </div>
    </div>`;
}

/** Predicted vs actual at the drop deadline, for forecasts made at this point of registration. */
function forecastFitHTML(width) {
  const fit = forecastModel.diagnostics?.fit;
  if (!fit?.points?.length) return "";
  const size = Math.min(width, 260);
  const height = Math.round(size * 0.86);
  const pad = 30;
  const max = Math.max(...fit.points.flatMap(([p, a]) => [p, a]));
  const lmax = Math.log10(max + 1);
  const x = (v) => pad + (Math.log10(v + 1) / lmax) * (size - pad - 8);
  const y = (v) => height - pad + 6 - (Math.log10(v + 1) / lmax) * (height - pad - 4);
  const ticks = [0, 10, 100, 1000].filter((v) => v <= max);
  return `<div class="dc-block-head"><b>Forecast vs. what happened</b><span>R² ${fit.r2 != null ? fit.r2.toFixed(2) : "—"} · log scale</span></div>
    <svg class="fc-mini" viewBox="0 0 ${size} ${height}" width="${size}" height="${height}" role="img" aria-label="Forecast against actual enrollment at the drop deadline, ${labNumber(fit.n)} backtest forecasts made around day ${fit.stage}; R squared ${fit.r2}.">
      ${ticks.map((v) => `<line class="fc-mini-grid" x1="${x(v)}" x2="${x(v)}" y1="${y(0)}" y2="${y(max)}"/><line class="fc-mini-grid" x1="${x(0)}" x2="${x(max)}" y1="${y(v)}" y2="${y(v)}"/><text class="fc-mini-axis" x="${x(v)}" y="${height - 8}" text-anchor="middle">${labNumber(v)}</text><text class="fc-mini-axis" x="${pad - 5}" y="${y(v) + 3}" text-anchor="end">${v ? labNumber(v) : ""}</text>`).join("")}
      <line class="fc-diag" x1="${x(0)}" y1="${y(0)}" x2="${x(max)}" y2="${y(max)}"/>
      ${fit.points.map(([p, a, c]) => `<circle class="fc-fit-dot${a >= c ? " is-full" : ""}" cx="${x(p).toFixed(1)}" cy="${y(a).toFixed(1)}" r="2"/>`).join("")}
    </svg>
    <p class="fc-mini-note">Each dot is one section in ${esc(forecastModel.backtest.terms.map(termLabel).join(" or "))}, forecast around day ${fit.stage} like today: across = forecast, up = actual. <span class="fc-fit-key"></span> ended full.</p>`;
}

function renderLabForecast() {
  const root = $("#community-enrollment-root .dc-forecast");
  if (!root) return;
  if (!forecastModel) {
    root.querySelector(".fc-main").innerHTML = `<div class="dc-detail-empty">Loading the forecast model…</div>`;
    loadForecastModel().then((model) => {
      if (model) {
        renderLabForecast();
        if ($("#community-enrollment-root .dc-console")?.dataset.dcTab === "fill") renderLabFillDetail();
      } else root.hidden = true;
    });
    return;
  }
  const m = forecastModel;
  // The model forecasts one term: the one in progress. Other terms keep the plain Fill speed view.
  root.hidden = state.term !== m.term;
  if (root.hidden) return;
  const series = forecastSeries();
  const end = series.fan.at(-1);
  const now = series.actual[m.today];
  const sections = forecastSections();
  const open = sections.filter((s) => s.enrolled < s.capacity);
  const expectedToFill = Math.round(open.reduce((sum, s) => sum + s.chance / 100, 0));
  const bt = m.backtest.atDropDeadline;
  const better = (a, b) => Math.round((1 - a / b) * 100);
  const scope = series.dept === "ALL" ? "all sections" : series.dept;
  root.querySelector(".fc-insights").innerHTML = `
    <div class="heat-insight"><span>Expected at the drop deadline · ${esc(scope)}</span><b>${labNumber(end[3])} <small class="fc-chg${end[3] < now ? " is-down" : ""}">${end[3] >= now ? "+" : ""}${Math.round((end[3] / Math.max(1, now) - 1) * 100)}%</small></b><small>80% range ${labNumber(end[1])}–${labNumber(end[5])}, from ${labNumber(now)} on ${esc(forecastDate(m.today))}.</small></div>
    <div class="heat-insight"><span>Backtested accuracy</span><b>±${bt.model.toFixed(1)} students</b><small>Average miss per section at the drop deadline: ${better(bt.model, bt.naive)}% smaller than assuming no change, ${better(bt.model, bt.seasonal)}% smaller than last year's fill. 80% ranges held ${Math.round(m.backtest.coverage80 * 100)}% of outcomes.</small></div>
    <div class="heat-insight"><span>More sections expected to fill</span><b>≈${labNumber(expectedToFill)}</b><small>Sum of the calibrated chances for the ${labNumber(open.length)} sections not full yet; ${labNumber(sections.length - open.length)} already full.</small></div>`;
  const main = root.querySelector(".fc-main");
  const width = Math.max(300, Math.floor(main.clientWidth - (window.matchMedia("(max-width: 720px)").matches ? 24 : 40) || 700));
  const key = [m.term, series.dept].join("|");
  const animate = key !== labForecastDrawn && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  labForecastDrawn = key;
  main.innerHTML = `<div class="dc-block-head"><b>${esc(series.dept === "ALL" ? "Enrollment forecast · all sections" : `Enrollment forecast · ${series.dept}`)}</b><span><i class="fc-key fc-key-actual"></i>So far <i class="fc-key fc-key-fan"></i>Forecast, 50% / 80% ranges${series.last ? ` <i class="fc-key fc-key-last"></i>${esc(termLabel(m.lastTerm.term))}` : ""}</span></div>
    <div class="fc-chart${animate ? " is-entering" : ""}">${forecastFanSVG(series, width)}</div>`;
  root.querySelector(".fc-side").innerHTML = forecastImportanceHTML();
  const checks = root.querySelector(".fc-checks");
  checks.innerHTML = `<section class="fc-check" data-fc-check="outlook"></section><section class="fc-check" data-fc-check="accuracy"></section><section class="fc-check" data-fc-check="calib"></section><section class="fc-check" data-fc-check="fit"></section>`;
  const inner = (el) => Math.max(220, Math.floor(el.clientWidth - 32));
  checks.querySelector('[data-fc-check="outlook"]').innerHTML = forecastOutlookHTML(inner(checks.querySelector('[data-fc-check="outlook"]')));
  checks.querySelector('[data-fc-check="accuracy"]').innerHTML = forecastAccuracyHTML(inner(checks.querySelector('[data-fc-check="accuracy"]')));
  checks.querySelector('[data-fc-check="calib"]').innerHTML = forecastCalibrationHTML(inner(checks.querySelector('[data-fc-check="calib"]')));
  checks.querySelector('[data-fc-check="fit"]').innerHTML = forecastFitHTML(inner(checks.querySelector('[data-fc-check="fit"]')));
  root.querySelector(".fc-note").textContent = `How the forecast works: a gradient-boosted tree model (${m.method.trees} trees, depth ${m.method.depth}) learned from the daily enrollment curves of ${m.trainedOn.length} past terms (${termLabel(m.trainedOn[0])} to ${termLabel(m.trainedOn.at(-1))}) how much a section still grows between any two days of registration. It looks at the section's fill and recent adds, how far ahead it is forecasting, and how the same course, department and whole term were doing at this point ${m.lastTerm ? `in ${termLabel(m.lastTerm.term)}` : "last year"}. Ranges come from its misses when it forecast ${m.backtest.terms.map(termLabel).join(" and ")} using only earlier terms; chances of filling are recalibrated on those misses. Department and term totals add up every section's expected count. Data through ${forecastDate(m.today, true)}. A forecast, not a guarantee.`;
}

/** The model's view of one section, for the Fill speed detail panel. */
function forecastSectionHTML(c) {
  if (!forecastModel || state.term !== forecastModel.term) return "";
  const s = forecastSectionRow(String(c.section?.callNumber || ""));
  if (!s) return "";
  const top = Math.max(s.capacity, s.high, s.cHigh, s.enrolled) * 1.1 || 1;
  const pct = (v) => `${Math.min(100, (v / top) * 100).toFixed(1)}%`;
  const bar = (lo, mid, hi, label) => `<div class="fc-sec-row"><span>${label}</span><span class="fc-range" aria-hidden="true"><i class="fc-range-band" style="left:${pct(lo)};width:calc(${pct(hi)} - ${pct(lo)})"></i><i class="fc-range-cap" style="left:${pct(s.capacity)}"></i><i class="fc-range-now" style="left:${pct(s.enrolled)}"></i><i class="fc-range-mid" style="left:${pct(mid)}"></i></span><em>${labNumber(mid)} <small>${labNumber(lo)}–${labNumber(hi)}</small></em></div>`;
  const full = s.enrolled >= s.capacity;
  return `<section class="dc-detail-block fc-sec">
    <div class="dc-block-head"><b>Model forecast</b><span>80% range</span></div>
    ${bar(s.cLow, s.cMid, s.cHigh, "Classes start")}
    ${bar(s.low, s.mid, s.high, "Drop deadline")}
    <div class="fc-sec-foot"><span><i class="fc-dot-now"></i>Now ${labNumber(s.enrolled)}</span><span><i class="fc-dot-cap"></i>Capacity ${labNumber(s.capacity)}</span><b class="${full ? "" : s.chance >= 50 ? "is-likely" : ""}">${full ? "Full now" : `${s.chance}% chance of being full at the drop deadline`}</b></div>
  </section>`;
}

/** The overview panel's ranking: sections the model thinks are most likely to fill next. */
function forecastNextHTML() {
  if (!forecastModel || state.term !== forecastModel.term) return "";
  const byCall = new Map(getLabSections().map((c) => [String(c.section?.callNumber || ""), c]));
  const list = forecastSections().filter((s) => s.enrolled < s.capacity && s.chance >= 15).sort((a, b) => b.chance - a.chance || (b.mid - b.enrolled) - (a.mid - a.enrolled)).slice(0, 8);
  if (!list.length) return "";
  return `<section class="dc-detail-block"><div class="dc-block-head"><b>Likely full at the drop deadline</b><span>model chance, not full yet</span></div>
    <div class="slot-list">${list.map((s) => `<button type="button" class="slot-item" data-fc-open="${esc(s.code)}" data-fc-section="${esc(byCall.get(s.id)?.section?.classId || "")}"><span><span><b>${esc(s.code)}</b>${byCall.get(s.id)?.title ? ` ${esc(byCall.get(s.id).title)}` : ""}</span></span><span class="slot-item-num">${s.chance}%</span></button>`).join("")}</div>
  </section>`;
}

function forecastTip(root, clientX) {
  const svg = root.querySelector(".fc-svg");
  const tip = root.querySelector(".fc-tip");
  if (!svg || !tip || !forecastModel) return;
  const m = forecastModel;
  const series = forecastSeries();
  const box = svg.getBoundingClientRect();
  const width = Number(svg.getAttribute("width"));
  const l = Number(svg.dataset.l), r = Number(svg.dataset.r), xMax = Number(svg.dataset.xmax);
  const px = Math.max(l, Math.min(width - r, ((clientX - box.left) / box.width) * width));
  const day = Math.round(((px - l) / (width - l - r)) * xMax);
  let html = `<b>${esc(forecastDate(day, true))}</b><span>Day ${day} of registration</span>`;
  if (day <= m.today) html += `<em>Enrolled: <strong>${labNumber(series.actual[Math.min(day, series.actual.length - 1)])}</strong></em>`;
  else if (day <= m.dropDeadline) {
    const fan = [[m.today, ...Array(5).fill(series.actual[m.today])], ...series.fan];
    const k = Math.max(1, fan.findIndex((f) => f[0] >= day));
    const a = fan[k - 1], b = fan[k];
    const t = b[0] === a[0] ? 1 : (day - a[0]) / (b[0] - a[0]);
    const at = (j) => Math.round(a[j] + (b[j] - a[j]) * t);
    html += `<em>Expected: <strong>${labNumber(at(3))}</strong></em><i>50%: ${labNumber(at(2))}–${labNumber(at(4))} · 80%: ${labNumber(at(1))}–${labNumber(at(5))}</i>`;
  }
  if (series.last && day < series.last.length) html += `<i>${esc(termLabel(m.lastTerm.term))}, same day: ${labNumber(series.last[day])}</i>`;
  tip.innerHTML = html;
  tip.hidden = false;
  svg.classList.add("is-hovering");
  const cross = svg.querySelector(".fc-cross");
  cross.setAttribute("x1", px.toFixed(1));
  cross.setAttribute("x2", px.toFixed(1));
  const chart = root.querySelector(".fc-chart").getBoundingClientRect();
  const left = (px / width) * box.width + box.left - chart.left;
  tip.style.left = `${Math.max(4, Math.min(chart.width - tip.offsetWidth - 4, left + 12))}px`;
  tip.style.top = "30px";
}

function forecastFocusDept(dept) {
  const option = $(`#community-enrollment-root .daily-dept-dd [data-dvalue="${CSS.escape(state.dailyDept === dept ? "all" : dept)}"]`);
  if (option) option.click();
}

function bindLabForecast(root) {
  root.addEventListener("click", (event) => {
    const dept = event.target.closest("[data-fc-dept]");
    if (dept) forecastFocusDept(dept.dataset.fcDept);
  });
  root.addEventListener("keydown", (event) => {
    const dept = event.target.closest?.("[data-fc-dept]");
    if (dept && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      forecastFocusDept(dept.dataset.fcDept);
    }
  });
  root.addEventListener("pointermove", (event) => {
    if (event.target.closest?.(".fc-svg")) forecastTip(root, event.clientX);
    else if (!root.querySelector(".fc-tip")?.hidden) {
      root.querySelector(".fc-tip").hidden = true;
      root.querySelector(".fc-svg")?.classList.remove("is-hovering");
    }
  });
  root.addEventListener("pointerleave", () => {
    const tip = root.querySelector(".fc-tip");
    if (tip) tip.hidden = true;
    root.querySelector(".fc-svg")?.classList.remove("is-hovering");
  });
  if ("ResizeObserver" in window) {
    let last = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - last) < 8) return;
      const first = !last;
      last = width;
      if (!first && forecastModel && $("#community-enrollment-root .dc-console")?.dataset.dcTab === "fill") requestAnimationFrame(renderLabForecast);
    }).observe(root);
  }
}

let fillItems = [];
function renderLabFill() {
  const root = $("#community-enrollment-root .dc-fill");
  if (!root) return;
  const list = root.querySelector(".fill-list");
  const panel = root.querySelector(".fill-detail");
  if (!fillModel) {
    list.innerHTML = `<div class="dc-detail-empty">Loading fill history…</div>`;
    panel.innerHTML = "";
    loadFillModel().then((model) => {
      if (model) renderLabFill();
      else list.innerHTML = `<div class="dc-detail-empty">Fill history is not available.</div>`;
    });
    return;
  }
  const ctx = fillTermContext();
  if (!ctx || !ctx.model) {
    list.innerHTML = `<div class="dc-detail-empty">Fill forecasts are not available for ${esc(termLabel(state.term))}.</div>`;
    panel.innerHTML = "";
    return;
  }
  const query = ($("#analysis-search")?.value || "").trim().toLowerCase();
  const sections = getLabSections().filter((c) => {
    if (state.dailyDept !== "all" && c.code.split(/\s+/)[0].toUpperCase() !== state.dailyDept) return false;
    if (!query) return true;
    return [c.code, c.title, c.deptCode, sectionLabel(c.section), c.section.instructor || ""].join(" ").toLowerCase().includes(query);
  });
  const items = sections.map((c) => ({ c, f: fillForecast(c, ctx) }));
  const capped = items.filter(({ c }) => (c.capacityTotal || 0) >= FILL_MIN_CAPACITY);
  ctx.liveShare = capped.length ? Math.round((capped.filter(({ f }) => f.status === "full").length / capped.length) * 1000) / 10 : null;
  // Soonest to fill first; full sections after the forecasts, then the rest by how full they are.
  const order = { eta: 0, full: 1, stalled: 2, rare: 2, closed: 2, new: 3, nocap: 4 };
  items.sort((a, b) => (order[a.f.status] - order[b.f.status])
    || ((a.f.etaDay ?? 0) - (b.f.etaDay ?? 0))
    || ((b.f.ratio ?? 0) - (a.f.ratio ?? 0))
    || b.c.enrolledTotal - a.c.enrolledTotal);
  fillItems = items;
  const access = labHasAccess();
  const visible = items.slice(0, access ? 80 : LAB_FREE_ROWS);
  const teaser = access ? [] : items.slice(LAB_FREE_ROWS, LAB_FREE_ROWS + 5);
  labFillRows.clear();
  visible.forEach((item) => labFillRows.set(labRowKey(item.c), item));
  if (labFillSelection && !labFillRows.has(labFillSelection)) labFillSelection = "";
  list.innerHTML = (visible.map(fillRowHTML).join("") || `<div class="notice info">No sections match.</div>`)
    + (teaser.length ? `<div class="dc-teaser" aria-hidden="true" inert>${teaser.map(fillRowHTML).join("")}</div>${labLockHTML("fill")}` : "");
  const count = root.querySelector("[data-fill-count]");
  if (count) count.textContent = items.length > visible.length ? `${visible.length} of ${items.length.toLocaleString("en-US")} rows` : `${items.length} rows`;
  renderLabFillDetail(ctx, items);
}

function renderLabFillDetail(ctx = fillTermContext(), items = fillItems) {
  const panel = $("#community-enrollment-root .fill-detail");
  if (!panel || !ctx) return;
  const selected = labFillSelection ? labFillRows.get(labFillSelection) : null;
  panel.innerHTML = `<div class="dc-detail-inner">${selected ? fillCourseHTML(selected, ctx) : fillOverviewHTML(ctx, items)}${selected ? forecastSectionHTML(selected.c) : forecastNextHTML()}</div>`;
}

function selectLabFillRow(key) {
  if (!labFillRows.has(key) && key !== labFillSelection) return;
  labFillSelection = labFillSelection === key ? "" : key;
  $("#community-enrollment-root .fill-list")?.querySelectorAll(".fill-row").forEach((row) => {
    const on = row.dataset.key === labFillSelection;
    row.classList.toggle("is-selected", on);
    row.setAttribute("aria-selected", String(on));
  });
  renderLabFillDetail();
  const panel = $("#community-enrollment-root .fill-detail");
  if (panel && window.matchMedia("(max-width: 980px)").matches) panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindLabFill(root) {
  const list = root.querySelector(".fill-list");
  list.addEventListener("click", (event) => {
    const row = event.target.closest(".fill-row");
    if (row && !row.closest(".dc-teaser")) selectLabFillRow(row.dataset.key);
  });
  list.addEventListener("dblclick", (event) => {
    const item = labFillRows.get(event.target.closest(".fill-row")?.dataset.key);
    if (item) openCourse(item.c.code, item.c.section?.classId || "");
  });
  list.addEventListener("keydown", (event) => {
    const row = event.target.closest(".fill-row");
    if (!row) return;
    if (event.key === "Enter") {
      const item = labFillRows.get(row.dataset.key);
      if (item) openCourse(item.c.code, item.c.section?.classId || "");
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = event.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      if (next?.classList.contains("fill-row")) {
        next.focus();
        selectLabFillRow(next.dataset.key);
      }
    }
  });
  if ("ResizeObserver" in window) {
    let lastWidth = 0;
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (!width || Math.abs(width - lastWidth) < 8) return;
      const first = !lastWidth;
      lastWidth = width;
      if (!first && fillModel) requestAnimationFrame(() => renderLabFillDetail());
    }).observe(root.querySelector(".fill-detail"));
  }
  root.querySelector(".fill-detail").addEventListener("click", (event) => {
    if (event.target.closest("[data-fill-overview]")) selectLabFillRow(labFillSelection);
    if (event.target.closest("[data-fill-open]")) {
      const item = labFillRows.get(labFillSelection);
      if (item) openCourse(item.c.code, item.c.section?.classId || "");
    }
    const next = event.target.closest("[data-fc-open]");
    if (next) openCourse(next.dataset.fcOpen, next.dataset.fcSection || "");
  });
}

/* ============================================================
 * Lab · My courses: the Lab opens on the sections you take (your schedule) and the ones you
 * follow, each with a plain verdict on seats. One click opens a course page with everything the
 * Lab knows about that section. The campus-wide views sit below, under "Explore campus".
 * ============================================================ */
const LAB_WATCH_KEY = "antivergil-lab-watch-v1";
let labFocus = "";
let labMineQuery = "";
let labMineShown = "";

function labWatchList() {
  try {
    const all = JSON.parse(localStorage.getItem(LAB_WATCH_KEY) || "{}");
    return Array.isArray(all?.[state.term]) ? all[state.term] : [];
  } catch {
    return [];
  }
}

function labSetWatch(key, on) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem(LAB_WATCH_KEY) || "{}") || {}; } catch { all = {}; }
  const list = new Set(Array.isArray(all[state.term]) ? all[state.term] : []);
  if (on) list.add(key); else list.delete(key);
  all[state.term] = [...list];
  try { localStorage.setItem(LAB_WATCH_KEY, JSON.stringify(all)); } catch { /* storage blocked */ }
}

function labScheduleKeys() {
  return new Set((state.schedule || []).map((s) => `${normCode(s.code)}|${s.classId || ""}`));
}

/** Your sections: the schedule first, then the ones you follow. */
function labMineItems() {
  const byKey = new Map(getLabSections().map((c) => [labRowKey(c), c]));
  const out = [];
  const seen = new Set();
  const add = (key, taking) => {
    const c = byKey.get(key);
    if (c && !seen.has(key)) { seen.add(key); out.push({ c, taking }); }
  };
  labScheduleKeys().forEach((key) => add(key, true));
  labWatchList().forEach((key) => add(key, false));
  return out;
}

function labMeetText(s) {
  const days = Array.isArray(s?.days) ? s.days.map((d) => DAY_SHORT[Number(d) - 1] || "").join("") : "";
  const time = s?.startLabel && s?.endLabel ? `${s.startLabel}–${s.endLabel}` : "";
  return [days, time].filter(Boolean).join(" ");
}

/** A plain verdict on a section's seats: tone (full, soon, watch, safe, none), label and note. */
function labVerdict(c) {
  const cap = c.capacityTotal || 0;
  const pct = cap ? Math.round((c.enrolledTotal / cap) * 100) : null;
  const left = Math.max(0, cap - c.enrolledTotal);
  const ctx = fillModel ? fillTermContext() : null;
  const f = ctx && ctx.model ? fillForecast(c, ctx) : null;
  const fc = forecastModel && state.term === forecastModel.term ? forecastSectionRow(String(c.section?.callNumber || "")) : null;
  const chance = fc && fc.enrolled < fc.capacity ? fc.chance : null;
  if (!cap) return { tone: "none", label: "No seat limit", note: "", pct };
  if (pct >= 100) {
    const alt = getLabSections()
      .filter((x) => x.code === c.code && x !== c && x.capacityTotal && x.enrolledTotal < x.capacityTotal)
      .sort((a, b) => (b.capacityTotal - b.enrolledTotal) - (a.capacityTotal - a.enrolledTotal))[0];
    return { tone: "full", label: "Full", note: alt ? `§${sectionLabel(alt.section)} has ${labNumber(alt.capacityTotal - alt.enrolledTotal)} open` : "Watch for drops", pct };
  }
  const eta = f?.status === "eta" ? `Fills ~${f.label}` : "";
  // The section model's chance of being full at the drop deadline decides when there is one;
  // the course's usual fill date only adds when.
  if (chance != null) {
    if (chance >= 60) return { tone: "soon", label: eta || "Likely to fill", note: `${chance}% chance it fills`, pct };
    if (chance >= 25 || pct >= 90) return { tone: "watch", label: pct >= 90 ? "Nearly full" : "May fill", note: pct >= 90 ? `${labSeats(left)} left · ${chance}% chance it fills` : `${chance}% chance it fills`, pct };
    return { tone: "safe", label: "Seats open", note: `${labNumber(left)} open · ${chance}% chance it fills`, pct };
  }
  if (eta) return { tone: f.remaining <= 7 ? "soon" : "watch", label: eta, note: `${labSeats(left)} left`, pct };
  if (pct >= 90) return { tone: "soon", label: "Nearly full", note: `${labSeats(left)} left`, pct };
  if (f && ["rare", "closed", "stalled"].includes(f.status)) return { tone: "safe", label: f.label, note: `${labSeats(left)} open`, pct };
  return { tone: "safe", label: "Seats open", note: `${labNumber(left)} of ${labNumber(cap)} open`, pct };
}

const labSeats = (n) => `${labNumber(n)} seat${n === 1 ? "" : "s"}`;

function labDropText(c) {
  const an = enrollAnalysis(c);
  if (!an || !an.hasPostStart || an.ended || an.lowSample) return "";
  return `${Math.round(an.rate * 100)}% drop-off`;
}

const labBarHTML = (pct, tone = "") => `<span class="lm-bar${tone ? ` is-${tone}` : ""}"><i style="width:${Math.min(100, pct || 0)}%"></i></span>`;
const labVerdictHTML = (v, extra = "") => `<p class="lm-verdict"><span class="lm-dot"></span><b>${esc(v.label)}</b>${v.note ? `<small>${esc(v.note)}</small>` : ""}${extra ? `<small class="lm-extra">${esc(extra)}</small>` : ""}</p>`;

// My courses card: what the course is (code, title, when and who) on top, and the seat status in a
// tinted panel at the bottom, so the cards of a row line up and the ring reads as "how full".
function labMineCardHTML({ c, taking }) {
  const v = labVerdict(c);
  const key = labRowKey(c);
  const meta = [labMeetText(c.section), displayInstructorName(c.section?.instructor || "")].filter(Boolean);
  const drop = labDropText(c);
  const corner = taking
    ? `<span class="lm-tag">Taking</span>`
    : `<button type="button" class="lm-unwatch" data-lm-unwatch="${esc(key)}" title="Stop following" aria-label="Stop following">×</button>`;
  const title = labNiceTitle(c.title);
  return `<article class="lm-card is-${v.tone}" data-lm-open="${esc(key)}" tabindex="0" role="button" aria-label="${esc(c.code)} ${esc(title)}">
    <div class="lm-id">
      <header><span class="lm-code">${esc(c.code)}<em>Section ${esc(sectionLabel(c.section))}</em></span>${corner}</header>
      <b class="lm-title" title="${esc(title)}">${esc(title)}</b>
      ${meta.length ? `<p class="lm-meta" title="${esc(meta.join(" · "))}">${meta.map((part) => `<span>${esc(part)}</span>`).join("")}</p>` : ""}
    </div>
    <div class="lm-status">${labRingHTML(v.pct, "full")}${labVerdictHTML(v, drop)}</div>
  </article>`;
}

/** Course titles arrive in capitals or cut short; show them the way people write them. */
function labNiceTitle(title) {
  const text = String(title || "").trim().replace(/\s+[a-z]$/, "");
  if (text !== text.toUpperCase()) return text;
  const small = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);
  return text.toLowerCase().replace(/[a-z][a-z'&]*/g, (word, at) => {
    if (/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/.test(word)) return word.toUpperCase();
    if (at > 0 && small.has(word)) return word;
    return word[0].toUpperCase() + word.slice(1);
  });
}

/** An activity-style ring: how full the section is, with the percent inside. */
/** The seat ring; a caption (such as "full") goes under the number so the percent says what it counts. */
function labRingHTML(pct, caption = "") {
  const r = 19;
  const len = 2 * Math.PI * r;
  const p = pct == null ? 0 : Math.min(100, Math.max(0, pct));
  const value = pct == null ? "—" : `${pct}<small>%</small>`;
  const label = caption && pct != null ? `<span class="lm-ring-num">${value}</span><i>${esc(caption)}</i>` : value;
  return `<span class="lm-ring${caption && pct != null ? " has-caption" : ""}" aria-hidden="true"><svg viewBox="0 0 48 48"><circle class="lm-ring-track" cx="24" cy="24" r="${r}"/>${p > 0 ? `<circle class="lm-ring-fill" cx="24" cy="24" r="${r}" stroke-dasharray="${((p / 100) * len).toFixed(1)} ${len.toFixed(1)}"/>` : ""}</svg><b>${label}</b></span>`;
}

function labMineSearchHTML() {
  const q = labMineQuery.trim().toLowerCase();
  if (q.length < 2) return "";
  const mine = new Set(labMineItems().map(({ c }) => labRowKey(c)));
  const hits = getLabSections()
    .filter((c) => !mine.has(labRowKey(c)) && `${c.code} ${c.title} ${c.section?.instructor || ""}`.toLowerCase().includes(q))
    .sort((a, b) => a.code.localeCompare(b.code) || sectionLabel(a.section).localeCompare(sectionLabel(b.section), undefined, { numeric: true }))
    .slice(0, 7);
  if (!hits.length) return `<div class="lm-hits"><p class="lm-none">No section matches “${esc(labMineQuery.trim())}”.</p></div>`;
  return `<div class="lm-hits" role="listbox">${hits.map((c) => {
    const v = labVerdict(c);
    return `<button type="button" role="option" data-lm-watch="${esc(labRowKey(c))}"><span><b>${esc(c.code)} §${esc(sectionLabel(c.section))}</b> ${esc(labNiceTitle(c.title))}</span><em class="is-${v.tone}">${esc(v.label)}</em><i aria-hidden="true">Follow</i></button>`;
  }).join("")}</div>`;
}

function labMineHomeHTML() {
  const order = { full: 0, soon: 1, watch: 2, safe: 3, none: 4 };
  const items = labMineItems().map((item) => ({ ...item, tone: labVerdict(item.c).tone }))
    .sort((a, b) => (b.taking - a.taking) || order[a.tone] - order[b.tone]);
  const mine = new Set(items.map(({ c }) => labRowKey(c)));
  const filling = getLabSections()
    .filter((c) => c.capacityTotal >= 10 && !mine.has(labRowKey(c)) && c.enrolledTotal < c.capacityTotal && c.enrolledTotal / c.capacityTotal >= 0.9)
    .filter((c) => state.dailyDept === "all" || c.code.split(/\s+/)[0].toUpperCase() === state.dailyDept)
    .sort((a, b) => b.enrolledTotal / b.capacityTotal - a.enrolledTotal / a.capacityTotal || b.enrolledTotal - a.enrolledTotal)
    .slice(0, 5);
  const o = labOverview;
  const stat = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`;
  const cards = items.length
    ? `<div class="lm-grid">${items.map(labMineCardHTML).join("")}</div>`
    : `<div class="lm-empty"><b>No courses yet</b><span>Add sections to your schedule in Browse, or follow one with the search above. Each shows up here with its seat odds.</span></div>`;
  const fillingHTML = filling.length ? `<section class="lm-filling">
      <h3>Filling fast${state.dailyDept !== "all" ? ` in ${esc(state.dailyDept)}` : ""}</h3>
      <ul>${filling.map((c) => `<li>
        <button type="button" class="lm-fill-open" data-lm-open="${esc(labRowKey(c))}"><b>${esc(c.code)} §${esc(sectionLabel(c.section))}</b><span>${esc(labNiceTitle(c.title))}</span></button>
        <em>${Math.round((c.enrolledTotal / c.capacityTotal) * 100)}%</em>
        <button type="button" class="lm-follow" data-lm-watch="${esc(labRowKey(c))}">Follow</button>
      </li>`).join("")}</ul>
    </section>` : "";
  return `
    <header class="lm-head">
      <div><h2>My courses</h2><span>${esc(termLabel(state.term))}</span></div>
      <label class="lm-add">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg>
        <input type="search" data-lm-search placeholder="Follow a section" value="${esc(labMineQuery)}" autocomplete="off" aria-label="Follow a section by code, title or instructor">
      </label>
    </header>
    <div class="lm-search-slot">${labMineSearchHTML()}</div>
    ${cards}
    ${fillingHTML}
    <section class="lm-explore">
      <h3>Explore campus <span>${esc(o && o.dept !== "all" ? o.dept : "All departments")}</span></h3>
      <div class="lm-stats">
        ${stat("Enrolled", o ? labNumber(o.enrolled) : "—")}
        ${stat("Seats filled", o?.capacity ? `${o.fillPct}%` : "—")}
        ${stat("Open seats", o?.openSeats != null ? labNumber(o.openSeats) : "—")}
      </div>
      <div class="lm-views">${LAB_HOME_VIEWS.map(([tab, name, text]) => `<button type="button" data-home-tab="${tab}"><i class="lm-view-icon" data-lm-icon="${tab}" aria-hidden="true"></i><b>${name}</b><span>${text}</span></button>`).join("")}</div>
    </section>`;
}

function labFocusHTML(c, box) {
  const v = labVerdict(c);
  const key = labRowKey(c);
  const an = enrollAnalysis(c);
  const taking = labScheduleKeys().has(key);
  const following = labWatchList().includes(key);
  const cap = c.capacityTotal || 0;
  const point = (p) => (p ? labNumber(p.e) : "—");
  const where = c.section?.location ? String(c.section.location).split(",")[0] : "";
  const sub = [displayInstructorName(c.section?.instructor || ""), labMeetText(c.section), where].filter(Boolean).join(" · ");
  const w = Math.max(300, Math.round((box.clientWidth || 760) * 0.56) - 40);
  const curve = sparklineSVG(c.series, w, 200, `${c.code}lm`, true);
  const forecast = forecastSectionHTML(c);
  const siblings = getLabSections().filter((x) => x.code === c.code)
    .sort((a, b) => sectionLabel(a.section).localeCompare(sectionLabel(b.section), undefined, { numeric: true }));
  const sibs = siblings.length > 1 ? `<section class="lm-panel lm-sibs"><h3>Every section of ${esc(c.code)}</h3>${siblings.map((x) => {
    const sv = labVerdict(x);
    const on = x === c;
    const line = [labMeetText(x.section), displayInstructorName(x.section?.instructor || "")].filter(Boolean).join(" · ");
    return `<button type="button" class="lm-sib${on ? " is-on" : ""}" data-lm-open="${esc(labRowKey(x))}"${on ? ` aria-current="true"` : ""}><b>§${esc(sectionLabel(x.section))}</b><span>${esc(line)}</span>${labBarHTML(sv.pct, sv.tone)}<em class="is-${sv.tone}">${esc(sv.label)}</em></button>`;
  }).join("")}</section>` : "";
  const after = an && an.hasPostStart
    ? `<dl class="lm-kv"><div><dt>First day</dt><dd>${point(an.start)}</dd></div><div><dt>Week 2</dt><dd>${point(an.week2)}</dd></div><div><dt>Latest</dt><dd>${point(an.end)}</dd></div><div><dt>Drop-off</dt><dd>${an.ended || an.lowSample ? "—" : `${Math.round(an.rate * 100)}%`}</dd></div></dl>`
    : `<p class="lm-note">Classes have not started yet${an?.deadline ? `. Drop deadline ${esc(labDateLabel(an.deadline))}` : ""}.</p>`;
  const follow = taking ? "" : following
    ? `<button type="button" data-lm-unwatch="${esc(key)}">Following</button>`
    : `<button type="button" data-lm-watch="${esc(key)}">Follow</button>`;
  return `
    <div class="lm-crumbs"><button type="button" data-lm-back><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>My courses</button></div>
    <header class="lm-focus-head is-${v.tone}">
      <div class="lm-focus-title">
        <span class="lm-code">${esc(c.code)}<em>Section ${esc(sectionLabel(c.section))}</em>${taking ? ` <span class="lm-tag">Taking</span>` : ""}</span>
        <h2>${esc(labNiceTitle(c.title))}</h2>
        ${sub ? `<p>${esc(sub)}</p>` : ""}
      </div>
      <div class="lm-focus-verdict">
        ${labRingHTML(v.pct)}
        <div>${labVerdictHTML(v)}<span class="lm-seats">${cap ? `${labNumber(c.enrolledTotal)} of ${labNumber(cap)} seats taken` : "No seat limit"}</span></div>
      </div>
      <div class="lm-actions">
        <button type="button" class="av-ask lm-primary" data-ai-ask="course-seat" data-code="${esc(c.code)}" data-call="${esc(c.section?.callNumber || "")}" title="${AI_ASK_TITLE}">${AI_ASK_ICON}Will I get a seat?</button>
        ${follow}
        <button type="button" data-lm-course="${esc(key)}">Course page</button>
      </div>
    </header>
    <div class="lm-focus-grid">
      <section class="lm-panel lm-curve"><h3>Enrollment so far</h3>${curve || `<p class="lm-note">Not enough snapshots to draw a curve.</p>`}</section>
      <div class="lm-side">
        ${forecast ? `<div class="lm-panel lm-forecast">${forecast}</div>` : ""}
        <section class="lm-panel"><h3>After classes start</h3>${after}</section>
      </div>
    </div>
    ${sibs}`;
}

function renderLabMine(box) {
  if (!fillModel) loadFillModel().then((m) => { if (m && labActiveTab === "home") renderLabHome(); });
  if (!forecastModel) loadForecastModel().then((m) => { if (m && labActiveTab === "home") renderLabHome(); });
  const focus = labFocus ? getLabSections().find((c) => labRowKey(c) === labFocus) : null;
  if (labFocus && !focus) labFocus = "";
  box.classList.toggle("is-lm-focus", Boolean(focus));
  // Cards rise in when a page first opens, not on every refresh of the same page.
  const view = focus ? labFocus : "home";
  if (view !== labMineShown) {
    labMineShown = view;
    box.classList.remove("is-entering");
    void box.offsetWidth;
    box.classList.add("is-entering");
    clearTimeout(box.lmEnterTimer);
    box.lmEnterTimer = setTimeout(() => box.classList.remove("is-entering"), 900);
  }
  box.innerHTML = focus ? labFocusHTML(focus, box) : labMineHomeHTML();
  if (focus) bindSparklines(box);
  // The Explore tiles borrow the sidebar's icons.
  box.querySelectorAll("[data-lm-icon]").forEach((icon) => {
    const tab = document.querySelector(`#community-enrollment-root .dc-tabs > [data-dc-tab="${icon.dataset.lmIcon}"]`);
    const mask = tab ? getComputedStyle(tab).getPropertyValue("--lab-icon").trim() : "";
    if (mask) icon.style.setProperty("--lab-icon", mask);
  });
  if (box.dataset.lmBound) return;
  box.dataset.lmBound = "1";
  const top = () => box.closest(".dc-console")?.scrollTo?.({ top: 0 });
  box.addEventListener("input", (event) => {
    const input = event.target.closest("[data-lm-search]");
    if (!input) return;
    labMineQuery = input.value;
    const slot = box.querySelector(".lm-search-slot");
    if (slot) slot.innerHTML = labMineSearchHTML();
  });
  box.addEventListener("click", (event) => {
    const t = event.target;
    const watch = t.closest("[data-lm-watch]");
    if (watch) {
      labSetWatch(watch.dataset.lmWatch, true);
      if (watch.closest(".lm-hits")) labMineQuery = "";
      toast("Following this section.");
      renderLabHome();
      return;
    }
    const unwatch = t.closest("[data-lm-unwatch]");
    if (unwatch) {
      labSetWatch(unwatch.dataset.lmUnwatch, false);
      renderLabHome();
      return;
    }
    const course = t.closest("[data-lm-course]");
    if (course) {
      const c = getLabSections().find((x) => labRowKey(x) === course.dataset.lmCourse);
      if (c) openCourse(c.code, c.section?.classId || "");
      return;
    }
    if (t.closest("[data-lm-back]")) {
      labFocus = "";
      renderLabHome();
      top();
      return;
    }
    if (t.closest("[data-ai-ask], [data-home-tab]")) return;
    const open = t.closest("[data-lm-open]");
    if (open) {
      labFocus = open.dataset.lmOpen;
      renderLabHome();
      top();
    }
  });
  box.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (!event.target.matches?.("article[data-lm-open]")) return;
    event.preventDefault();
    event.target.click();
  });
}
