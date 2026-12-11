import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFeed, alertsToShow, notificationFor, POLL_MINUTES } from "../src/lib/seat-alerts.js";

const now = Date.parse("2027-01-20T15:00:00Z");
const at = (minutesAgo) => new Date(now - minutesAgo * 60000).toISOString();

test("the feed keeps well-formed alerts and only antivergil.cc links", () => {
  const feed = cleanFeed({ alerts: [
    { id: 3, title: "Seats reopened · IEOR E4004", body: "40/40 → 39/40", url: "https://antivergil.cc/course/ieor-e4004/?term=2027-Spring", term: "2027-Spring", callNumber: "11577", at: at(5) },
    { id: 2, title: "Section full · COMS W4111", url: "https://evil.example/", term: "oxford:x", callNumber: "abc", at: "nope" },
    { id: -1, title: "bad id" },
    { id: "x" },
  ] });
  assert.deepEqual(feed.map((a) => a.id), [2, 3]);
  assert.equal(feed[0].url, "https://antivergil.cc/");
  assert.equal(feed[0].term, "");
  assert.equal(feed[0].callNumber, "");
  assert.equal(feed[0].at, null);
  assert.equal(feed[1].url, "https://antivergil.cc/course/ieor-e4004/?term=2027-Spring");
  assert.deepEqual(cleanFeed(null), []);
  assert.deepEqual(cleanFeed({ alerts: "x" }), []);
});

test("first poll shows only the last 30 minutes; later polls show what is new", () => {
  const feed = cleanFeed({ alerts: [
    { id: 1, title: "Old", at: at(300) },
    { id: 2, title: "Recent", at: at(10) },
  ] });
  assert.deepEqual(alertsToShow(feed, null, now), { show: [feed[1]], lastId: 2 });
  assert.deepEqual(alertsToShow(feed, 1, now), { show: [feed[1]], lastId: 2 });
  assert.deepEqual(alertsToShow(feed, 2, now), { show: [], lastId: 2 });
  assert.deepEqual(alertsToShow([], 7, now), { show: [], lastId: 7 });
  const many = cleanFeed({ alerts: Array.from({ length: 9 }, (_, i) => ({ id: i + 1, title: `A${i}`, at: at(1) })) });
  assert.equal(alertsToShow(many, 0, now).show.length, 5);
});

test("notifications are basic, branded and sticky only for reopened seats", () => {
  const [reopened, full] = cleanFeed({ alerts: [{ id: 1, title: "Seats reopened · X" }, { id: 2, title: "Section full · Y" }] });
  assert.equal(notificationFor(reopened).type, "basic");
  assert.equal(notificationFor(reopened).iconUrl, "icons/icon-128.png");
  assert.equal(notificationFor(reopened).requireInteraction, true);
  assert.equal(notificationFor(full).requireInteraction, false);
  assert.equal(notificationFor(full).message, "Open Antivergil for details.");
  assert.ok(POLL_MINUTES >= 1);
});

test("notifications stay an optional permission", () => {
  const manifest = JSON.parse(readFileSync(new URL("../src/manifest.base.json", import.meta.url), "utf8"));
  assert.ok(!manifest.permissions.includes("notifications"));
  assert.deepEqual(manifest.optional_permissions, ["notifications"]);
  assert.ok(manifest.permissions.includes("alarms"));
});
