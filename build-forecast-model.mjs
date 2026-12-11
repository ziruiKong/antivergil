// Builds data/forecast-model.json: a machine-learned enrollment forecast for the term in progress.
// Used by the Lab "Forecast" tab.
//
// Data: every term's daily enrollment history (data/enrollment-history/<term>.json), replayed into a
// day-by-day enrolled / capacity series for each section, counted in days since registration opened
// (same "opening" rule as build-fill-model.mjs).
//
// Model: gradient-boosted regression trees (histogram splits, squared loss, row and column
// subsampling), written here with no dependencies. One model covers every horizon: a training row
// is (section, observation day t, target day T) and the label is log(1 + enrolled at T) minus
// log(1 + enrolled at t), i.e. how much the section will still grow. Features are what is known at
// day t: the section's size, fill and recent adds (3 / 7 / 14 days), how far T is and where it falls
// against the start of classes, and the same course, department and whole term in the last term of
// the same season at the same point of registration.
//
// Uncertainty: split-conformal intervals. Residuals from a rolling-origin backtest (train on terms
// before, predict the latest finished Spring and Fall) are binned by horizon; their quantiles turn a
// point forecast into a range and give the chance that a section ends up full. Coverage is checked by
// calibrating on one season's backtest and measuring on the other's.
//
// Run: node build-forecast-model.mjs   (after the enrollment history is synced)
import fs from "node:fs";
import path from "node:path";

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const HISTORY = path.join(ROOT, "data", "enrollment-history");
const OUT = path.join(ROOT, "data", "forecast-model.json");
const SKIP_TERMS = new Set(["2021-Fall"]); // collection began mid-registration
const MIN_CAPACITY = 5;
const MIN_DAYS = 30;
const OBS_DAYS = [0, 1, 2, 3, 5, 7, 10, 14, 21, 28, 35, 42, 49, 56, 70, 84, 100, 120, 140, 160, 180];
const STEP_HORIZONS = [3, 7, 14, 28, 56];
const H_BUCKETS = [7, 14, 28, 56, 90, Infinity];
const QS = Array.from({ length: 39 }, (_, i) => (i + 1) / 40); // 0.025 … 0.975
const GB = { trees: 260, depth: 6, rate: 0.08, minLeaf: 40, lambda: 2, rows: 0.5, cols: 0.85, bins: 63 };

let seed = 20261207;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const dayNumber = (date) => Math.round(Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) / 86400000);
const seasonOf = (term) => term.split("-")[1];
const order = (term) => Number(term.split("-")[0]) * 2 + (seasonOf(term) === "Fall" ? 1 : 0);
const deptOf = (code) => String(code || "").split(/\s+/)[0].toUpperCase();
const levelOf = (code) => {
  const m = String(code || "").match(/(\d{3,4})/);
  const n = m ? Number(m[1]) : 0;
  return n >= 1000 ? Math.min(6, Math.floor(n / 1000)) : 0;
};
const bucketOf = (h) => H_BUCKETS.findIndex((edge) => h <= edge);
const quantile = (sorted, q) => {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};

/* ---------- Replay every term into dense daily series ---------- */
const index = JSON.parse(fs.readFileSync(path.join(HISTORY, "index.json"), "utf8"));
const fillTerms = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data", "fill-model.json"), "utf8")).terms || {}; } catch { return {}; }
})();
const termNames = Object.keys(index)
  .filter((term) => !SKIP_TERMS.has(term) && index[term].days >= MIN_DAYS && fs.existsSync(path.join(HISTORY, `${term}.json`)))
  .sort((a, b) => order(a) - order(b));

