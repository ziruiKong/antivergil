import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { cleanSemesterPlan } from "../netlify/functions/semester-plan.mjs";

const source = readFileSync(new URL("../plan-share.js", import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
function load(hash = "") {
  const window = {};
  vm.runInNewContext(source, { window, location: { hash, origin: "https://antivergil.cc" }, TextEncoder, TextDecoder, btoa, atob, Uint8Array, document: {} });
  return window.AntivergilPlanShare;
}

test("a plan survives the link round trip, including a non-Latin name", () => {
  const share = load();
  const plan = { name: "Alex 李", startTerm: "2027-Spring", programId: "gsas-ma-qmss", semesters: [["STAT GU4235", "QMSS GR5010"], ["QMSS GR5999"], [], []] };
  const link = share.linkFor(plan);
  assert.match(link, /^https:\/\/antivergil\.cc\/planner\/#plan=[\w-]+$/);
  const back = plain(share.decode(link.split("#plan=")[1]));
  assert.deepEqual(back, { ...plan, semesters: [["STAT GU4235", "QMSS GR5010"], ["QMSS GR5999"]] }, "trailing empty semesters are dropped");
});

test("damaged or hostile links decode to null or a cleaned plan", () => {
  const share = load();
  assert.equal(share.decode("not-base64!"), null);
  assert.equal(share.decode(""), null);
  assert.equal(share.decode("x".repeat(13000)), null);
  const encode = (body) => Buffer.from(JSON.stringify(body)).toString("base64url");
  assert.equal(share.decode(encode({ v: 1, s: [[], []] })), null, "an empty plan is not a plan");
  const cleaned = plain(share.decode(encode({ v: 1, n: "<b>x</b>", t: "2027-Summer", p: "bad id!", s: [["coms w4111", "COMS W4111", "DROP TABLE", 42], ["COMS W4111", "STAT GU4235"]] })));
  assert.deepEqual(cleaned, { name: "bx/b", startTerm: "", programId: "", semesters: [["COMS W4111"], ["STAT GU4235"]] });
});

test("a link in the URL at load time is kept for the Planner", () => {
  const share = load("#plan=abc");
  assert.equal(share.hasLink(), true);
  assert.equal(load("#degree-audit").hasLink(), false);
});

test("comparison matches semesters by term and flags courses taken in another semester", () => {
  const share = load();
  const mine = { startTerm: "2027-Spring", semesters: [["STAT GU4235", "QMSS GR5051", "COMS W4995"], ["QMSS GR5999"]] };
  const theirs = { startTerm: "2027-Fall", semesters: [["QMSS GR5999", "QMSS GR5051"], ["QMSS GR5022"]] };
  const result = plain(share.compare(mine, theirs));
  assert.deepEqual(result.rows.map((row) => row.key), ["2027-Spring", "2027-Fall", "2028-Spring"]);
  const fall = result.rows[1];
  assert.deepEqual(fall.both, ["QMSS GR5999"]);
  assert.deepEqual(fall.theirs, ["QMSS GR5051"]);
  assert.deepEqual(fall.movedTheirs, ["QMSS GR5051"]);
  assert.deepEqual(result.rows[0].movedMine, ["QMSS GR5051"]);
  assert.deepEqual(result.theirsOnly, ["QMSS GR5022"]);
  assert.deepEqual(result.mineOnly.sort(), ["COMS W4995", "STAT GU4235"]);
  assert.equal(Math.round(result.overlap * 100), 40); // 2 shared of 5
});

test("without start terms, semesters line up by number", () => {
  const share = load();
  const result = plain(share.compare({ startTerm: "", semesters: [["A B1000"]] }, { startTerm: "2027-Fall", semesters: [["A B1000"], ["C D2000"]] }));
  assert.deepEqual(result.rows.map((row) => row.key), ["sem-1", "sem-2"]);
});

test("merging puts their courses in my semester of the same term and skips terms I don't have", () => {
  const share = load();
  const mine = { startTerm: "2027-Spring", semesters: [["STAT GU4235"], []] };
  const theirs = { startTerm: "2026-Fall", semesters: [["OLD C1000"], ["QMSS GR5010", "STAT GU4235"], ["QMSS GR5022"]] };
  const merged = plain(share.mergeMissing(mine, theirs));
  assert.deepEqual(merged.semesters, [["STAT GU4235", "QMSS GR5010"], ["QMSS GR5022"]]);
  assert.deepEqual(merged.added, ["QMSS GR5010", "QMSS GR5022"]);
  assert.deepEqual(merged.skipped, ["OLD C1000"], "2026 Fall is before my plan starts");
});

test("the server keeps a valid start term and drops anything else", () => {
  assert.equal(cleanSemesterPlan({ semesters: [["COMS W4111"]], startTerm: "2027-Spring" }).startTerm, "2027-Spring");
  assert.equal(cleanSemesterPlan({ semesters: [["COMS W4111"]], startTerm: "2027-Summer" }).startTerm, undefined);
  assert.equal(cleanSemesterPlan({ semesters: [["COMS W4111"]], startTerm: "<script>" }).startTerm, undefined);
});
