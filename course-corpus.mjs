// Reads every Columbia term file once and builds what the static course pages and the
// similar-courses index need: one record per course code, plus TF-IDF similarity.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const SEASON_RANK = { Spring: 1, Summer: 2, Fall: 3, Winter: 0 };
const TERM_FILE = /^courses-(\d{4})-(Spring|Summer|Fall|Winter)\.js$/;

export function termKey(term) {
  const [year, season] = String(term).split("-");
  return Number(year) * 10 + (SEASON_RANK[season] ?? 0);
}

export function courseSlug(code) {
  return String(code).trim().toLowerCase().replace(/\s+/g, "-");
}

function parseTermFile(text) {
  return JSON.parse(text.slice(text.indexOf("=") + 1).trim().replace(/;\s*$/, ""));
}

const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "vs", "via", "with"]);
const KEEP_UPPER = new Set(["ai", "ii", "iii", "iv", "vi", "vii", "viii", "us", "uk", "eu", "un", "nyc", "gis", "ml", "nlp", "r", "c", "cs", "ux", "ui", "esg", "mba", "phd", "ma", "ms", "seas", "ieor", "qmss", "sql", "dna", "rna", "hiv", "ip", "ipo", "vc", "pe", "ix", "xi", "xii"]);

// Catalog titles are often ALL CAPS; show them in title case without mangling acronyms.
export function displayTitle(title) {
  const text = String(title || "").replace(/\s+/g, " ").trim();
  if (!text || /[a-z]/.test(text)) return text;
  return text.toLowerCase().split(" ").map((word, index) => {
    const bare = word.replace(/[^a-z0-9]/g, "");
    if (KEEP_UPPER.has(bare) && bare !== "us") return word.toUpperCase();
    if (index > 0 && SMALL_WORDS.has(bare)) return word;
    return word.replace(/^([^a-z]*)([a-z])/, (_, lead, letter) => lead + letter.toUpperCase());
  }).join(" ");
}

export async function loadColumbiaCourses(dataDir) {
  const files = (await readdir(dataDir)).filter((file) => TERM_FILE.test(file));
  const courses = new Map();
  const terms = [];
  for (const file of files) {
    const term = file.slice(8, -3);
    terms.push(term);
    const rows = parseTermFile(await readFile(path.join(dataDir, file), "utf8"));
    const key = termKey(term);
    for (const row of rows) {
      const code = String(row.code || "").replace(/\s+/g, " ").trim();
      if (!code) continue;
      let course = courses.get(code);
      if (!course) {
        course = { code, slug: courseSlug(code), title: "", desc: "", dept: "", deptCode: "", points: null, terms: new Set(), latestTerm: "", latestKey: -1, sections: [], instructors: new Map(), types: new Set(), deptCounts: new Map(), titleKey: -1, descKey: -1 };
        courses.set(code, course);
      }
      course.terms.add(term);
      if (row.title) {
        // Older exports cut titles at 30–40 characters; keep the full one when they agree.
        const title = String(row.title).trim();
        const current = course.title;
        const sameStem = current && (title.toLowerCase().startsWith(current.toLowerCase()) || current.toLowerCase().startsWith(title.toLowerCase()));
        if (!current || (sameStem ? title.length > current.length : key >= course.titleKey)) { course.title = title; course.titleKey = key; }
      }
      if (row.type) course.types.add(String(row.type).toUpperCase());
      const desc = String(row.desc || "").replace(/^Description\.\s*/i, "").trim();
      if (desc && key >= course.descKey) { course.desc = desc; course.descKey = key; }
      // A course can be listed under several units (e.g. CVN video sections); keep the usual one.
      if (row.dept && !/video network/i.test(row.dept)) course.deptCounts.set(row.dept, (course.deptCounts.get(row.dept) || 0) + 1);
      if (row.deptCode) course.deptCode = row.deptCode;
      if (row.points != null && key >= course.latestKey) course.points = row.pointsLabel || row.points;
      for (const name of String(row.instructor || "").split(/\s*[,;]\s*|\s+and\s+/)) {
        const clean = name.trim();
        if (clean && !/^(staff|tba|to be announced)$/i.test(clean)) {
          const last = course.instructors.get(clean) || -1;
          if (key > last) course.instructors.set(clean, key);
        }
      }
      if (key > course.latestKey) {
        course.latestKey = key;
        course.latestTerm = term;
        course.sections = [];
      }
      if (key === course.latestKey) course.sections.push(row);
    }
  }
  for (const course of courses.values()) {
    course.dept = [...course.deptCounts].sort((a, b) => b[1] - a[1])[0]?.[0] || course.deptCode;
  }
  terms.sort((a, b) => termKey(b) - termKey(a));
  return { courses, terms };
}

