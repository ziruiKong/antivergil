import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const html = read("handbook.html");

test("handbook: every image and stylesheet it uses exists", () => {
  const files = [...html.matchAll(/(?:src|href)="((?:assets\/|handbook\.)[^"?#]+)/g)].map((m) => m[1]);
  assert.ok(files.length >= 10);
  for (const file of files) assert.ok(existsSync(new URL(file, root)), `missing ${file}`);
});

test("handbook: Guide links point at real Guide entries", () => {
  const guide = read("guide-data.js");
  const slugs = [...html.matchAll(/\/guide\/\?r=([a-z-]+)/g)].map((m) => m[1]);
  assert.ok(slugs.length > 0);
  for (const slug of slugs) assert.match(guide, new RegExp(`slug: "${slug}"`), `no Guide entry ${slug}`);
});

test("handbook: faces pair into sheets and every chapter starts on a left-hand page", () => {
  const box = html.slice(html.indexOf("<div class=\"faces\" id=\"faces\">"), html.lastIndexOf("</div>"));
  const faces = [...box.matchAll(/<section class="face[^"]*"([^>]*)>/g)].map((m) => m[1]);
  assert.equal(faces.length % 2, 0, "an odd face would leave a sheet without a back");
  const chapters = faces.map((attrs, i) => [attrs.match(/data-tab="([^"]+)"/)?.[1], attrs.match(/id="([a-z]+)"/)?.[1], i]).filter(([tab]) => tab);
  assert.equal(chapters.length, 8);
  for (const [tab, id, i] of chapters) {
    assert.ok(id, `${tab} needs an id for the contents page`);
    assert.equal(i % 2, 1, `${tab} must be the back of a sheet, so it opens on the left`);
    assert.match(html, new RegExp(`data-chapter="${id}"`), `contents has no line for ${id}`);
  }
  assert.ok(faces.length >= 30, "each chapter has at least two spreads");
});

test("handbook: no page of its own, shipped as files for the floating window", () => {
  const build = read("build-site.mjs");
  for (const file of ["handbook.html", "handbook.css", "handbook.js", "handbook-paper.js"]) assert.ok(build.includes(`"${file}"`), `${file} is not in runtimeFiles`);
  assert.ok(!build.includes('writeRoute("handbook"'), "the handbook has no route of its own");
  assert.ok(!read("guide.html").includes('href="/handbook/"'));
  assert.match(html, /<meta name="robots" content="noindex">/);
});

test("handbook: the AI bar has a book icon that opens it over the page", () => {
  const shell = read("ai-shell.js");
  assert.match(shell, /<button type="button" class="av-ai-book" data-ai-side-book/);
  assert.ok(shell.includes('src="/handbook.html?embed=1"'));
  assert.ok(shell.includes('setAttribute("popover", "manual")'), "it floats in the top layer, above the top bar");
  assert.match(shell, /handbook:close/);
  assert.match(read("handbook.js"), /handbook:close/);
});

// ── The WebGL paper (handbook-paper.js): its geometry runs without a browser.
const paperSource = read("handbook-paper.js");
const paper = (() => {
  const window = {};
  vm.runInNewContext(paperSource, { window });
  return window.AntivergilPaper;
})();
const EYE_Z = 5000;
const seenX = (p) => (p[0] * EYE_Z) / (EYE_Z - p[2]); // where a point appears, across the spread

test("handbook paper: loaded before the book, on the same version, its canvas sized to its view", () => {
  const scripts = [...html.matchAll(/<script src="(handbook(?:-paper)?\.js)\?v=([^"]+)" defer><\/script>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(scripts.map(([file]) => file), ["handbook-paper.js", "handbook.js"]);
  assert.equal(scripts[0][1], scripts[1][1], "both files must change version together");
  const margin = Number(paperSource.match(/const MARGIN = (\d+);/)?.[1]);
  const rule = read("handbook.css").match(/\.paper-gl \{[^}]*\}/)?.[0] || "";
  assert.ok(margin > 0, "MARGIN not found");
  assert.match(rule, new RegExp(`left: -${margin}px; top: -${margin}px; width: ${1200 + 2 * margin}px; height: ${860 + 2 * margin}px;`),
    "the canvas must cover exactly the view the shaders project into");
});

test("handbook paper: a sheet bends without stretching, never dips into the desk, and lies flat at both ends", () => {
  for (const dir of [1, -1]) {
    for (const cy of [-1, -0.6, -0.2, 0, 0.2, 0.6, 1]) {
      for (const hard of [false, true]) {
        for (const [u, v] of [[0, 0], [300, 200], [600, 860], [640, 430]]) {
          const start = paper.point(u, v, paper.shape(0, dir, cy, hard));
          const end = paper.point(u, v, paper.shape(1, dir, cy, hard));
          for (const [got, want] of [[start, [u, v, 0]], [end, [-u, v, 0]]]) {
            for (let k = 0; k < 3; k += 1) assert.ok(Math.abs(got[k] - want[k]) < 1e-6, `dir ${dir} cy ${cy}: (${u},${v}) → ${got}`);
          }
        }
        for (let t = 0.05; t < 1; t += 0.05) {
          const sh = paper.shape(t, dir, cy, hard);
          for (let v = 0; v <= 860; v += 43) {
            for (let u = 0; u <= 640; u += 32) {
              const p = paper.point(u, v, sh);
              assert.ok(p[2] > -1e-6, `below the desk at t ${t.toFixed(2)}, (${u},${v})`);
              for (const [du, dv] of [[32, 0], [0, 43]]) {
                if (u + du > 640 || v + dv > 860) continue;
                const q = paper.point(u + du, v + dv, sh);
                const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
                assert.ok(Math.abs(d / Math.hypot(du, dv) - 1) < 0.005, `paper stretched at t ${t.toFixed(2)}, (${u},${v})`);
              }
            }
          }
        }
      }
    }
  }
});

test("handbook paper: where you hold the page decides how it folds; covers swing as boards", () => {
  // How far the bottom corner has come over ahead of the top one, as you see it, early in a turn.
  const lead = (cy) => {
    const sh = paper.shape(0.15, 1, cy, false);
    return seenX(paper.point(600, 0, sh)) - seenX(paper.point(600, 860, sh));
  };
  assert.ok(lead(1) > 150, "held at the bottom corner, that corner comes over first");
  assert.ok(lead(-1) < -150, "held at the top corner, that corner comes over first");
  assert.ok(Math.abs(lead(0)) < 0.15 * lead(1), "held at the middle of the edge, the page rolls over all but straight");
  assert.ok(Math.abs(lead(1) + lead(-1)) < 1e-6, "top and bottom are mirror images");
  for (const t of [0.2, 0.5, 0.8]) {
    const sh = paper.shape(t, 1, 0.7, true);
    for (const [u, v] of [[100, 50], [600, 860], [640, 300]]) {
      const p = paper.point(u, v, sh);
      const want = [u * Math.cos(Math.PI * t), v, u * Math.sin(Math.PI * t)];
      for (let k = 0; k < 3; k += 1) assert.ok(Math.abs(p[k] - want[k]) < 1e-6, `a cover bent at t ${t}`);
    }
  }
});

test("handbook paper: the point you hold travels one way across the spread, so a drag can solve for it", () => {
  // Lifting the page brings its edge nearer the eye, which may push it out a few units before it
  // comes over; anything more and the drag would jump between two positions.
  for (const dir of [1, -1]) {
    for (const cy of [-1, -0.5, 0, 0.5, 1]) {
      for (const [u, v] of [[600, 860], [600, 0], [600, 430], [560, 820], [400, 700]]) {
        let last = Infinity;
        for (let t = 0; t <= 1.0001; t += 0.005) {
          const x = seenX(paper.point(u, v, paper.shape(Math.min(1, t), dir, cy, false)));
          assert.ok(x - last < 4, `dir ${dir} cy ${cy} (${u},${v}) moves back at t ${t.toFixed(3)}`);
          last = x;
        }
        assert.ok(seenX(paper.point(u, v, paper.shape(0.5, dir, cy, false))) < u - 100, "half way over, it has left its place");
      }
    }
  }
});

test("handbook: a page turn repaints nothing it does not have to", () => {
  const js = read("handbook.js");
  // A custom property set on the book (or the stage around it) is inherited by every page, and
  // Chrome repaints them all: a dropped frame in the middle of a turn.
  assert.doesNotMatch(js, /\b(book|stage)\.style\.setProperty\(/);
  // A turning sheet steps aside by opacity; hiding it would make Chrome paint the page again.
  assert.doesNotMatch(js + paperSource, /sheets?\[?[^\]\s]*\]?\.style\.visibility/);
  assert.match(js, /const conceal = \(sheet\) => \{ sheet\.style\.opacity = "0"; sheet\.style\.pointerEvents = "none"; \};/);
});
