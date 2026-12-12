import test from "node:test";
import assert from "node:assert/strict";
import {
  chosenKind, cleanTerm, finalKind, instructorKey, maxBytesFor, parseSyllabusFacts, plainSyllabusFacts,
  rankLibrary, requestNoticeBody, storedFacts, uploadPoints,
} from "../netlify/functions/lib/syllabus.mjs";

test("points: a new syllabus earns 3, the same one again earns nothing, other files 1", () => {
  assert.equal(uploadPoints("syllabus", false), 3);
  assert.equal(uploadPoints("syllabus", true), 0);
  assert.equal(uploadPoints("notes", false), 1);
  assert.equal(uploadPoints("file", true), 1);
});

test("size limits: syllabi and auto uploads 3 MB, everything else 1 MB", () => {
  assert.equal(maxBytesFor("syllabus"), 3 * 1048576);
  assert.equal(maxBytesFor("auto"), 3 * 1048576);
  assert.equal(maxBytesFor("exam"), 1048576);
});

test("terms and instructors are normalised for duplicate checks", () => {
  assert.equal(cleanTerm("Fall 2026"), "2026-Fall");
  assert.equal(cleanTerm("autumn 2025"), "2025-Fall");
  assert.equal(cleanTerm("2027-Spring"), "2027-Spring");
  assert.equal(cleanTerm("sometime"), "");
  assert.equal(instructorKey("Smith, Jane"), instructorKey("jane  SMITH"));
  assert.notEqual(instructorKey("Jane Smith"), instructorKey("John Smith"));
});

test("the AI's read is checked field by field", () => {
  const facts = parseSyllabusFacts(`Here you go: {"kind":"syllabus","isSyllabus":true,"term":"Fall 2026","instructor":"Jane Doe",
    "grading":[{"item":"Midterm","weight":30},{"item":"Final","weight":"40"},{"item":"Bad","weight":400},{"item":"","weight":10}],
    "exams":[{"name":"Midterm","date":"2026-10-21","when":"Oct 21"},{"name":"Final","date":"Dec 16"}],
    "hoursPerWeek":9,"workload":"Weekly problem sets","textbooks":["Book A"],"summary":"Databases.","title":"Syllabus / Fall 2026.pdf",
    "containsStudentRecord":false}`);
  assert.equal(facts.kind, "syllabus");
  assert.equal(facts.term, "2026-Fall");
  assert.deepEqual(facts.grading, [{ item: "Midterm", weight: 30 }, { item: "Final", weight: 40 }]);
  assert.equal(facts.exams[0].date, "2026-10-21");
  assert.equal(facts.exams[1].date, "", "a date that is not YYYY-MM-DD is dropped");
  assert.equal(facts.title, "Syllabus - Fall 2026");
  assert.equal(facts.hoursEstimated, false);
  assert.equal(parseSyllabusFacts("no json here"), null);
});

test("weekly hours the syllabus does not state are kept as an AI estimate", () => {
  const facts = parseSyllabusFacts(`{"kind":"syllabus","hoursPerWeek":8.5,"hoursEstimated":true}`);
  assert.equal(facts.hoursPerWeek, 8.5);
  assert.equal(facts.hoursEstimated, true);
  assert.equal(parseSyllabusFacts(`{"kind":"notes","hoursPerWeek":null,"hoursEstimated":true}`).hoursEstimated, false, "no hours, no estimate");
  assert.equal(parseSyllabusFacts(`{"kind":"syllabus","hoursPerWeek":400}`).hoursPerWeek, null);
});

test("weights that add up far past 100 are treated as misread", () => {
  const facts = parseSyllabusFacts(`{"kind":"syllabus","grading":[{"item":"HW","weight":90},{"item":"Exam","weight":90}]}`);
  assert.deepEqual(facts.grading, []);
});