function replay(term) {
  const history = JSON.parse(fs.readFileSync(path.join(HISTORY, `${term}.json`), "utf8"));
  const days = history.days || [];
  const complete = Boolean(history.dropDeadline && index[term].latestDate >= history.dropDeadline);
  const peak = Math.max(1, ...days.map((day) => day.totalEnrolled || 0));
  const opening = (complete ? null : fillTerms[term]?.opening) || days.find((day) => (day.added || 0) >= 0.02 * peak)?.date || history.registrationStart;
  const start = dayNumber(opening);
  const cs = dayNumber(history.classesStart) - start;
  const dd = dayNumber(history.dropDeadline) - start;
  const last = Math.max(0, Math.min(complete ? dd : Infinity, dayNumber(days.at(-1)?.date || opening) - start));
  const events = new Map(); // id -> [[offset, e, c]]
  const push = (id, code, offset, e, c) => {
    if (!events.has(id)) events.set(id, { code, list: [] });
    const entry = events.get(id);
    if (code) entry.code = code;
    entry.list.push([Math.max(0, offset), e, c]);
  };
  const live = new Map();
  const baseOffset = dayNumber(history.base?.date || opening) - start;
  for (const [id, s] of Object.entries(history.base?.sections || {})) {
    live.set(id, { e: s.enrolled || 0, c: s.capacity || 0 });
    push(id, s.code, baseOffset, s.enrolled || 0, s.capacity || 0);
  }
  for (const day of days) {
    const offset = dayNumber(day.date) - start;
    if (offset > last) break;
    for (const [id, change] of Object.entries(day.changes || {})) {
      const prev = live.get(id) || { e: 0, c: 0 };
      const next = { e: change.e ?? prev.e, c: change.c ?? prev.c };
      live.set(id, next);
      push(id, change.code, offset, next.e, next.c);
    }
  }
  const sections = new Map();
  const codes = new Map();
  const depts = new Map();
  const total = new Float64Array(last + 1);
  for (const [id, { code, list }] of events) {
    if (!code) continue;
    const E = new Float32Array(last + 1);
    const C = new Float32Array(last + 1);
    let k = 0;
    let e = 0, c = 0;
    for (let o = 0; o <= last; o += 1) {
      while (k < list.length && list[k][0] <= o) { e = list[k][1]; c = list[k][2]; k += 1; }
      E[o] = e; C[o] = c;
    }
    const sec = { id, code, dept: deptOf(code), level: levelOf(code), E, C };
    sections.set(id, sec);
    if (!codes.has(code)) codes.set(code, { E: new Float64Array(last + 1), C: new Float64Array(last + 1), n: 0 });
    const agg = codes.get(code);
    agg.n += 1;
    if (!depts.has(sec.dept)) depts.set(sec.dept, new Float64Array(last + 1));
    const dept = depts.get(sec.dept);
    for (let o = 0; o <= last; o += 1) { agg.E[o] += E[o]; agg.C[o] += C[o]; dept[o] += E[o]; total[o] += E[o]; }
  }
  return { term, season: seasonOf(term), opening, cs, dd, last, complete, sections, codes, depts, total };
}

const terms = termNames.map((name) => {
  const t = replay(name);
  console.log(`${name}: ${t.sections.size} sections, day 0–${t.last}${t.complete ? "" : " (in progress)"}`);
  return t;
});
const complete = terms.filter((t) => t.complete);
const current = terms.filter((t) => !t.complete).at(-1);
const prevOf = (term) => complete.filter((t) => t.season === term.season && order(t.term) < order(term.term)).at(-1) || null;

/* ---------- Waitlist odds: how often a full section opens a seat again ----------
   For every finished term, each section that is full (enrolled ≥ capacity) on an observation day is
   followed forward to the drop deadline: does a seat open again (a drop or a capacity increase), and
   how soon? Cells are timing against the start of classes × section size. Used by the registration
   day assistant to give "chance a seat opens" for a full section. */
const OPEN_PHASES = [["4+ weeks before classes", -Infinity, -29], ["1–4 weeks before classes", -28, -8], ["Last week before classes", -7, 0], ["First two weeks of classes", 1, 14], ["Later", 15, Infinity]];
const OPEN_SIZES = [["Under 30 seats", 0, 29], ["30–99 seats", 30, 99], ["100+ seats", 100, Infinity]];
function seatOpenings() {
  const cells = OPEN_PHASES.map(() => OPEN_SIZES.map(() => ({ n: 0, open7: 0, openByDrop: 0, waits: [] })));
  for (const term of complete) {
    const days = [];
    for (let t = 0; t < term.dd; t += 3) days.push(t);
    for (const sec of term.sections.values()) {
      const cap = Math.max(...sec.C);
      if (cap < MIN_CAPACITY) continue;
      let lastCounted = -Infinity;
      for (const t of days) {
        if (!(sec.C[t] > 0 && sec.E[t] >= sec.C[t])) continue;
        if (t - lastCounted < 6) continue; // at most one observation every 6 days per section
        lastCounted = t;
        let opened = -1;
        for (let u = t + 1; u <= term.dd; u += 1) if (sec.E[u] < sec.C[u]) { opened = u - t; break; }
        const rel = t - term.cs;
        const phase = OPEN_PHASES.findIndex(([, lo, hi]) => rel >= lo && rel <= hi);
        const size = OPEN_SIZES.findIndex(([, lo, hi]) => sec.C[t] >= lo && sec.C[t] <= hi);
        const cell = cells[phase][size];
        cell.n += 1;
        if (opened >= 0) { cell.openByDrop += 1; cell.waits.push(opened); if (opened <= 7) cell.open7 += 1; }
      }
    }
  }
  return {
    phases: OPEN_PHASES.map(([label, lo, hi]) => [label, Number.isFinite(lo) ? lo : null, Number.isFinite(hi) ? hi : null]),
    sizes: OPEN_SIZES.map(([label, lo, hi]) => [label, lo, Number.isFinite(hi) ? hi : null]),
    fields: ["observations", "openWithin7Days", "openByDropDeadline", "medianDaysToOpen"],
    cells: cells.map((row) => row.map((cell) => {
      const waits = cell.waits.sort((a, b) => a - b);
      return [cell.n, cell.n ? Math.round((cell.open7 / cell.n) * 1000) / 1000 : null, cell.n ? Math.round((cell.openByDrop / cell.n) * 1000) / 1000 : null, waits.length ? Math.round(quantile(waits, 0.5)) : null];
    })),
    terms: complete.map((t) => t.term),
  };
}
const seatOpeningTable = seatOpenings();
console.log("Seat openings:", JSON.stringify(seatOpeningTable.cells));

