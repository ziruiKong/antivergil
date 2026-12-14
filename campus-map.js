/* Map page: the Lab's massing model of campus (data/campus-lab.json, OpenStreetMap footprints,
 * heights, streets, footpaths and lawns), coloured as a map, with your classes pinned on it and the
 * walk between them traced along real streets and paths. Teaching buildings are drawn in full; the rest of campus and the city stand behind them in pale tones, and the
 * view is fixed: one still picture per campus, no zooming or panning.
 *
 * Speaks the same window API the page used before:
 *   renderCampusModel(), focusCampusModel(name), updateCampusCourseTargets(targets, { route }),
 *   updateCampusLivePoints(points), the "campus-route" event, CAMPUS_ROUTE_RESULT, CAMPUS_MODEL_INITIALIZED.
 */
(() => {
  const ORIGIN = { lat: 40.80795, lng: -73.96215 };
  const GRID = (29 * Math.PI) / 180;
  const KX = Math.cos((ORIGIN.lat * Math.PI) / 180) * 111320;
  const KY = 110540;
  const TILT = 0.6;
  const ZK = 0.9;
  const WALK_SPEED = 80; // metres per minute, an unhurried walk between classes
  const NS = "http://www.w3.org/2000/svg";

  // Materials: Columbia's red brick with copper-green roofs, its limestone landmarks, a few glass
  // buildings, and the city around campus in warm greys.
  const LIMESTONE = new Set(["low", "butler", "buell", "earl", "casaitaliana", "pulitzer", "philosophy", "kent", "hamilton"]);
  const GLASS = new Set(["uris", "nwc", "milstein", "lerner", "kraft", "schapiro", "cs", "greenesci", "lenfest", "forum", "kravis", "geffen", "diana"]);
  const PALETTE = {
    brick: { lit: [194, 136, 112], roof: [178, 208, 194] },
    // Other university buildings: a pale stone that sits behind the teaching buildings.
    campus: { lit: [221, 208, 194], roof: [232, 228, 219] },
    limestone: { lit: [231, 222, 202], roof: [214, 205, 186] },
    glass: { lit: [171, 191, 205], roof: [205, 216, 222] },
    yours: { lit: [190, 58, 82], roof: [214, 92, 112] },
    selected: { lit: [232, 170, 62], roof: [248, 200, 104] },
  };

  const S = {
    data: null,
    loading: null,
    area: "",
    turn: 0, // fixed view
    selected: "",
    selectedIds: new Set(),
    targets: [],
    route: [],
    live: [],
    scene: null,
    graphs: {},
    built: false,
    size: [0, 0],
    areaPicked: false,
  };
  window.CAMPUS_ROUTE_RESULT = window.CAMPUS_ROUTE_RESULT || { legs: [], meters: 0, minutes: 0 };

  const $ = (sel) => document.querySelector(sel);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")})`;
  const norm = (s) => String(s || "").toLowerCase().replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
  const project = (lat, lng) => {
    const x = (lng - ORIGIN.lng) * KX;
    const y = (lat - ORIGIN.lat) * KY;
    return [x * Math.cos(GRID) - y * Math.sin(GRID), x * Math.sin(GRID) + y * Math.cos(GRID)];
  };
  const pairs = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
  const centre = (ring) => ring.reduce((s, q) => [s[0] + q[0] / ring.length, s[1] + q[1] / ring.length], [0, 0]);
  const ringArea = (ring) => ring.reduce((sum, q, j) => sum + q[0] * ring[(j + 1) % ring.length][1] - ring[(j + 1) % ring.length][0] * q[1], 0);
  const inside = ([x, y], ring) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const nearestOnSegment = (p, a, b) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
    const q = [a[0] + dx * t, a[1] + dy * t];
    return { q, t, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
  };

  /* ---------- data ---------- */
  function load() {
    if (S.data) return Promise.resolve(S.data);
    S.loading ||= fetch("data/campus-lab.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => {
        if (!raw) return null;
        const placeOf = new Map();
        for (const [key, place] of Object.entries(raw.places)) place.ids.forEach((id) => placeOf.set(id, key));
        const areas = {};
        for (const [key, a] of Object.entries(raw.areas)) {
          const roads = (a.roads || []).map(([name, kind, flat]) => ({ name, kind, line: pairs(flat) }));
          const grounds = campusBlocks(roads);
          const buildings = a.buildings.map(([id, name, height, flat]) => {
            const ring = pairs(flat);
            const c = centre(ring);
            const place = placeOf.get(id) || "";
            const campus = Boolean(place) || grounds.some((g) => inside(c, g));
            const material = place && LIMESTONE.has(place) ? "limestone" : place && GLASS.has(place) ? "glass" : campus ? "brick" : "";
            const label = place ? raw.places[place].label : name || "";
            return { id, name: name || "", label, height, ring, c, place, campus, material };
          });
          areas[key] = {
            key,
            label: a.label,
            box: a.box,
            buildings,
            roads,
            paths: (a.paths || []).map(([kind, flat]) => ({ kind, line: pairs(flat) })),
            greens: (a.greens || []).map(([kind, flat]) => ({ kind, ring: pairs(flat) })),
            grounds,
          };
        }
        S.data = { areas, places: raw.places, placeOf };
        return S.data;
      })
      .catch(() => null);
    return S.loading;
  }

  /** The campus blocks, between the street centre lines that bound them (the grid is axis-aligned):
   * Columbia from Broadway to Amsterdam, 114th to 120th; Barnard from Claremont to Broadway, 116th
   * to 120th; Teachers College from Broadway to Amsterdam, 120th to 121st. Inset to the kerb. */
  function campusBlocks(roads) {
    const at = (name, axis) => {
      const values = roads.filter((r) => r.name === name).flatMap((r) => r.line.map((q) => q[axis])).sort((x, y) => x - y);
      return values.length ? values[Math.floor(values.length / 2)] : null;
    };
    const u = { claremont: at("Claremont Ave", 0), broadway: at("Broadway", 0), amsterdam: at("Amsterdam Ave", 0) };
    const v = { s114: at("W 114th St", 1), s116: at("W 116th St", 1), s120: at("W 120th St", 1), s121: at("W 121st St", 1) };
    const block = (west, east, south, north) => {
      if ([west, east, south, north].some((x) => x == null)) return null;
      const [w0, e0, s0, n0] = [west + 9, east - 9, south + 7, north - 7];
      return [[w0, s0], [e0, s0], [e0, n0], [w0, n0]];
    };
    return [
      block(u.broadway, u.amsterdam, v.s114, v.s120),
      block(u.claremont, u.broadway, v.s116, v.s120),
      block(u.broadway, u.amsterdam, v.s120, v.s121),
    ].filter(Boolean);
  }

  function areaOfPoint(p) {
    for (const a of Object.values(S.data.areas)) {
      const [u0, v0, u1, v1] = a.box;
      if (p[0] >= u0 && p[0] <= u1 && p[1] >= v0 && p[1] <= v1) return a.key;
    }
    return "";
  }

  const GENERIC = new Set(["hall", "halls", "building", "center", "centre", "library", "laboratories", "laboratory", "lab", "labs", "the", "of", "for", "and", "memorial", "school", "house", "extension", "annex", "tc"]);
  const words = (s) => norm(s).split(" ").filter((t) => t && !GENERIC.has(t));
  const likeness = (a, b) => {
    const A = words(a);
    const B = words(b);
    if (!A.length || !B.length) return 0;
    const shared = A.filter((t) => B.includes(t)).length;
    return shared / new Set([...A, ...B]).size;
  };

  /** The building a target or stop stands for: by name first (teaching buildings before others),
   * then the footprint under its point. */
  function findBuilding(name, lat, lng) {
    const all = Object.values(S.data.areas).flatMap((a) => a.buildings.map((b) => ({ a, b })));
    let named = null;
    let score = 0.5;
    if (norm(name)) {
      for (const entry of all) {
        const k = Math.max(likeness(name, entry.b.label), likeness(name, entry.b.name)) + (entry.b.place ? 0.01 : 0);
        if (k > score) { score = k; named = entry; }
      }
    }
    if (named && (named.b.place || !Number.isFinite(lat))) return named;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const p = project(lat, lng);
      const under = all.find(({ b }) => inside(p, b.ring));
      if (under) return under;
      let best = null;
      let dist = 70;
      for (const entry of all) {
        const d = Math.hypot(entry.b.c[0] - p[0], entry.b.c[1] - p[1]);
        if (d < dist) { dist = d; best = entry; }
      }
      if (best) return best;
    }
    return named || null;
  }

  /** Every footprint of the building (a teaching place can be several OSM shapes). */
  function partsOf(entry) {
    if (!entry) return [];
    const { a, b } = entry;
    return b.place ? a.buildings.filter((x) => x.place === b.place) : [b];
  }

  /* ---------- walking network ---------- */
  function graphFor(area) {
    if (S.graphs[area.key]) return S.graphs[area.key];
    const nodes = [];
    const index = new Map();
    const adj = [];
    const node = (p) => {
      const key = `${Math.round(p[0])},${Math.round(p[1])}`;
      let i = index.get(key);
      if (i == null) {
        i = nodes.length;
        index.set(key, i);
        nodes.push([Math.round(p[0]), Math.round(p[1])]);
        adj.push([]);
      }
      return i;
    };
    const link = (i, j) => {
      if (i === j) return;
      const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]);
      adj[i].push([j, d]);
      adj[j].push([i, d]);
    };
    const segs = [];
    const lines = [...area.roads.map((r) => r.line), ...area.paths.map((p) => p.line)];
    for (const line of lines) {
      for (let i = 1; i < line.length; i += 1) {
        const a = node(line[i - 1]);
        const b = node(line[i]);
        if (a === b) continue;
        link(a, b);
        segs.push([a, b]);
      }
    }
    // Footpaths stop at the kerb, metres short of the street centre line: tie each loose end to
    // the nearest segment within 16 m by splitting it there.
    const loose = adj.map((list, i) => (list.length === 1 ? i : -1)).filter((i) => i >= 0);
    for (const i of loose) {
      let best = null;
      for (const s of segs) {
        if (s[0] === i || s[1] === i) continue;
        const hit = nearestOnSegment(nodes[i], nodes[s[0]], nodes[s[1]]);
        if (hit.d < 16 && (!best || hit.d < best.hit.d)) best = { s, hit };
      }
      if (!best) continue;
      const m = node(best.hit.q);
      link(i, m);
      if (m !== best.s[0] && m !== best.s[1]) {
        link(best.s[0], m);
        link(m, best.s[1]);
        segs.push([best.s[0], m], [m, best.s[1]]);
      }
    }
    S.graphs[area.key] = { nodes, adj, segs };
    return S.graphs[area.key];
  }

  /** Ways into the network from a building: the nearest points on the network to its walls. */
  function doorsOf(graph, parts) {
    const ring = parts.flatMap((b) => b.ring);
    const c = centre(ring);
    const found = [];
    for (const s of graph.segs) {
      const a = graph.nodes[s[0]];
      const b = graph.nodes[s[1]];
      let best = null;
      for (const q of ring) {
        const hit = nearestOnSegment(q, a, b);
        if (!best || hit.d < best.d) best = { ...hit, from: q };
      }
      if (best.d < 40) found.push({ s, ...best });
    }
    found.sort((x, y) => x.d - y.d);
    const doors = found.slice(0, 6);
    if (!doors.length) return { c, doors: [] };
    return { c, doors };
  }

  function shortestWalk(graph, from, to) {
    const n = graph.nodes.length;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const startDoor = new Int32Array(n).fill(-1);
    const heap = [];
    const push = (d, i) => {
      heap.push([d, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };
    from.doors.forEach((door, di) => {
      for (const end of door.s) {
        const d = door.d + Math.hypot(door.q[0] - graph.nodes[end][0], door.q[1] - graph.nodes[end][1]);
        if (d < dist[end]) { dist[end] = d; startDoor[end] = di; push(d, end); }
      }
    });
    while (heap.length) {
      const [d, i] = pop();
      if (d > dist[i]) continue;
      for (const [j, w] of graph.adj[i]) {
        if (d + w < dist[j]) {
          dist[j] = d + w;
          prev[j] = i;
          startDoor[j] = startDoor[i];
          push(dist[j], j);
        }
      }
    }
    let best = null;
    to.doors.forEach((door) => {
      for (const end of door.s) {
        if (!Number.isFinite(dist[end])) continue;
        const d = dist[end] + door.d + Math.hypot(door.q[0] - graph.nodes[end][0], door.q[1] - graph.nodes[end][1]);
        if (!best || d < best.d) best = { d, end, door };
      }
    });
    if (!best) return null;
    const chain = [];
    for (let i = best.end; i >= 0; i = prev[i]) chain.push(graph.nodes[i]);
    chain.reverse();
    const first = from.doors[startDoor[best.end]];
    const points = [first.from, first.q, ...chain, best.door.q, best.door.from];
    return { cost: best.d, points };
  }

  function computeRoute() {
    const stops = (S.route || []).map((stop) => {
      const entry = findBuilding(stop.name, stop.lat, stop.lng);
      const p = entry ? entry.b.c : Number.isFinite(stop.lat) && Number.isFinite(stop.lng) ? project(stop.lat, stop.lng) : null;
      return { ...stop, entry, p, area: entry?.a.key || (p ? areaOfPoint(p) : "") };
    });
    const result = { legs: [], meters: 0, minutes: 0 };
    const paths = [];
    const doors = [];
    for (let i = 1; i < stops.length; i += 1) {
      const from = stops[i - 1];
      const to = stops[i];
      const same = from.name === to.name;
      let meters = from.p && to.p ? Math.hypot(to.p[0] - from.p[0], to.p[1] - from.p[1]) * 1.3 : 0;
      let offMap = from.area !== to.area || !from.entry || !to.entry;
      if (!same && !offMap) {
        const area = S.data.areas[from.area];
        const graph = graphFor(area);
        const a = doorsOf(graph, partsOf(from.entry));
        const b = doorsOf(graph, partsOf(to.entry));
        const walk = a.doors.length && b.doors.length ? shortestWalk(graph, a, b) : null;
        if (walk) {
          meters = walk.cost;
          paths.push({ area: area.key, points: walk.points });
          doors.push({ area: area.key, p: walk.points[0], n: i }, { area: area.key, p: walk.points.at(-1), n: i + 1 });
        } else offMap = true;
      }
      if (same) meters = 0;
      result.legs.push({
        from: from.label || from.name, to: to.label || to.name,
        fromBuilding: from.name, toBuilding: to.name,
        meters: Math.round(meters / 10) * 10,
        minutes: same ? 0 : Math.max(1, Math.round(meters / WALK_SPEED)),
        offMap,
        sameBuilding: same,
      });
      result.meters += meters;
    }
    result.meters = Math.round(result.meters / 10) * 10;
    result.minutes = result.legs.reduce((sum, leg) => sum + leg.minutes, 0);
    // One marker per stop, numbered in the order of the day.
    const marks = new Map();
    for (const d of doors) if (!marks.has(d.n)) marks.set(d.n, d);
    if (stops.length > 1) stops.forEach((s, idx) => {
      if (!marks.has(idx + 1) && s.entry) marks.set(idx + 1, { area: s.area, p: s.entry.b.c, n: idx + 1 });
    });
    S.routeDraw = { paths, marks: [...marks.values()] };
    window.CAMPUS_ROUTE_RESULT = result;
    window.dispatchEvent(new CustomEvent("campus-route", { detail: result }));
  }

  /* ---------- scene ---------- */
  function fitScene(area, w, h) {
    const core = area.buildings.filter((b) => b.place);
    const shown = core.length ? core : area.buildings;
    const us = shown.flatMap((b) => b.ring.map((q) => q[0]));
    const vs = shown.flatMap((b) => b.ring.map((q) => q[1]));
    // Frame at least 300 m of ground, so a campus with few teaching buildings is not shown too close.
    const M = 30;
    const MIN = 300;
    let [u0, v0, u1, v1] = [Math.min(...us) - M, Math.min(...vs) - M, Math.max(...us) + M, Math.max(...vs) + M];
    if (u1 - u0 < MIN) { const c = (u0 + u1) / 2; [u0, u1] = [c - MIN / 2, c + MIN / 2]; }
    if (v1 - v0 < MIN) { const c = (v0 + v1) / 2; [v0, v1] = [c - MIN / 2, c + MIN / 2]; }
    const pad = 24;
    // Extra room below the model, so it does not run into the bottom edge and the campus switch.
    const padB = Math.round(Math.max(64, h * 0.12));
    const fitAt = (deg, W = w, H = h, below = padB) => {
      const angle = (deg * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const rot = ([u, v]) => [u * cos - v * sin, u * sin + v * cos];
      const plate = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(rot);
      const minX = Math.min(...plate.map((p) => p[0]));
      const maxX = Math.max(...plate.map((p) => p[0]));
      const minY = Math.min(...plate.map((p) => p[1]));
      const maxY = Math.max(...plate.map((p) => p[1]));
      let rise = 0;
      for (const b of shown) for (const q of b.ring) rise = Math.max(rise, b.height * ZK - (maxY - rot(q)[1]) * TILT);
      const s = Math.min((W - pad * 2) / (maxX - minX), (H - pad - below) / (rise + (maxY - minY) * TILT));
      return { rot, minX, maxX, minY, maxY, rise, s };
    };
    // One viewing angle per campus whatever the window: chosen once for a desktop-sized frame, so the
    // view never turns when the window or the side panel changes size.
    const deg = [-80, -66, -52, -38, -24, -10].map((d) => ({ d: d + S.turn * 90, s: fitAt(d + S.turn * 90, 1104, 732, pad).s })).sort((a, b) => b.s - a.s)[0].d;
    const fit = fitAt(deg);
    const left = (w - (fit.maxX - fit.minX) * fit.s) / 2;
    const modelH = Math.max(0, fit.rise * fit.s) + (fit.maxY - fit.minY) * TILT * fit.s;
    const top = (h - padB + pad - modelH) / 2 + Math.max(0, fit.rise * fit.s);
    const screen = ([u, v], z = 0) => {
      const [x, y] = fit.rot([u, v]);
      return [left + (x - fit.minX) * fit.s, top + (fit.maxY - y) * TILT * fit.s - z * ZK * fit.s];
    };
    return { ...fit, screen, w, h };
  }

  const P = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  function staticImage(area, fit) {
    const { screen, rot, s, w, h } = fit;
    const W = w;
    const H = h;
    const ox = 0;
    const oy = 0;
    const sc = (q, z) => { const [x, y] = screen(q, z); return [x + ox, y + oy]; };
    let out = `<rect width="${W}" height="${H}" fill="#e9e5dc"/>`;
    for (const g of area.grounds) out += `<polygon points="${P(g.map((q) => sc(q)))}" fill="#f3efe6"/>`;
    const GREEN = { g: "#cfe0b6", k: "#c7dcae", p: "#bcd7a1" };
    for (const g of area.greens) out += `<polygon points="${P(g.ring.map((q) => sc(q)))}" fill="${GREEN[g.kind] || GREEN.g}" stroke="#b5cb98" stroke-width=".7" stroke-linejoin="round"/>`;
    // Streets: a kerb line, then the carriageway; avenues widest.
    const ROAD_W = { 3: 22, 2: 13, 1: 8 };
    let kerbs = "";
    let roads = "";
    for (const r of area.roads) {
      const pts = P(r.line.map((q) => sc(q)));
      const width = ROAD_W[r.kind] * s;
      kerbs += `<polyline points="${pts}" stroke="#d3cdc1" stroke-width="${(width + 2.2).toFixed(1)}"/>`;
      roads += `<polyline points="${pts}" stroke="${r.kind === 1 ? "#f7f3ea" : "#fdfcf9"}" stroke-width="${width.toFixed(1)}"/>`;
    }
    // Footpaths and steps across campus, and service lanes.
    let paths = "";
    for (const p of area.paths) {
      const pts = P(p.line.map((q) => sc(q)));
      if (p.kind === "v") paths += `<polyline points="${pts}" stroke="#f6f3ec" stroke-width="${(4.5 * s).toFixed(1)}"/>`;
      else if (p.kind === "s") paths += `<polyline points="${pts}" stroke="#d9ccb5" stroke-width="${Math.max(1.6, 2.6 * s).toFixed(1)}" stroke-dasharray="1.2 1.2"/>`;
      else paths += `<polyline points="${pts}" stroke="#faf6ee" stroke-width="${Math.max(1.4, 2.4 * s).toFixed(1)}"/>`;
    }
    out += `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${kerbs}${roads}<g stroke-opacity=".95">${paths}</g></g>`;

    // Street names along each street's longest visible run.
    const labels = new Map();
    for (const r of area.roads) {
      const line = r.line.map((q) => sc(q));
      for (let i = 1; i < line.length; i += 1) {
        const [ax, ay] = line[i - 1];
        const [bx, by] = line[i];
        const len = Math.hypot(bx - ax, by - ay);
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        if (mx < 0 || mx > W || my < 0 || my > H) continue;
        const best = labels.get(r.name);
        if (!best || len > best.len) labels.set(r.name, { len, mx, my, deg: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI });
      }
    }
    let names = "";
    for (const [name, l] of labels) {
      if (l.len < name.length * 6) continue;
      const deg = l.deg > 90 ? l.deg - 180 : l.deg < -90 ? l.deg + 180 : l.deg;
      names += `<text transform="translate(${l.mx.toFixed(1)} ${l.my.toFixed(1)}) rotate(${deg.toFixed(1)})" dy="3.4">${esc(name)}</text>`;
    }
    out += `<g fill="#7d7568" font-family="Inter,'Segoe UI',system-ui,sans-serif" font-size="10" font-style="italic" font-weight="500" letter-spacing=".03em" text-anchor="middle" paint-order="stroke" stroke="#fdfcf9" stroke-width="2.6">${names}</g>`;

    // Buildings: soft shadows falling north-east, then the blocks far to near.
    const items = area.buildings.map((b) => {
      const base = b.ring.map((q) => sc(q));
      if (base.every(([x]) => x < -10) || base.every(([x]) => x > W + 10) || base.every(([, y]) => y < -60) || base.every(([, y]) => y > H + 10)) return null;
      return { b, depth: rot(b.c)[1] };
    }).filter(Boolean);
    let shadow = "";
    for (const { b } of items) {
      const off = (q) => [q[0] + 0.45 * b.height, q[1] + 0.62 * b.height];
      shadow += `<polygon points="${P(b.ring.map(off).map((q) => sc(q)))}"/>`;
      for (let j = 0; j < b.ring.length; j += 1) {
        const a = b.ring[j];
        const c = b.ring[(j + 1) % b.ring.length];
        shadow += `<polygon points="${P([sc(a), sc(c), sc(off(c)), sc(off(a))])}"/>`;
      }
    }
    out += `<g fill="#5a4c3a" opacity=".13">${shadow}</g>`;
    items.sort((a, b) => b.depth - a.depth);
    let body = "";
    for (const { b } of items) body += buildingMarkup(b, sc, fit);
    out += body;

    let marks = "";
    for (const key of Object.keys(LANDMARKS)) {
      const parts = area.buildings.filter((b) => b.place === key);
      if (!parts.length) continue;
      const main = parts.reduce((m, b) => (Math.abs(ringArea(b.ring)) > Math.abs(ringArea(m.ring)) ? b : m), parts[0]);
      const [x, y] = sc(main.c, (LANDMARKS[key].top || main.height) + 3);
      marks += `<text x="${x.toFixed(1)}" y="${(y - 4).toFixed(1)}">${esc(LANDMARKS[key].name)}</text>`;
    }
    out += `<g fill="#3d3428" font-family="'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif" font-size="11.5" font-style="italic" text-anchor="middle" paint-order="stroke" stroke="#f7f3ea" stroke-width="3" stroke-linejoin="round">${marks}</g>`;

    const winH = Math.max(4.4, 3.6 * ZK * s);
    const winW = winH * 0.82;
    const defs = `<defs>
      <pattern id="cm-win" width="${winW.toFixed(2)}" height="${winH.toFixed(2)}" patternUnits="userSpaceOnUse"><rect x="${(winW * 0.24).toFixed(2)}" y="${(winH * 0.22).toFixed(2)}" width="${(winW * 0.48).toFixed(2)}" height="${(winH * 0.52).toFixed(2)}" fill="#2a2118" fill-opacity=".2"/></pattern>
      <pattern id="cm-glass" width="${(winW * 0.6).toFixed(2)}" height="${(winH * 0.7).toFixed(2)}" patternUnits="userSpaceOnUse"><rect width="${(winW * 0.6).toFixed(2)}" height="${(winH * 0.7).toFixed(2)}" fill="none" stroke="#2c3d4a" stroke-opacity=".22" stroke-width=".5"/></pattern>
      <radialGradient id="cm-dome" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#f1ead9"/><stop offset=".55" stop-color="#d3c8b0"/><stop offset="1" stop-color="#a69a82"/></radialGradient>
    </defs>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs}${out}</svg>`;
    return { href: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, x: -ox, y: -oy, W, H };
  }

  function materialOf(b) {
    if (S.selectedIds.has(b.id)) return PALETTE.selected;
    if (S.yoursIds?.has(b.id)) return PALETTE.yours;
    if (!b.place) return b.campus ? PALETTE.campus : null;
    return b.material ? PALETTE[b.material] : null;
  }

  /** Landmarks: Low Library is a Greek cross with a drum and saucer dome over the crossing and a
   * ten-column portico on its south arm, facing the steps; Butler has a fourteen-column colonnade
   * on its north front, facing South Field, under the frieze of carved names. Heights in metres. */
  const LANDMARKS = {
    low: { name: "Low Memorial Library", cornice: 19, drum: [19, 24], dome: 7.5, lantern: 2.6, columns: 10, face: -1, top: 34 },
    butler: { name: "Butler Library", columns: 14, face: 1, frieze: true },
  };

  function isMainPart(b) {
    const area = S.data.areas[S.area];
    const parts = area.buildings.filter((x) => x.place === b.place);
    return parts.reduce((m, x) => (Math.abs(ringArea(x.ring)) > Math.abs(ringArea(m.ring)) ? x : m), parts[0]) === b;
  }

  function buildingMarkup(b, sc) {
    const dir = ringArea(b.ring) > 0 ? 1 : -1;
    const mark = LANDMARKS[b.place] && isMainPart(b) ? LANDMARKS[b.place] : null;
    const z = mark?.cornice || b.height;
    const s = S.fit.s;
    let extra = "";
    const mat = materialOf(b);
    // City context: a steady warm grey, a few darker, as in a printed city model.
    const tone = 224 - ((Math.abs(b.id) * 2654435761) % 97 < 14 ? 46 : (Math.abs(b.id) * 40503) % 18);
    const grey = (k) => rgb([tone, tone - 3, tone - 9], k);
    let walls = "";
    for (let j = 0; j < b.ring.length; j += 1) {
      const a = b.ring[j];
      const c = b.ring[(j + 1) % b.ring.length];
      const nx = (c[1] - a[1]) * dir;
      const ny = -(c[0] - a[0]) * dir;
      // Facing the viewer once rotated: compare the wall normal with the view direction.
      const nr = S.fit.rot([nx, ny]);
      if (nr[1] >= 0) continue;
      const lit = nr[0] < 0;
      const quad = P([sc(a), sc(c), sc(c, z), sc(a, z)]);
      const fill = mat ? rgb(mat.lit, lit ? 1 : 0.84) : grey(lit ? 1 : 0.87);
      walls += `<polygon points="${quad}" fill="${fill}" stroke="rgba(52,40,28,.24)" stroke-width=".4" stroke-linejoin="round"/>`;
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      // The long wall on the landmark front (face -1 = south, 1 = north) carries its colonnade.
      const front = mark && (mark.face * ny) / (len || 1) > 0.8;
      if (front && len > (mark.columns > 10 ? 40 : 14)) {
        walls += colonnade(a, c, z, mark, sc, s, mat, lit);
        continue;
      }
      if (!b.place) continue;
      walls += `<polygon points="${quad}" fill="url(#${b.material === "glass" && mat !== PALETTE.yours && mat !== PALETTE.selected ? "cm-glass" : "cm-win"})"/>`;
    }
    if (mark?.drum) extra = dome(b, mark, sc, s, mat);
    const roof = mat ? rgb(mat.roof) : grey(1.05);
    return `<g>${walls}<polygon points="${P(b.ring.map((q) => sc(q, z)))}" fill="${roof}" stroke="rgba(52,40,28,.28)" stroke-width=".4" stroke-linejoin="round"/>${extra}</g>`;
  }

  const lerp = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];

  function band(a, c, z0, z1, sc, mat, lit) {
    const tone = mat ? rgb(mat.lit, lit ? 0.9 : 0.76) : "rgba(0,0,0,.08)";
    return `<polygon points="${P([sc(a, z0), sc(c, z0), sc(c, z1), sc(a, z1)])}" fill="${tone}" stroke="rgba(52,40,28,.3)" stroke-width=".4"/>`;
  }

  /** A colonnade across the middle of a wall: a shaded loggia behind free-standing columns, a
   * podium below and an entablature (with Butler's frieze) above. */
  function colonnade(a, c, z, mark, sc, s, mat, lit) {
    const span = mark.columns > 10 ? [0.16, 0.84] : [0.2, 0.8];
    const p0 = lerp(a, c, span[0]);
    const p1 = lerp(a, c, span[1]);
    const zb = z * 0.14;
    const zt = z * (mark.frieze ? 0.78 : 0.82);
    let out = `<polygon points="${P([sc(a), sc(c), sc(c, z), sc(a, z)])}" fill="url(#cm-win)"/>`;
    out += `<polygon points="${P([sc(p0, zb), sc(p1, zb), sc(p1, zt), sc(p0, zt)])}" fill="${mat ? rgb(mat.lit, 0.6) : "#9c917f"}"/>`;
    const width = Math.max(1.3, 1.1 * s);
    for (let i = 0; i < mark.columns; i += 1) {
      const p = lerp(p0, p1, (i + 0.5) / mark.columns);
      const [x0, y0] = sc(p, zb);
      const [x1, y1] = sc(p, zt);
      out += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${mat ? rgb(mat.lit, 1.08) : "#efe7d6"}" stroke-width="${width.toFixed(1)}"/>`;
    }
    out += band(p0, p1, zt, mark.frieze ? z * 0.93 : z * 0.9, sc, mat, lit);
    out += `<polygon points="${P([sc(p0, 0), sc(p1, 0), sc(p1, zb), sc(p0, zb)])}" fill="${mat ? rgb(mat.lit, 0.92) : "#d8cfbd"}" stroke="rgba(52,40,28,.3)" stroke-width=".4"/>`;
    return out;
  }

  /** Drum, saucer dome and lantern over the centre of the plan. */
  function dome(b, mark, sc, s, mat) {
    const us = b.ring.map((q) => q[0]);
    const vs = b.ring.map((q) => q[1]);
    const r = Math.min(Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs)) * 0.24;
    const c = [(Math.max(...us) + Math.min(...us)) / 2, (Math.max(...vs) + Math.min(...vs)) / 2];
    const rx = r * s;
    const ry = rx * TILT;
    const [cx, y0] = sc(c, mark.drum[0]);
    const [, y1] = sc(c, mark.drum[1]);
    const h = mark.dome * ZK * s;
    const drumFill = mat ? rgb(mat.lit, 0.95) : "#ddd3bd";
    let out = `<path d="M${(cx - rx).toFixed(1)} ${y1.toFixed(1)}L${(cx - rx).toFixed(1)} ${y0.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(cx + rx).toFixed(1)} ${y0.toFixed(1)}L${(cx + rx).toFixed(1)} ${y1.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${(cx - rx).toFixed(1)} ${y1.toFixed(1)}Z" fill="${drumFill}" stroke="rgba(52,40,28,.32)" stroke-width=".5"/>`;
    // Pilasters round the drum.
    for (let i = 1; i < 12; i += 1) {
      const t = Math.cos((i / 12) * Math.PI);
      const x = cx - rx * t;
      const dy = ry * Math.sqrt(Math.max(0, 1 - t * t));
      out += `<line x1="${x.toFixed(1)}" y1="${(y0 + dy).toFixed(1)}" x2="${x.toFixed(1)}" y2="${(y1 + dy).toFixed(1)}" stroke="rgba(52,40,28,.22)" stroke-width=".6"/>`;
    }
    out += `<path d="M${(cx - rx).toFixed(1)} ${y1.toFixed(1)}A${rx.toFixed(1)} ${h.toFixed(1)} 0 0 1 ${(cx + rx).toFixed(1)} ${y1.toFixed(1)}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${(cx - rx).toFixed(1)} ${y1.toFixed(1)}Z" fill="${mat && mat !== PALETTE.limestone ? rgb(mat.roof) : "url(#cm-dome)"}" stroke="rgba(52,40,28,.35)" stroke-width=".5"/>`;
    // Ribs, and the lantern on top.
    for (const t of [-0.6, -0.25, 0.25, 0.6]) {
      out += `<path d="M${(cx + rx * t).toFixed(1)} ${(y1 + ry * Math.sqrt(1 - t * t)).toFixed(1)}Q${(cx + rx * t * 0.8).toFixed(1)} ${(y1 - h * 0.95).toFixed(1)} ${cx.toFixed(1)} ${(y1 - h).toFixed(1)}" fill="none" stroke="rgba(52,40,28,.18)" stroke-width=".6"/>`;
    }
    const lw = Math.max(2, r * 0.14 * s);
    const lh = mark.lantern * ZK * s;
    out += `<rect x="${(cx - lw / 2).toFixed(1)}" y="${(y1 - h - lh).toFixed(1)}" width="${lw.toFixed(1)}" height="${lh.toFixed(1)}" fill="${drumFill}" stroke="rgba(52,40,28,.35)" stroke-width=".5"/>`;
    return out;
  }

  /* ---------- render ---------- */
  function viewportSize() {
    const vp = $("#campus-model-viewport");
    if (!vp) return [0, 0];
    const r = vp.getBoundingClientRect();
    return [Math.round(r.width), Math.round(r.height)];
  }

  function pickArea() {
    // Always open on Morningside, the view people know; Manhattanville is one click away.
    if (S.areaPicked && S.area) return;
    S.area = S.area || "ms";
  }

  /** The 3D Morningside scene loads the first time the map is actually on screen. */
  function loadScene() {
    const frame = $("#campus-3d-frame");
    if (!frame || frame.getAttribute("src")) return;
    const [w, h] = viewportSize();
    if (!w || !h) return;
    frame.addEventListener("load", () => { const l = $("#map-loading"); if (l) l.hidden = true; syncSceneTheme(); sendSchedule(); }, { once: true });
    frame.src = frame.dataset.src;
    new MutationObserver(syncSceneTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  /** Your classes go to the 3D scene too: a pin on each class building, the chosen day's walk drawn in order,
      and the building you picked in the list brought into view. */
  function sendSchedule() {
    let win = null;
    try { win = $("#campus-3d-frame")?.contentWindow; } catch { return; }
    if (typeof win?.campusSchedule !== "function") return;
    win.campusSchedule({ targets: S.targets || [], route: S.route || [], selected: S.selectedName || "" });
  }

  /** The scene is its own page, so it gets the site's light/dark theme from here to match the map card. */
  function syncSceneTheme() {
    let root = null;
    try { root = $("#campus-3d-frame")?.contentDocument?.documentElement; } catch { return; }
    if (!root) return;
    if (document.documentElement.dataset.theme === "dark") root.dataset.theme = "dark";
    else delete root.dataset.theme;
  }

  function render() {
    loadScene();
    const svg = $("#campus-model-svg");
    const loading = $("#map-loading");
    if (!svg) return;
    if (!S.data) {
      load().then((d) => {
        if (d) render();
        else if (loading) loading.textContent = "The campus model is not available.";
      });
      return;
    }
    const [w, h] = viewportSize();
    if (!w || !h) { S.built = false; return; } // hidden: drawn when the view opens
    pickArea();
    const area = S.data.areas[S.area] || S.data.areas.ms;
    S.size = [w, h];
    S.fit = fitScene(area, w, h);
    // Buildings that hold your classes.
    S.yoursIds = new Set();
    S.pins = [];
    for (const t of S.targets) {
      const entry = findBuilding(t.name, t.lat, t.lng);
      if (!entry || entry.a.key !== area.key) continue;
      const parts = partsOf(entry);
      parts.forEach((b) => S.yoursIds.add(b.id));
      const main = parts.reduce((m, b) => (Math.abs(ringArea(b.ring)) > Math.abs(ringArea(m.ring)) ? b : m), parts[0]);
      S.pins.push({ name: t.name, codes: t.codes || [], b: main });
    }
    computeRoute();
    const img = staticImage(area, S.fit);
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
    svg.setAttribute("aria-label", `Map of ${area.label}: buildings, streets and paths${S.pins.length ? ", with your classes pinned" : ""}`);
    svg.innerHTML = `<g id="cm-cam"><image href="${img.href}" x="${img.x}" y="${img.y}" width="${img.W}" height="${img.H}" preserveAspectRatio="none"/>
      <g id="cm-hits">${hitsMarkup(area)}</g><g id="cm-route">${routeMarkup(area)}</g></g><g id="cm-pins"></g><g id="campus-model-live-points"></g>`;
    S.built = true;
    if (loading) loading.hidden = true;
    drawPins();
    syncControls();
    if (S.pendingFocus) {
      const name = S.pendingFocus;
      S.pendingFocus = "";
      requestAnimationFrame(() => focus(name));
    }
  }

  function hitsMarkup(area) {
    const { screen } = S.fit;
    let out = "";
    const groups = new Map();
    for (const b of area.buildings) {
      const key = b.place;
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }
    for (const parts of groups.values()) {
      const b = parts[0];
      const yours = S.pins.find((p) => parts.includes(p.b));
      const tag = yours ? `Your classes: ${yours.codes.join(", ")}` : "Teaching building";
      let shapes = "";
      for (const part of parts) {
        const roof = part.ring.map((q) => screen(q, LANDMARKS[part.place]?.top || part.height));
        const base = part.ring.map((q) => screen(q));
        // A hull of base and roof is enough to catch the pointer anywhere on the block.
        shapes += `<polygon class="campus-hit-shape" points="${P(hull([...base, ...roof]))}"/>`;
      }
      out += `<g class="campus-building-hit" data-building="${esc(b.label || b.name)}" data-building-tag="${esc(tag)}" tabindex="-1">${shapes}</g>`;
    }
    return out;
  }

  function hull(points) {
    const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop(); lower.push(p); }
    const upper = [];
    for (const p of pts.reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop(); upper.push(p); }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }

  function routeMarkup(area) {
    const draw = S.routeDraw;
    if (!draw) return "";
    const { screen } = S.fit;
    const line = (pts) => pts.map((q) => screen(q, 0.3)).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
    const paths = draw.paths.filter((p) => p.area === area.key);
    return `<g fill="none" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke">
      ${paths.map((p) => `<path d="${line(p.points)}" stroke="#fffaf2" stroke-width="7" vector-effect="non-scaling-stroke"/>`).join("")}
      ${paths.map((p) => `<path d="${line(p.points)}" stroke="#b5304f" stroke-width="3.6" vector-effect="non-scaling-stroke"/>`).join("")}
    </g>`;
  }

  /** Pins and stop numbers, drawn over the picture. */
  function drawPins() {
    const layer = $("#cm-pins");
    if (!layer || !S.fit) return;
    const toScreen = (q, z = 0) => S.fit.screen(q, z);
    let out = "";
    const area = S.data.areas[S.area];
    for (const m of (S.routeDraw?.marks || []).filter((d) => d.area === area?.key)) {
      const [sx, sy] = toScreen(m.p, 0.3);
      out += `<g class="cm-stop" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)})"><circle r="8.5" fill="#b5304f" stroke="#fffaf2" stroke-width="2"/><text y="3.4" text-anchor="middle">${m.n}</text></g>`;
    }
    // Class callouts, as in the Lab's campus view: cards in two side columns, each level with its
    // building where it can be and tied to the roof by an elbow leader, so no building is covered.
    const W = S.fit.w;
    const H = S.fit.h;
    // Phones get one-line cards (the class code only); wider frames add the building name.
    const narrow = W < 640;
    const ch = narrow ? 22 : 34;
    const gap = 6;
    const minTop = 14;
    const maxBottom = H - 52;
    const labels = S.pins.map((pin) => {
      const [x, y] = toScreen(pin.b.c, LANDMARKS[pin.b.place]?.top || pin.b.height);
      const codes = [...new Set(pin.codes)];
      const keepN = narrow ? 1 : 2;
      const line1 = codes.length > keepN ? `${codes.slice(0, keepN).join(" · ")} +${codes.length - keepN}` : codes.join(" · ");
      return { pin, x, y, line1, line2: pin.b.label || pin.name };
    });
    const midX = labels.length ? [...labels].sort((a, b) => a.x - b.x)[Math.floor(labels.length / 2)].x : W / 2;
    const sides = { left: [], right: [] };
    const split = labels.length > 1 ? midX : W / 2;
    for (const l of labels) sides[l.x < split ? "left" : "right"].push(l);
    const perSide = Math.max(2, Math.floor((maxBottom - minTop) / (ch + gap)));
    const barH = ch - 14;
    for (const [side, list] of Object.entries(sides)) {
      const keep = list.slice(0, perSide).sort((a, b) => a.y - b.y);
      if (!keep.length) continue;
      const cw = narrow ? Math.max(...keep.map((l) => l.line1.length * 6.8)) + 24 : Math.min(230, Math.max(...keep.map((l) => Math.max(l.line1.length * 6.8, l.line2.length * 5.6))) + 24);
      const maxChars = Math.floor((cw - 22) / 5.6);
      let y = minTop;
      for (const l of keep) { l.cy = Math.max(y, l.y - ch / 2); y = l.cy + ch + gap; }
      let limit = maxBottom - ch;
      for (let i = keep.length - 1; i >= 0; i -= 1) { keep[i].cy = Math.min(keep[i].cy, limit); limit = keep[i].cy - ch - gap; }
      for (const l of keep) {
        const x0 = side === "left" ? (narrow ? 8 : 12) : W - cw - (narrow ? 8 : 12);
        const edge = side === "left" ? x0 + cw : x0;
        const my = l.cy + ch / 2;
        const elbow = side === "left" ? Math.min(l.x - 10, edge + 22) : Math.max(l.x + 10, edge - 22);
        const name = l.line2.length > maxChars ? `${l.line2.slice(0, maxChars - 1).trimEnd()}…` : l.line2;
        out += `<g class="cm-pin" data-campus-landmark="${esc(l.pin.name)}">
          <polyline class="cm-lead" points="${edge.toFixed(1)},${my.toFixed(1)} ${elbow.toFixed(1)},${my.toFixed(1)} ${l.x.toFixed(1)},${l.y.toFixed(1)}"/>
          <circle class="cm-dot" cx="${l.x.toFixed(1)}" cy="${l.y.toFixed(1)}" r="3.4"/>
          <rect class="cm-card" x="${x0.toFixed(1)}" y="${l.cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch}" rx="7"/>
          <rect class="cm-bar" x="${(x0 + 7).toFixed(1)}" y="${(l.cy + 7).toFixed(1)}" width="3" height="${barH}" rx="1.5"/>
          <text x="${(x0 + 16).toFixed(1)}" y="${(l.cy + (narrow ? 14.8 : 14.5)).toFixed(1)}"><tspan class="c">${esc(l.line1)}</tspan>${narrow ? "" : `<tspan class="n" x="${(x0 + 16).toFixed(1)}" dy="13">${esc(name)}</tspan>`}<title>${esc(l.line2)}</title></text>
        </g>`;
      }
    }
    layer.innerHTML = out;
    drawLive();
  }

  function drawLive() {
    const group = $("#campus-model-live-points");
    if (!group || !S.fit) return;
    const area = S.data.areas[S.area];
    group.replaceChildren();
    for (const point of S.live) {
      if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) continue;
      const p = project(point.latitude, point.longitude);
      if (areaOfPoint(p) !== area.key) continue;
      const [sx, sy] = S.fit.screen(p);
      const marker = document.createElementNS(NS, "circle");
      marker.setAttribute("cx", sx.toFixed(1));
      marker.setAttribute("cy", sy.toFixed(1));
      marker.setAttribute("r", "7");
      marker.setAttribute("class", point.self ? "campus-live-self" : "campus-live-friend");
      const title = document.createElementNS(NS, "title");
      title.textContent = point.name;
      marker.append(title);
      group.append(marker);
    }
  }

  /** Highlight a building (switching campus if need be); the view itself stays put. */
  function focus(name) {
    S.selectedName = String(name || "").trim();
    sendSchedule();
    const run = () => {
      const entry = findBuilding(name);
      S.selected = entry ? (entry.b.label || entry.b.name) : String(name || "").trim();
      S.selectedIds = new Set(entry?.b.place ? partsOf(entry).map((b) => b.id) : []);
      if (entry && entry.a.key !== S.area) {
        S.area = entry.a.key;
        S.areaPicked = true;
      }
      render();
      if (typeof window.updateMapLinks === "function") window.updateMapLinks(name || "Columbia University");
    };
    if (S.data) run();
    else load().then((d) => d && run());
  }

  /* ---------- controls ---------- */
  function buildControls() {
    const vp = $("#campus-model-viewport");
    if (!vp || vp.querySelector(".cm-controls")) return;
    const bar = document.createElement("div");
    bar.className = "cm-controls";
    bar.innerHTML = `<div class="cm-seg" role="group" aria-label="Campus">
        <button type="button" data-cm-area="ms">Morningside</button><button type="button" data-cm-area="mv">Manhattanville</button></div>`;
    vp.append(bar);
    bar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cm-area]");
      if (!btn) return;
      S.area = btn.dataset.cmArea;
      S.areaPicked = true;
      render();
    });
    vp.querySelector(".campus-model-compass")?.setAttribute("hidden", "");
  }

  function syncControls() {
    document.querySelectorAll("[data-cm-area]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cmArea === S.area)));
  }

  function bindPointer() {
    const svg = $("#campus-model-svg");
    const vp = $("#campus-model-viewport");
    if (!svg || !vp) return;
    // A click on a building or pin highlights it.
    svg.addEventListener("click", (e) => {
      const pin = e.target.closest("[data-campus-landmark]");
      const node = e.target.closest("[data-building]");
      const name = pin?.dataset.campusLandmark || node?.dataset.building;
      if (name) focus(name);
    });

    // Hover card naming the building.
    const tip = document.createElement("div");
    tip.className = "campus-building-tooltip";
    tip.hidden = true;
    tip.setAttribute("aria-hidden", "true");
    const strong = document.createElement("strong");
    const span = document.createElement("span");
    tip.append(strong, span);
    vp.append(tip);
    let active = null;
    svg.addEventListener("pointerover", (e) => {
      const node = e.target.closest("[data-building]");
      if (!node || node === active) return;
      active?.classList.remove("hovered");
      active = node;
      node.classList.add("hovered");
      strong.textContent = node.dataset.building;
      span.textContent = node.dataset.buildingTag;
      tip.hidden = false;
      const frame = vp.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      const x = box.left + box.width / 2 - frame.left;
      const y = box.top - frame.top;
      tip.style.left = `${Math.max(5, Math.min(x - tip.offsetWidth / 2, frame.width - tip.offsetWidth - 5))}px`;
      tip.style.top = `${y > tip.offsetHeight + 10 ? y - tip.offsetHeight - 8 : y + box.height + 8}px`;
    });
    svg.addEventListener("pointerout", (e) => {
      if (!active || active.contains(e.relatedTarget)) return;
      active.classList.remove("hovered");
      active = null;
      tip.hidden = true;
    });
  }

  function watchSize() {
    const vp = $("#campus-model-viewport");
    if (!vp || typeof ResizeObserver === "undefined") return;
    let timer = 0;
    new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const [w, h] = viewportSize();
        if (!w || !h) return;
        if (!S.built || w !== S.size[0] || h !== S.size[1]) render();
      }, 80);
    }).observe(vp);
    // The page height the shell sizes itself from (same as before).
    const shell = vp.closest(".campus-model-shell");
    if (shell) {
      const update = () => {
        if (!shell.getClientRects().length) return;
        shell.style.setProperty("--campus-map-top", `${Math.round(shell.getBoundingClientRect().top + window.scrollY)}px`);
      };
      new ResizeObserver(update).observe(shell);
      window.addEventListener("resize", update);
      update();
    }
  }

  /* ---------- window API ---------- */
  let lastTargets = "";
  window.renderCampusModel = () => render();
  window.focusCampusModel = focus;
  window.updateCampusCourseTargets = (targets = [], { route } = {}) => {
    const next = JSON.stringify([targets, route || []]);
    if (next === lastTargets && S.built) {
      window.dispatchEvent(new CustomEvent("campus-route", { detail: window.CAMPUS_ROUTE_RESULT }));
      return;
    }
    lastTargets = next;
    S.targets = Array.isArray(targets) ? targets : [];
    S.route = Array.isArray(route) ? route : [];
    window.CAMPUS_MODEL_COURSE_TARGETS = S.targets;
    sendSchedule();
    if (!S.areaPicked) S.area = "";
    if (S.data) render();
    else load().then((d) => d && render());
  };
  window.updateCampusLivePoints = (points = []) => {
    window.CAMPUS_LIVE_POINTS = points;
    S.live = Array.isArray(points) ? points : [];
    drawLive();
  };

  buildControls();
  bindPointer();
  watchSize();
  load().then((d) => {
    if (d) render();
    else {
      const loading = $("#map-loading");
      if (loading) loading.textContent = "The campus model is not available.";
    }
  });
  window.CAMPUS_MODEL_INITIALIZED = true;
})();
