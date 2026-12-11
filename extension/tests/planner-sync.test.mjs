import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalogToVergil, vergilTerm, sectionOf, cleanSitePlan, missingFromPlanner, plannerSearchUrl } from "../src/lib/planner-sync.js";
import { vergilCodeToCatalog } from "../src/lib/vergil.js";

test("codes and terms convert to Vergil's form and back", () => {
  assert.equal(catalogToVergil("COMS W4111"), "COMS4111W");
  assert.equal(catalogToVergil("qmss gr5015"), "QMSS5015GR");
  assert.equal(catalogToVergil("COMS BC3168"), "COMS3168BC");
  assert.equal(catalogToVergil("NOT A CODE"), null);
  for (const code of ["COMS W4111", "QMSS GR5015", "MATH GU4061", "COMS BC3168"]) assert.equal(vergilCodeToCatalog(catalogToVergil(code)), code);
  assert.equal(vergilTerm("2026-Spring"), "20261");
  assert.equal(vergilTerm("2026-Summer"), "20262");
  assert.equal(vergilTerm("2026-Fall"), "20263");
  assert.equal(vergilTerm("oxford:2026-Fall"), null);
  assert.equal(sectionOf("W4111-20261-002"), "002");
  assert.equal(sectionOf("X-AU1"), "AU1");
  assert.equal(sectionOf("broken"), null);
});

test("the website's saved plan is cleaned to Columbia terms and class IDs", () => {
  const out = cleanSitePlan({
    "2026-Spring": [{ classId: "W4111-20261-002", code: "coms  w4111" }, { classId: "W4111-20261-002", code: "COMS W4111" }, { classId: "<x>", code: "COMS W4111" }, { code: "MATH GU4061" }],
    "oxford:2026-Fall": [{ classId: "A-001", code: "ECO 201" }],
    _meta: { x: 1 },
  });
  assert.deepEqual(out, { "2026-Spring": [{ classId: "W4111-20261-002", code: "COMS W4111" }] });
  assert.deepEqual(cleanSitePlan(null), {});
  assert.deepEqual(cleanSitePlan([1, 2]), {});
});

test("only plan sections missing from My Planner are offered, once each", () => {
  const planner = [{ code: "QMSS5015GR", section: "001" }];
  const site = [{ classId: "GR5015-20261-001", code: "QMSS GR5015" }, { classId: "W4111-20261-002", code: "COMS W4111" }];
  const ext = [{ classId: "W4111-20261-002", code: "COMS W4111" }, { classId: "GU4061-20261-002", code: "MATH GU4061" }];
  assert.deepEqual(missingFromPlanner(planner, site, ext), [
    { code: "COMS W4111", vergilCode: "COMS4111W", section: "002", classId: "W4111-20261-002" },
    { code: "MATH GU4061", vergilCode: "MATH4061GU", section: "002", classId: "GU4061-20261-002" },
  ]);
  assert.deepEqual(missingFromPlanner([{ code: "QMSS5015GR", section: "002" }], site.slice(0, 1)).length, 1, "a different section is still missing");
  assert.equal(plannerSearchUrl({ vergilCode: "COMS4111W" }, "2026-Spring"), "https://vergil.columbia.edu/vergil/search?keyword=COMS4111W&hc=true&term=20261");
});

test("real catalog class IDs carry the section number", () => {
  const sections = JSON.parse(readFileSync(new URL("../../data/courses-2026-Spring.json", import.meta.url), "utf8"));
  const db = sections.find((s) => s.code === "COMS W4111");
  assert.equal(sectionOf(db.classId), "002");
  const bad = sections.filter((s) => catalogToVergil(s.code) && !sectionOf(s.classId)).length;
  assert.ok(bad / sections.length < 0.01, `class IDs without a section number: ${bad}`);
});

test("site-plan.js reads the schedule and Planner semesters, and marks the page", async () => {
  const { readFileSync } = await import("node:fs");
  const vm = await import("node:vm");
  const source = readFileSync(new URL("../src/content/site-plan.js", import.meta.url), "utf8");
  const store = {
    "cu-auth-user": JSON.stringify({ email: " Student@Columbia.edu " }),
    "antivergil-profile-v1:student@columbia.edu:schedules": JSON.stringify({ "2027-Spring": [{ classId: "W4111-20271-001", code: "COMS W4111", title: "not read" }], "oxford:2027-Spring": [{}] }),
    "antivergil-profile-v1:student@columbia.edu:planner-sections": JSON.stringify({ "2027-Spring": [{ classId: "G4235-20271-001", code: "STAT GU4235" }] }),
  };
  const sent = [];
  const dataset = {};
  const context = {
    window: {}, localStorage: { getItem: (key) => store[key] ?? null },
    document: { hidden: false, documentElement: { dataset }, addEventListener() {} },
    chrome: { runtime: { sendMessage: (message) => { sent.push(message); return Promise.resolve(); } } },
    setInterval() {},
  };
  context.window.addEventListener = () => {};
  vm.runInNewContext(source, context);
  assert.equal(dataset.antivergilVergilSync, "on");
  const plan = JSON.parse(JSON.stringify(sent[0].plan));
  assert.deepEqual(plan, {
    signedIn: true,
    schedules: { "2027-Spring": [{ classId: "W4111-20271-001", code: "COMS W4111" }] },
    planner: { "2027-Spring": [{ classId: "G4235-20271-001", code: "STAT GU4235" }] },
  });
  assert.deepEqual(cleanSitePlan(plan.planner), plan.planner);
});