/* ---------- Features ---------- */
const FEATURES = [
  ["t", "Days since registration opened"],
  ["h", "Days ahead being forecast"],
  ["targetVsClasses", "Target day vs. first day of classes"],
  ["nowVsClasses", "Today vs. first day of classes"],
  ["season", "Spring or Fall"],
  ["logEnrolled", "Enrolled now"],
  ["logCapacity", "Capacity"],
  ["fill", "Seats filled now"],
  ["isFull", "Full right now"],
  ["adds3", "Adds, last 3 days"],
  ["adds7", "Adds, last 7 days"],
  ["adds14", "Adds, last 14 days"],
  ["capChange", "Capacity change since opening"],
  ["prevGrowth", "Same course last year: growth still to come"],
  ["prevFinalFill", "Same course last year: final fill"],
  ["fillVsPrev", "Fill now vs. same course last year"],
  ["deptVsPrev", "Department demand vs. last year"],
  ["deptPrevGrowth", "Department last year: growth still to come"],
  ["termVsPrev", "Whole term vs. last year"],
  ["termPrevGrowth", "Whole term last year: growth still to come"],
  ["level", "Course level"],
  ["sectionsOfCourse", "Sections of the same course"],
];
const F = FEATURES.length;
const lg = (x) => Math.log1p(Math.max(0, x));

function prevTarget(term, prev, target) {
  if (target === term.cs) return prev.cs;
  if (target === term.dd) return prev.dd;
  // Keep the target's place relative to the start of classes.
  return Math.max(0, Math.min(prev.dd, target - term.cs + prev.cs));
}

function features(term, prev, sec, t, target, out, offset) {
  const { E, C } = sec;
  const e = E[t];
  const c = C[t];
  const cap = Math.max(1, c);
  const back = (k) => E[Math.max(0, t - k)];
  const firstCap = C.find((v) => v > 0) || c;
  const v = out;
  let i = offset;
  v[i++] = t;
  v[i++] = target - t;
  v[i++] = target - term.cs;
  v[i++] = t - term.cs;
  v[i++] = term.season === "Fall" ? 1 : 0;
  v[i++] = lg(e);
  v[i++] = lg(c);
  v[i++] = c > 0 ? Math.min(1.5, e / c) : NaN;
  v[i++] = c > 0 && e >= c ? 1 : 0;
  v[i++] = (e - back(3)) / cap;
  v[i++] = (e - back(7)) / cap;
  v[i++] = (e - back(14)) / cap;
  v[i++] = firstCap > 0 ? c / firstCap - 1 : NaN;
  const pt = prev ? Math.min(t, prev.last) : 0;
  const pT = prev ? prevTarget(term, prev, target) : 0;
  const pc = prev?.codes.get(sec.code);
  if (pc && pc.C[pT] > 0) {
    v[i++] = lg(pc.E[pT]) - lg(pc.E[pt]);
    v[i++] = Math.min(1.5, pc.E[pT] / pc.C[pT]);
    v[i++] = c > 0 && pc.C[pt] > 0 ? e / c - pc.E[pt] / pc.C[pt] : NaN;
  } else {
    v[i++] = NaN; v[i++] = NaN; v[i++] = NaN;
  }
  const pd = prev?.depts.get(sec.dept);
  const d = term.depts.get(sec.dept);
  v[i++] = pd && pd[pt] > 0 ? lg(d[t]) - lg(pd[pt]) : NaN;
  v[i++] = pd ? lg(pd[pT]) - lg(pd[pt]) : NaN;
  v[i++] = prev && prev.total[pt] > 0 ? lg(term.total[t]) - lg(prev.total[pt]) : NaN;
  v[i++] = prev ? lg(prev.total[pT]) - lg(prev.total[pt]) : NaN;
  v[i++] = sec.level;
  v[i++] = term.codes.get(sec.code)?.n || 1;
}

