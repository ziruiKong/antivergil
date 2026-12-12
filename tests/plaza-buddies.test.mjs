import test from "node:test";
import assert from "node:assert/strict";
import { campusPlaza } from "../netlify/functions/lib/campus-plaza.mjs";

// A stand-in for the database: each query is answered by the first rule whose pattern matches its text.
function fakeSql(rules) {
  const seen = [];
  const sql = (strings, ...values) => {
    const text = strings.join("?").replace(/\s+/g, " ");
    seen.push({ text, values });
    const rule = rules.find(([pattern]) => pattern.test(text));
    return Promise.resolve(rule ? rule[1](values, text) : []);
  };
  return { sql, seen };
}

const put = (body) => new Request("https://example.test/api/schedule?plaza=1", {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

async function run(body, rules = []) {
  const { sql, seen } = fakeSql([[/campus_account_restrictions/, () => []], ...rules]);
  let result;
  await campusPlaza(put(body), (data, status = 200) => { result = { data, status }; return result; }, sql, "me");
  return { ...result, seen };
}

test("best answer: only the asker can pick, and only a reply on that post", async () => {
  const notMine = await run({ action: "best-answer", postId: "7", commentId: "9" }, [
    [/SELECT author FROM campus_plaza_posts/, () => [{ author: "someone-else" }]],
  ]);
  assert.equal(notMine.status, 403);

  const otherPost = await run({ action: "best-answer", postId: "7", commentId: "9" }, [
    [/SELECT author FROM campus_plaza_posts/, () => [{ author: "me" }]],
    [/FROM campus_plaza_comments/, () => []],
  ]);
  assert.equal(otherPost.status, 404);

  const ok = await run({ action: "best-answer", postId: "7", commentId: "9" }, [
    [/SELECT author FROM campus_plaza_posts/, () => [{ author: "me" }]],
    [/FROM campus_plaza_comments/, () => [{ id: "9" }]],
  ]);
  assert.equal(ok.status, 200);
  assert.equal(ok.data.bestCommentId, "9");
  assert.ok(ok.seen.some((query) => /UPDATE campus_plaza_posts SET best_comment_id/.test(query.text)));

  const cleared = await run({ action: "best-answer", postId: "7", commentId: null }, [
    [/SELECT author FROM campus_plaza_posts/, () => [{ author: "me" }]],
  ]);
  assert.equal(cleared.data.bestCommentId, null);

  const bad = await run({ action: "best-answer", postId: "7; drop", commentId: "9" });
  assert.equal(bad.status, 400);
});

test("buddies: joining needs a real course list and returns who else is on it", async () => {
  const empty = await run({ action: "buddy-join", courses: ["", "<script>"] });
  assert.equal(empty.status, 400);

  const joined = await run({ action: "buddy-join", courses: ["coms  w1004", "COMS W1004", "STAT GU4001"], note: "Midterm prep" }, [
    [/FROM campus_buddy_pool pool/, () => [{ subject: "google:secret", code: "abcdefghijkl", name: "Maya", note: "", sharedCourses: ["COMS W1004"], isFriend: false }]],
  ]);
  assert.equal(joined.status, 200);
  assert.deepEqual(joined.data.courses, ["COMS W1004", "STAT GU4001"]);
  assert.equal(joined.data.people.length, 1);
  assert.equal(joined.data.people[0].subject, undefined, "account ids stay on the server");
});

test("buddies: the list is only for people who joined, and never matches at random", async () => {
  const notJoined = await run({ action: "buddy-status" }, [[/SELECT courses, note FROM campus_buddy_pool/, () => []]]);
  assert.equal(notJoined.status, 200);
  assert.equal(notJoined.data.inPool, false);
  assert.deepEqual(notJoined.data.people, []);
  assert.ok(!notJoined.seen.some((query) => /FROM campus_buddy_pool pool/.test(query.text)), "outsiders see nobody");

  const listed = await run({ action: "buddy-status" }, [
    [/SELECT courses, note FROM campus_buddy_pool/, () => [{ courses: ["COMS W1004"], note: "" }]],
    [/FROM campus_buddy_pool pool/, () => [
      { subject: "google:a", code: "aaaaaaaaaaaa", name: "Maya", sharedCourses: ["COMS W1004"], isFriend: true },
      { subject: "google:b", code: "bbbbbbbbbbbb", name: "Lin", sharedCourses: ["COMS W1004"], isFriend: null },
    ]],
  ]);
  assert.equal(listed.data.people.length, 2);
  assert.equal(listed.data.people[0].isFriend, true);
  assert.equal(listed.data.people[1].isFriend, false);
  assert.ok(listed.data.people.every((person) => person.subject === undefined));
  assert.ok(!listed.seen.some((query) => /random\(\)/.test(query.text)));

  const gone = await run({ action: "buddy-match" });
  assert.equal(gone.status, 400);
});