const STOP = new Set(("a about above across after again against all also an and any are as at be because been before being "
  + "between both but by can course courses class classes credit credits do does during each either etc for from further "
  + "had has have how however i if in including into introduction introductory is it its may more most must no not of "
  + "on one only or other our over per permission prerequisite prerequisites required requires same section sections "
  + "semester should so some student students such than that the their them then there these they this those through "
  + "to topic topics two under understanding until up use used using various very via was we well were what when "
  + "which while who will with within without would year you your instructor instructors enrollment enrolled open "
  + "lecture seminar recitation lab laboratory school graduate undergraduate level ii iii iv i e g eg ie part focus "
  + "focuses emphasis provide provides overview basic advanced selected new study studies").split(" "));

function stem(word) {
  if (word.length > 5 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("es") && /(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us") && !word.endsWith("is")) return word.slice(0, -1);
  return word;
}

function tokens(text) {
  return String(text || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").split(" ")
    .filter((word) => word.length > 2 && !STOP.has(word) && !/^\d+$/.test(word)).map(stem);
}

// Recitations, labs and discussion sections ride along with a lecture; never suggest them on their own.
export function isSupportSection(course) {
  const supportTypes = ["RECITATION", "LABORATORY", "DISCUSSION", "LAB"];
  if (course.types.size && [...course.types].every((type) => supportTypes.includes(type))) return true;
  return /\b(recitation|discussion section|lab\/recitation|-discussion)\b/i.test(course.title) || /\b(recitation|discussion)$/i.test(course.title.trim());
}

// Content similarity between courses: TF-IDF over title (weighted) and description, cosine score.
// `candidates` limits which courses may be suggested (e.g. ones offered recently).
export function buildSimilarity(courses, { limit = 6, candidates = null, minScore = 0.12 } = {}) {
  const docs = [];
  for (const course of courses.values()) {
    if (!course.desc && !course.title) continue;
    const title = tokens(course.title);
    const counts = new Map();
    const add = (term, weight) => counts.set(term, (counts.get(term) || 0) + weight);
    for (const term of title) add(term, 3);
    for (let i = 0; i + 1 < title.length; i += 1) add(`${title[i]}_${title[i + 1]}`, 2);
    for (const term of tokens(course.desc)) add(term, 1);
    if (counts.size) docs.push({ course, counts });
  }
  const df = new Map();
  for (const doc of docs) for (const term of doc.counts.keys()) df.set(term, (df.get(term) || 0) + 1);
  const total = docs.length;
  const maxDf = Math.max(30, total * 0.04);
  const postings = new Map();
  docs.forEach((doc, index) => {
    const vector = new Map();
    let norm = 0;
    for (const [term, count] of doc.counts) {
      const n = df.get(term);
      if (n < 2 || n > maxDf) continue;
      const weight = (1 + Math.log(count)) * Math.log(total / n);
      vector.set(term, weight);
      norm += weight * weight;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [term, weight] of vector) vector.set(term, weight / norm);
    doc.vector = vector;
    if ((candidates && !candidates.has(doc.course.code)) || isSupportSection(doc.course)) return;
    for (const [term, weight] of vector) {
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term).push([index, weight]);
    }
  });
  const similar = new Map();
  docs.forEach((doc, index) => {
    const scores = new Map();
    for (const [term, weight] of doc.vector) {
      for (const [other, otherWeight] of postings.get(term) || []) {
        if (other !== index) scores.set(other, (scores.get(other) || 0) + weight * otherWeight);
      }
    }
    const ownTitle = doc.course.title.toLowerCase().trim();
    const picked = [];
    const seenTitles = new Set([ownTitle]);
    for (const [other, score] of [...scores].sort((a, b) => b[1] - a[1])) {
      if (score < minScore) break;
      const course = docs[other].course;
      const title = course.title.toLowerCase().trim();
      // Cross-listings share a title and description; list them once, flagged.
      const crossListed = title === ownTitle && score > 0.8;
      if (!crossListed && seenTitles.has(title)) continue;
      seenTitles.add(title);
      picked.push({ code: course.code, score: Math.round(score * 100) / 100, ...(crossListed ? { crossListed: true } : {}) });
      if (picked.length >= limit) break;
    }
    if (picked.length) similar.set(doc.course.code, picked);
  });
  return similar;
}