/** Rows for one term. sample: random subset of (t, T) pairs per section; otherwise the given grid. */
function rowsFor(term, { sample = 0, obs = OBS_DAYS, targets = null } = {}) {
  const prev = prevOf(term);
  const meta = [];
  const pairs = [];
  for (const sec of term.sections.values()) {
    const maxCap = Math.max(...sec.C);
    if (maxCap < MIN_CAPACITY) continue;
    const days = obs.filter((t) => t < term.dd && t <= term.last);
    const options = [];
    for (const t of days) {
      if (sec.C[t] <= 0) continue;
      const list = targets ? targets(term, t) : [...STEP_HORIZONS.map((h) => t + h), term.cs, term.dd];
      for (const T of new Set(list)) if (T > t && T <= term.dd && T <= term.last) options.push([t, T]);
    }
    if (sample) {
      for (let k = 0; k < sample && options.length; k += 1) pairs.push([sec, ...options.splice(Math.floor(random() * options.length), 1)[0]]);
    } else options.forEach((o) => pairs.push([sec, ...o]));
  }
  const X = new Float32Array(pairs.length * F);
  const y = new Float32Array(pairs.length);
  pairs.forEach(([sec, t, T], r) => {
    features(term, prev, sec, t, T, X, r * F);
    y[r] = lg(sec.E[T]) - lg(sec.E[t]);
    meta.push({ sec, t, T, e: sec.E[t], c: sec.C[t], actual: sec.E[T], prevFinalFill: X[r * F + 14] });
  });
  return { X, y, meta, n: pairs.length };
}

function concat(parts) {
  const n = parts.reduce((s, p) => s + p.n, 0);
  const X = new Float32Array(n * F);
  const y = new Float32Array(n);
  let at = 0;
  for (const p of parts) { X.set(p.X, at * F); y.set(p.y, at); at += p.n; }
  return { X, y, n };
}

/* ---------- Gradient-boosted trees ---------- */
function train({ X, y, n }) {
  // Quantile bin edges per feature; bin 0 holds missing values.
  const edges = [];
  const codes = new Uint8Array(n * F);
  for (let f = 0; f < F; f += 1) {
    const sample = [];
    for (let r = 0; r < n; r += Math.max(1, Math.floor(n / 20000))) { const v = X[r * F + f]; if (!Number.isNaN(v)) sample.push(v); }
    sample.sort((a, b) => a - b);
    const list = [];
    for (let b = 1; b < GB.bins; b += 1) {
      const v = quantile(sample, b / GB.bins);
      if (!list.length || v > list.at(-1)) list.push(v);
    }
    edges.push(list);
    for (let r = 0; r < n; r += 1) {
      const v = X[r * F + f];
      if (Number.isNaN(v)) { codes[r * F + f] = 0; continue; }
      let lo = 0, hi = list.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < v) lo = mid + 1; else hi = mid; }
      codes[r * F + f] = 1 + lo;
    }
  }
  const base = y.reduce((s, v) => s + v, 0) / n;
  const pred = new Float64Array(n).fill(base);
  const grad = new Float64Array(n);
  const gain = new Float64Array(F);
  const trees = [];
  const nb = GB.bins + 1;
  const histG = new Float64Array(F * nb);
  const histN = new Float64Array(F * nb);
  for (let k = 0; k < GB.trees; k += 1) {
    for (let r = 0; r < n; r += 1) grad[r] = pred[r] - y[r];
    let rows = [];
    for (let r = 0; r < n; r += 1) if (random() < GB.rows) rows.push(r);
    const cols = [];
    for (let f = 0; f < F; f += 1) if (random() < GB.cols) cols.push(f);
    const nodes = [];
    const grow = (list, depth) => {
      let G = 0;
      for (const r of list) G += grad[r];
      const N = list.length;
      const id = nodes.length;
      nodes.push({ leaf: -G / (N + GB.lambda) * GB.rate });
      if (depth >= GB.depth || N < 2 * GB.minLeaf) return id;
      histG.fill(0); histN.fill(0);
      for (const r of list) {
        const g = grad[r];
        const base = r * F;
        for (const f of cols) { const b = f * nb + codes[base + f]; histG[b] += g; histN[b] += 1; }
      }
      const parent = (G * G) / (N + GB.lambda);
      let best = 0, bf = -1, bb = -1;
      for (const f of cols) {
        let gl = 0, nl = 0;
        for (let b = 0; b < nb - 1; b += 1) {
          gl += histG[f * nb + b]; nl += histN[f * nb + b];
          const nr = N - nl;
          if (nl < GB.minLeaf || nr < GB.minLeaf) continue;
          const gr = G - gl;
          const score = (gl * gl) / (nl + GB.lambda) + (gr * gr) / (nr + GB.lambda) - parent;
          if (score > best) { best = score; bf = f; bb = b; }
        }
      }
      if (bf < 0) return id;
      gain[bf] += best;
      const left = [], right = [];
      for (const r of list) (codes[r * F + bf] <= bb ? left : right).push(r);
      const node = nodes[id];
      node.f = bf;
      node.thr = bb === 0 ? -Infinity : edges[bf][bb - 1];
      node.l = grow(left, depth + 1);
      node.r = grow(right, depth + 1);
      return id;
    };
    grow(rows, 0);
    rows = null;
    // Apply the tree to every row (not just the subsample) through the binned codes.
    const walkBin = (r) => {
      let node = nodes[0];
      while (node.f != null) {
        const code = codes[r * F + node.f];
        const goLeft = code === 0 || (node.thr === -Infinity ? false : X[r * F + node.f] <= node.thr);
        node = nodes[goLeft ? node.l : node.r];
      }
      return node.leaf;
    };
    for (let r = 0; r < n; r += 1) pred[r] += walkBin(r);
    trees.push(nodes);
  }
  const total = gain.reduce((s, v) => s + v, 0) || 1;
  return { base, trees, importance: [...gain].map((g) => g / total) };
}

