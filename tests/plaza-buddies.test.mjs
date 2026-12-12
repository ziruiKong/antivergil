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

test("buddies: joining needs a real course list, matching needs joining first", async () => {
  const empty = await run({ action: "buddy-join", courses: ["", "<script>"] });
  assert.equal(empty.status, 400);

  const joined = await run({ action: "buddy-join", courses: ["coms  w1004", "COMS W1004", "STAT GU4001"], note: "Midterm prep" });
  assert.equal(joined.status, 200);
  assert.deepEqual(joined.data.courses, ["COMS W1004", "STAT GU4001"]);

  const notJoined = await run({ action: "buddy-match" }, [[/SELECT courses FROM campus_buddy_pool/, () => []]]);
  assert.equal(notJoined.status, 409);
  assert.equal(notJoined.data.code, "BUDDY_NOT_JOINED");

  const foreign = await run({ action: "buddy-match", course: "MATH UN1101" }, [
    [/SELECT courses FROM campus_buddy_pool/, () => [{ courses: ["COMS W1004"] }]],
  ]);
  assert.equal(foreign.status, 400);
});

test("buddies: a match hides the other person's account id and is remembered", async () => {
  const found = await run({ action: "buddy-match" }, [
    [/SELECT courses FROM campus_buddy_pool/, () => [{ courses: ["COMS W1004"] }]],
    [/ORDER BY random\(\)/, () => [{ subject: "google:secret", code: "abcdefghijkl", name: "Maya", note: "", sharedCourses: ["COMS W1004"] }]],
  ]);
  assert.equal(found.status, 200);
  assert.equal(found.data.match.name, "Maya");
  assert.equal(found.data.match.subject, undefined);
  assert.ok(found.seen.some((query) => /INSERT INTO campus_buddy_matches/.test(query.text)));

  const none = await run({ action: "buddy-match" }, [
    [/SELECT courses FROM campus_buddy_pool/, () => [{ courses: ["COMS W1004"] }]],
  ]);
  assert.deepEqual(none.data, { match: null });
});