test("the chosen type stands unless the AI is sure a 'syllabus' is not one; auto takes the AI's type", () => {
  assert.equal(finalKind("syllabus", { isSyllabus: true, kind: "syllabus" }), "syllabus");
  assert.equal(finalKind("syllabus", { isSyllabus: false, kind: "notes" }), "notes");
  assert.equal(finalKind("syllabus", { isSyllabus: undefined, kind: "file" }), "syllabus", "a fallback read never overrides");
  assert.equal(finalKind("notes", { isSyllabus: true, kind: "syllabus" }), "notes");
  assert.equal(finalKind("auto", { kind: "exam" }), "exam");
  assert.equal(finalKind("auto", null), "file");
  assert.equal(chosenKind("AUTO"), "auto");
  assert.equal(chosenKind("study guide"), "study_guide");
  assert.equal(chosenKind("anything"), "file");
});

test("only a syllabus keeps grading, exams and workload", () => {
  const facts = { summary: "S", grading: [{ item: "A", weight: 100 }], exams: [], hoursPerWeek: 5, workload: "", textbooks: [] };
  assert.deepEqual(Object.keys(storedFacts("syllabus", facts)).sort(), ["exams", "grading", "hoursEstimated", "hoursPerWeek", "summary", "textbooks", "workload"]);
  assert.equal(storedFacts("syllabus", { ...facts, hoursEstimated: true }).hoursChecked, true, "an AI read is never re-asked for hours");
  assert.deepEqual(storedFacts("notes", facts), { summary: "S" });
  assert.equal(storedFacts("notes", { summary: "" }), null);
});

test("the plain-text reading finds grading lines, dated exams and the term", () => {
  const facts = plainSyllabusFacts(`COMS W4111 Introduction to Databases — Syllabus
Fall 2026
Instructor: Jane Doe
Grading
Homework 20%
Project: 30%
Midterm exam 20%
Final exam 30%
Midterm exam: Oct 21 in class
Final exam: Dec 16`);
  assert.equal(facts.term, "2026-Fall");
  assert.equal(facts.isSyllabus, true);
  assert.equal(facts.instructor, "Jane Doe");
  assert.deepEqual(facts.grading.map((row) => row.weight), [20, 30, 20, 30]);
  assert.equal(facts.exams.find((exam) => /midterm/i.test(exam.name))?.date, "2026-10-21");
});

test("the request notice names the course, term and instructor", () => {
  assert.match(requestNoticeBody({ course: "COMS W4111", term: "2026-Fall", instructor: "Jane Doe" }), /COMS W4111 \(Fall 2026, Jane Doe\)/);
  assert.doesNotMatch(requestNoticeBody({ course: "COMS W4111" }), /\(/);
});

test("library search ranks a course-code match first and filters by type", () => {
  const files = [
    { course: "COMS W4111", name: "Syllabus.pdf", kind: "syllabus", term: "2026-Fall", text: "relational databases sql", createdAt: "2026-01-02" },
    { course: "ECON UN1105", name: "Syllabus.pdf", kind: "syllabus", term: "2026-Spring", text: "uses sql for data exercises", createdAt: "2026-01-03" },
    { course: "COMS W4111", name: "Notes.pdf", kind: "notes", text: "sql joins", createdAt: "2026-01-04" },
  ];
  assert.deepEqual(rankLibrary(files, { q: "sql", kind: "syllabus" }).map((file) => file.course).sort(), ["COMS W4111", "ECON UN1105"]);
  assert.equal(rankLibrary(files, { q: "relational", kind: "syllabus" }).length, 1);
  assert.equal(rankLibrary(files, { q: "coms4111", kind: "all" })[0].course, "COMS W4111");
  assert.equal(rankLibrary(files, { kind: "notes" }).length, 1);
  assert.equal(rankLibrary(files, { dept: "econ", kind: "syllabus" }).length, 1);
  assert.equal(rankLibrary(files, { term: "2026-Fall", kind: "syllabus" }).length, 1);
});