function predict(model, X, r) {
  let out = model.base;
  for (const nodes of model.trees) {
    let node = nodes[0];
    while (node.f != null) {
      const v = X[r * F + node.f];
      node = nodes[Number.isNaN(v) || v <= node.thr ? node.l : node.r];
    }
    out += node.leaf;
  }
  return out;
}

/* ---------- Rolling-origin backtest ---------- */
const backtests = [];
for (const season of ["Spring", "Fall"]) {
  const test = complete.filter((t) => t.season === season).at(-1);
  const trainTerms = complete.filter((t) => order(t.term) < order(test?.term));
  if (!test || trainTerms.length < 3) continue;
  console.log(`Backtest ${test.term}: training on ${trainTerms.map((t) => t.term).join(", ")}`);
  const started = Date.now();
  const model = train(concat(trainTerms.map((t) => rowsFor(t, { sample: 10 }))));
  const evalRows = rowsFor(test, { obs: OBS_DAYS });
  const results = evalRows.meta.map((m, r) => {
    const yhat = predict(model, evalRows.X, r);
    // "Same as last year": the course ends as full as it did last time, at today's capacity.
    const seasonal = Number.isNaN(m.prevFinalFill) ? m.e : m.c * m.prevFinalFill;
    return { ...m, yhat, y: evalRows.y[r], model: Math.max(0, Math.expm1(lg(m.e) + yhat)), naive: m.e, seasonal };
  });
  console.log(`  ${evalRows.n} test rows, ${((Date.now() - started) / 1000).toFixed(0)}s`);
  backtests.push({ term: test.term, test, results });
}

function scores(rows) {
  const sum = (key) => rows.reduce((s, r) => s + Math.abs(r[key] - r.actual), 0);
  const actual = rows.reduce((s, r) => s + r.actual, 0) || 1;
  return { n: rows.length, model: sum("model") / rows.length, naive: sum("naive") / rows.length, seasonal: sum("seasonal") / rows.length, wape: sum("model") / actual, wapeNaive: sum("naive") / actual, wapeSeasonal: sum("seasonal") / actual };
}
// Residual quantiles per (registration day, horizon) cell; a thin cell falls back to the horizon alone.
const T_BUCKETS = [7, 28, 56, Infinity];
const cellOf = (t, h) => T_BUCKETS.findIndex((edge) => t <= edge) * H_BUCKETS.length + bucketOf(h);
const residualQuantiles = (rows) => {
  const byH = H_BUCKETS.map(() => []);
  const byCell = T_BUCKETS.flatMap(() => H_BUCKETS.map(() => []));
  for (const r of rows) { const res = r.y - r.yhat; byH[bucketOf(r.T - r.t)].push(res); byCell[cellOf(r.t, r.T - r.t)].push(res); }
  return byCell.map((list, cell) => {
    const use = (list.length >= 1000 ? list : byH[cell % H_BUCKETS.length]).sort((a, c) => a - c);
    return QS.map((q) => quantile(use, q));
  });
};
const coverage = (rows, qs) => {
  const lo = QS.indexOf(0.1), hi = QS.indexOf(0.9);
  const inside = rows.filter((r) => { const q = qs[cellOf(r.t, r.T - r.t)]; const res = r.y - r.yhat; return res >= q[lo] && res <= q[hi]; }).length;
  return inside / (rows.length || 1);
};
const allResults = backtests.flatMap((b) => b.results);
const dropRows = backtests.flatMap((b) => b.results.filter((r) => r.T === b.test.dd));
const PHASES = [["First week", 0, 7], ["Weeks 2–4", 8, 28], ["Weeks 5–8", 29, 56], ["Later", 57, 999]];
const backtest = {
  terms: backtests.map((b) => b.term),
  atDropDeadline: scores(dropRows),
  byPhase: PHASES.map(([label, a, b]) => ({ label, ...scores(dropRows.filter((r) => r.t >= a && r.t <= b)) })).filter((p) => p.n),
  coverage80: backtests.length === 2
    ? (coverage(backtests[0].results, residualQuantiles(backtests[1].results)) + coverage(backtests[1].results, residualQuantiles(backtests[0].results))) / 2
    : coverage(allResults, residualQuantiles(allResults)),
};
const RESID = residualQuantiles(allResults);

