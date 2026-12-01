import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, "data");
const seasonOrder = { Spring: 0, Summer: 1, Fall: 2, Winter: 3 };
const files = (await readdir(dataDir))
  .filter((name) => /^courses-\d{4}-(?:Spring|Summer|Fall|Winter)\.js$/.test(name))
  .sort((left, right) => {
    const [, leftYear, leftSeason] = left.match(/^courses-(\d{4})-(Spring|Summer|Fall|Winter)\.js$/);
    const [, rightYear, rightSeason] = right.match(/^courses-(\d{4})-(Spring|Summer|Fall|Winter)\.js$/);
    return Number(leftYear) - Number(rightYear) || seasonOrder[leftSeason] - seasonOrder[rightSeason];
  });

const termFromFile = (name) => name.replace(/^courses-/, "").replace(/\.js$/, "");
const terms = files.map(termFromFile);
const termIndex = new Map(terms.map((term, index) => [term, index]));
const courses = new Map();
let sourceSections = 0;

for (const file of files) {
  const term = termFromFile(file);
  const context = { window: {} };
  vm.runInNewContext(await readFile(path.join(dataDir, file), "utf8"), context, {
    filename: file,
    timeout: 60_000,
  });
  const rows = Object.values(context.window).find(Array.isArray) || [];
  sourceSections += rows.length;
  const bit = 2 ** termIndex.get(term);
  for (const row of rows) {
    const code = String(row?.code || "").normalize("NFKC").replace(/\s+/g, " ").trim().toUpperCase();
    if (!code) continue;
    const current = courses.get(code) || {
      code,
      title: "",
      department: "",
      departmentName: "",
      instructors: new Set(),
      mask: 0,
    };
    const title = String(row.title || "").normalize("NFKC").replace(/\s+/g, " ").trim();
    if (title) current.title = title;
    current.department = String(row.deptCode || current.department || "").trim().toUpperCase();
    const departmentName = String(row.dept || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (departmentName) current.departmentName = departmentName;
    const instructor = String(row.instructor || "").normalize("NFKC").replace(/\s+/g, " ").trim();
    if (instructor && instructor !== "Staff" && current.instructors.size < 12) current.instructors.add(instructor);
    current.mask = (current.mask || 0) | bit;
    courses.set(code, current);
  }
}

const compactCourses = [...courses.values()]
  .sort((left, right) => left.code.localeCompare(right.code))
  .map((course) => [
    course.code,
    course.title,
    course.department,
    course.departmentName,
    [...course.instructors].sort(),
    course.mask,
  ]);

const output = {
  version: 1,
  generatedAt: new Date().toISOString(),
  terms,
  sourceSections,
  courses: compactCourses,
};
const target = path.join(dataDir, "course-history-index.js");
await writeFile(
  target,
  `window.ANTIVERGIL_COURSE_HISTORY=${JSON.stringify(output)};\n`,
  "utf8",
);
console.log(`Indexed ${compactCourses.length} unique courses from ${sourceSections} sections across ${terms.length} terms.`);
console.log(`Wrote ${target}`);
