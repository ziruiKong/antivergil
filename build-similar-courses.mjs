// Writes data/similar-courses.json: for each course offered in the last two years, the courses
// whose titles and descriptions are closest (TF-IDF cosine). Used by the course popup, the AI
// assistant (find_similar_courses) and the static course pages.
//   node build-similar-courses.mjs [outputDir]
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSimilarity, displayTitle, loadColumbiaCourses, termKey } from "./course-corpus.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));

export function recentCourseCodes(courses, terms, years = 2) {
  const latest = termKey(terms[0]);
  const cutoff = latest - years * 10;
  return new Set([...courses.values()].filter((course) => course.latestKey > cutoff).map((course) => course.code));
}

export function similarCoursesPayload(courses, similar, recent) {
  const index = {};
  const titles = {};
  for (const code of [...recent].sort()) {
    const list = similar.get(code);
    if (!list?.length) continue;
    index[code] = list.slice(0, 6).map((item) => (item.crossListed ? [item.code, item.score, 1] : [item.code, item.score]));
    for (const item of list.slice(0, 6)) {
      const course = courses.get(item.code);
      if (course) titles[item.code] = [displayTitle(course.title), course.latestTerm];
    }
  }
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    method: "TF-IDF cosine over course titles and catalog descriptions; suggestions limited to courses offered in the last two years.",
    format: "courses: code -> [[similarCode, score, crossListed?], ...]; titles: code -> [title, latestTerm]",
    courses: index,
    titles,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outputDir = path.resolve(process.argv[2] || path.join(root, "data"));
  const { courses, terms } = await loadColumbiaCourses(path.join(root, "data"));
  const recent = recentCourseCodes(courses, terms);
  const similar = buildSimilarity(courses, { candidates: recent });
  const payload = similarCoursesPayload(courses, similar, recent);
  await mkdir(outputDir, { recursive: true });
  await writeFile(path.join(outputDir, "similar-courses.json"), JSON.stringify(payload));
  console.log(`similar-courses.json: ${Object.keys(payload.courses).length} courses`);
}