// Extra diagnostics for the page, all out of sample: each backtest term is scored with residual
// quantiles from the other one.
const tStage = current ? current.last : 21;
const chanceFull = (r, q) => {
  if (r.e >= r.c) return 1;
  const need = lg(r.c) - lg(r.e) - r.yhat;
  return q.filter((g) => g >= need).length / q.length;
};
// Raw chances from the residual spread run hot, so they are recalibrated with isotonic regression
// (pool-adjacent-violators). Cross-fitted: the map fitted on one backtest term scores the other.
const pairsBy = backtests.map(() => []);
const fitSample = [];
backtests.forEach((b, k) => {
  const other = backtests.length === 2 ? residualQuantiles(backtests[1 - k].results) : RESID;
  for (const r of b.results) {
    if (r.T !== b.test.dd) continue;
    if (r.e < r.c) pairsBy[k].push([chanceFull(r, other[cellOf(r.t, r.T - r.t)]), r.actual >= r.c ? 1 : 0]);
    if (Math.abs(r.t - tStage) <= 7) fitSample.push([Math.round(r.model), r.actual, r.c]);
  }
});
function isotonic(pairs) {
  const sorted = pairs.slice().sort((a, c) => a[0] - c[0]);
  const blocks = [];
  for (const [p, o] of sorted) {
    blocks.push({ lo: p, hi: p, sum: o, n: 1 });
    while (blocks.length > 1 && blocks.at(-2).sum / blocks.at(-2).n >= blocks.at(-1).sum / blocks.at(-1).n) {
      const last = blocks.pop();
      const prev = blocks.at(-1);
      prev.hi = last.hi; prev.sum += last.sum; prev.n += last.n;
    }
  }
  return blocks.map((b0) => [b0.hi, b0.sum / b0.n]);
}
const applyIso = (map, p) => (map.find(([hi]) => p <= hi) || map.at(-1))[1];
const reliabilityBins = Array.from({ length: 10 }, () => ({ p: 0, o: 0, n: 0 }));
const rawBins = Array.from({ length: 10 }, () => ({ p: 0, o: 0, n: 0 }));
let brier = 0, brierRaw = 0, brierBase = 0, brierN = 0;
pairsBy.forEach((pairs, k) => {
  const map = isotonic(pairsBy.length === 2 ? pairsBy[1 - k] : pairs);
  const baseRate = (pairsBy.length === 2 ? pairsBy[1 - k] : pairs).reduce((s0, x) => s0 + x[1], 0) / (pairs.length || 1);
  for (const [raw, o] of pairs) {
    const p = applyIso(map, raw);
    for (const [bins, v] of [[reliabilityBins, p], [rawBins, raw]]) { const bin = bins[Math.min(9, Math.floor(v * 10))]; bin.p += v; bin.o += o; bin.n += 1; }
    brier += (p - o) ** 2; brierRaw += (raw - o) ** 2; brierBase += (baseRate - o) ** 2; brierN += 1;
  }
});
const ISO = isotonic(pairsBy.flat());
const fitAll = fitSample.slice();
const r2 = (() => {
  const ys = fitAll.map((f) => lg(f[1]));
  const mean = ys.reduce((s0, v) => s0 + v, 0) / (ys.length || 1);
  const ssTot = ys.reduce((s0, v) => s0 + (v - mean) ** 2, 0);
  const ssRes = fitAll.reduce((s0, f) => s0 + (lg(f[1]) - lg(f[0])) ** 2, 0);
  return ssTot ? 1 - ssRes / ssTot : null;
})();
for (let i = fitSample.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [fitSample[i], fitSample[j]] = [fitSample[j], fitSample[i]]; }
const diagnostics = {
  reliability: reliabilityBins.filter((b0) => b0.n).map((b0) => [Math.round((b0.p / b0.n) * 1000) / 1000, Math.round((b0.o / b0.n) * 1000) / 1000, b0.n]),
  reliabilityRaw: rawBins.filter((b0) => b0.n).map((b0) => [Math.round((b0.p / b0.n) * 1000) / 1000, Math.round((b0.o / b0.n) * 1000) / 1000, b0.n]),
  brierRaw: brierN ? Math.round((brierRaw / brierN) * 10000) / 10000 : null,
  brier: brierN ? Math.round((brier / brierN) * 10000) / 10000 : null,
  brierBase: brierN ? Math.round((brierBase / brierN) * 10000) / 10000 : null,
  fit: { stage: tStage, r2: r2 == null ? null : Math.round(r2 * 1000) / 1000, n: fitAll.length, points: fitSample.slice(0, 900) },
  coverageByPhase: PHASES.map(([label, lo, hi]) => {
    const cov = backtests.length === 2
      ? backtests.map((b0, k) => coverage(b0.results.filter((r) => r.t >= lo && r.t <= hi), residualQuantiles(backtests[1 - k].results)))
      : [coverage(allResults.filter((r) => r.t >= lo && r.t <= hi), RESID)];
    return [label, Math.round((cov.reduce((s0, v) => s0 + v, 0) / cov.length) * 1000) / 1000];
  }),
};
console.log("Diagnostics:", JSON.stringify({ ...diagnostics, fit: { ...diagnostics.fit, points: diagnostics.fit.points.length } }));
// Expected count (not the median) for adding sections up: average over the residual distribution
// (Duan's smearing estimator), since a sum of log-space medians undershoots the total.
const expected = (e, yhat, q) => q.reduce((sum, g) => sum + Math.max(0, Math.expm1(lg(e) + yhat + g)), 0) / q.length;
for (const r of allResults) r.mean = expected(r.e, r.yhat, RESID[cellOf(r.t, r.T - r.t)]);

// Group-level residuals for the fan chart: summed expected counts against summed actuals, for each
// department and the whole term. A band is calibrated on backtest groups of the same size class
// (big groups average out more), seen at a similar point of registration and a similar horizon.
const SIZE_EDGES = [30, 100, 1000, Infinity];
const sizeOf = (n) => SIZE_EDGES.findIndex((edge) => n < edge);
const groupResiduals = [];
for (const b of backtests) {
  const groups = new Map();
  for (const r of b.results) {
    for (const dept of [r.sec.dept, "ALL"]) {
      const key = `${dept}|${r.t}|${r.T}`;
      if (!groups.has(key)) groups.set(key, { dept, p: 0, e: 0, n: 0, t: r.t, T: r.T, h: r.T - r.t });
      const g = groups.get(key);
      g.p += r.mean; g.e += r.e; g.n += 1;
    }
  }
  // Compare with the real totals: sections the model skips (tiny or not yet open) count as flat,
  // and students who move between sections or into new ones are still counted.
  for (const g of groups.values()) {
    const series = g.dept === "ALL" ? b.test.total : b.test.depts.get(g.dept);
    const actual = series[g.T];
    const predicted = g.p + Math.max(0, series[g.t] - g.e);
    if (g.n >= 8 && actual > 20) groupResiduals.push({ size: sizeOf(g.n), t: g.t, h: g.h, r: Math.log(actual / Math.max(1, predicted)) });
  }
}
function groupBand(n, t, h) {
  const size = sizeOf(n);
  // Registration changes fast in its first weeks, so the day window stays tight; to get enough
  // samples it borrows from the next smaller (noisier, so wider) size classes before widening.
  for (const [tw, hw] of [[7, 0.35], [14, 0.5], [28, 0.6], [60, 0.8], [999, 9]]) {
    for (let floor = size; floor >= Math.max(0, size - 1); floor -= 1) {
      const list = groupResiduals.filter((g) => g.size >= floor && g.size <= size && Math.abs(g.t - t) <= tw && Math.abs(g.h - h) <= Math.max(7, hw * h)).map((g) => g.r).sort((a, c) => a - c);
      if (list.length >= 30) return [0.1, 0.25, 0.5, 0.75, 0.9].map((q) => quantile(list, q));
    }
  }
  return [0, 0, 0, 0, 0];
}
console.log("Group residuals:", groupResiduals.length);

console.log("Backtest at drop deadline:", JSON.stringify(backtest.atDropDeadline), "coverage80", backtest.coverage80.toFixed(3));

/* ---------- Final model: all finished terms, forecast the term in progress ---------- */
if (!current) throw new Error("No term in progress to forecast");
const finalModel = train(concat(complete.map((t) => rowsFor(t, { sample: 10 }))));
const tNow = current.last;
const grid = [...new Set([...[3, 7, 14, 21, 28].map((h) => tNow + h), ...Array.from({ length: 30 }, (_, k) => tNow + 35 + 7 * k), current.cs, current.dd])]
  .filter((T) => T > tNow && T <= current.dd).sort((a, b) => a - b);
const prev = prevOf(current);
const x = new Float32Array(F);
const sections = {};
const deptFan = new Map(); // dept -> grid -> p50 sum
const deptCount = new Map(); // dept -> modelled sections
const r3 = (v) => Math.round(v);
for (const sec of current.sections.values()) {
  const e = sec.E[tNow];
  const c = sec.C[tNow];
  const fan = grid.map((T) => {
    if (c <= 0 || Math.max(...sec.C) < MIN_CAPACITY) return [e, e, e];
    features(current, prev, sec, tNow, T, x, 0);
    const yhat = predict(finalModel, x, 0);
    const q = RESID[cellOf(tNow, T - tNow)];
    const at = (g) => Math.max(0, Math.expm1(lg(e) + yhat + g));
    return [at(q[QS.indexOf(0.1)]), Math.max(0, Math.expm1(lg(e) + yhat)), at(q[QS.indexOf(0.9)]), yhat, q, expected(e, yhat, q)];
  });
  for (const dept of [sec.dept, "ALL"]) {
    if (!deptFan.has(dept)) deptFan.set(dept, grid.map(() => 0));
    const sums = deptFan.get(dept);
    fan.forEach((f, k) => { sums[k] += f[5] ?? f[1]; });
  }
  if (c < MIN_CAPACITY) continue;
  for (const dept of [sec.dept, "ALL"]) deptCount.set(dept, (deptCount.get(dept) || 0) + 1);
  const pick = (T) => fan[grid.indexOf(T)];
  const end = pick(current.dd);
  const cls = pick(current.cs) || end;
  // Chance of ending full: share of the residual distribution that lands at or above capacity.
  let pFull = e >= c ? 1 : 0;
  if (end[4]) {
    const need = lg(c) - lg(e) - end[3];
    pFull = Math.max(pFull, applyIso(ISO, end[4].filter((g) => g >= need).length / QS.length));
  }
  sections[sec.id] = [sec.code, e, c, r3(cls[0]), r3(cls[1]), r3(cls[2]), r3(end[0]), r3(end[1]), r3(end[2]), Math.round(pFull * 100)];
}
const series = (arr, to) => Array.from(arr.slice(0, to + 1), (v) => Math.round(v));
const depts = {};
for (const [dept, sums] of deptFan) {
  const actual = dept === "ALL" ? current.total : current.depts.get(dept);
  if (!actual || actual[tNow] < 1) continue;
  const prevActual = prev ? (dept === "ALL" ? prev.total : prev.depts.get(dept)) : null;
  const fan = grid.map((T, k) => {
    const q = groupBand(deptCount.get(dept) || 1, tNow, T - tNow);
    const p = sums[k];
    return [T, ...q.map((g) => Math.round(p * Math.exp(g)))];
  });
  // Light 3-point smoothing along the horizon: band edges come from finite backtest samples.
  const smooth = fan.map((row, k) => row.map((v, j) => (j === 0 ? v : Math.round((fan[Math.max(0, k - 1)][j] + v + fan[Math.min(fan.length - 1, k + 1)][j]) / 3))));
  depts[dept] = { actual: series(actual, tNow), fan: smooth, last: prevActual ? series(prevActual, prev.dd) : null };
}

const out = {
  version: 1,
  builtAt: new Date().toISOString(),
  term: current.term,
  opening: current.opening,
  classesStart: current.cs,
  dropDeadline: current.dd,
  today: tNow,
  lastTerm: prev ? { term: prev.term, opening: prev.opening, classesStart: prev.cs, dropDeadline: prev.dd } : null,
  trainedOn: complete.map((t) => t.term),
  method: { trees: GB.trees, depth: GB.depth, rate: GB.rate },
  backtest: {
    ...backtest,
    atDropDeadline: Object.fromEntries(Object.entries(backtest.atDropDeadline).map(([k, v]) => [k, Math.round(v * 1000) / 1000])),
    byPhase: backtest.byPhase.map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "number" ? Math.round(v * 1000) / 1000 : v]))),
    coverage80: Math.round(backtest.coverage80 * 1000) / 1000,
  },
  diagnostics,
  importance: FEATURES.map(([key, label], f) => [key, label, Math.round(finalModel.importance[f] * 1000) / 1000]).sort((a, b) => b[2] - a[2]),
  sectionFields: ["code", "enrolled", "capacity", "classesLow", "classesMid", "classesHigh", "dropLow", "dropMid", "dropHigh", "chanceFull"],
  sections,
  depts,
  seatOpenings: seatOpeningTable,
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`Wrote ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB), ${Object.keys(sections).length} sections, day ${tNow} of ${current.dd}`);
