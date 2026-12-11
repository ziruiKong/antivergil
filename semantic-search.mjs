// Semantic course search: dense course embeddings (LSA: TF-IDF → truncated SVD) and the query side.
// One module for the build (build-course-embeddings.mjs), the browser (dynamic import from app.js)
// and the MCP server, so every caller tokenizes and embeds exactly the same way.
//
// Files (written by the build, served from /data/):
//   course-embeddings.json  { version, dims, vocab: [term], idf: [n], termScale: [n], courses: [[code, title, dept, latestTerm]] }
//   course-embeddings.bin   Int8 term vectors (vocab × dims) followed by Int8 course vectors (courses × dims)
// Course vectors are unit length × 127; a term vector is row × termScale[row] / 127.

import { GLOSSARY } from "./semantic-glossary.mjs";

export const STOP = new Set(("a about above across after again against all also an and any are as at be because been before being "
  + "between both but by can course courses class classes credit credits do does during each either etc for from further "
  + "had has have how however i if in including into introduction introductory is it its may more most must no not of "
  + "on one only or other our over per permission prerequisite prerequisites required requires same section sections "
  + "semester should so some student students such than that the their them then there these they this those through "
  + "to topic topics two under understanding until up use used using various very via was we well were what when "
  + "which while who will with within without would year you your instructor instructors enrollment enrolled open "
  + "lecture seminar recitation lab laboratory school graduate undergraduate level ii iii iv i e g eg ie part focus "
  + "focuses emphasis provide provides overview basic advanced selected new study studies").split(" "));

export function stem(word) {
  if (word.length > 5 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("es") && /(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us") && !word.endsWith("is")) return word.slice(0, -1);
  return word;
}

export function tokens(text) {
  return String(text || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").split(" ")
    .filter((word) => word.length > 2 && !STOP.has(word) && !/^\d+$/.test(word)).map(stem);
}

/** Term counts for one text: unigrams plus adjacent pairs ("causal_inference"). */
export function termCounts(text, weight = 1, counts = new Map()) {
  const list = tokens(text);
  for (const term of list) counts.set(term, (counts.get(term) || 0) + weight);
  for (let i = 0; i + 1 < list.length; i += 1) {
    const pair = `${list[i]}_${list[i + 1]}`;
    counts.set(pair, (counts.get(pair) || 0) + weight);
  }
  return counts;
}

/* ---------- Chinese (and mixed) queries ----------
   A bilingual glossary of course-search vocabulary. A CJK query is matched greedily, longest term
   first, and each hit adds its English words, so "适合做政策研究的因果推断课" becomes
   "policy research causal inference". Unknown CJK text is ignored; Latin text is kept as typed. */
// The glossary lives in semantic-glossary.mjs (edits there do not invalidate the build cache).
export { GLOSSARY };
const GLOSSARY_KEYS = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
const CJK = /[㐀-鿿豈-﫿]/;

/** Rewrites CJK words into English search terms. Returns { text, translated: [[zh, en]] }. */
export function translateQuery(query) {
  const input = String(query || "");
  if (!CJK.test(input)) return { text: input, translated: [] };
  const translated = [];
  let out = "";
  for (let i = 0; i < input.length;) {
    if (!CJK.test(input[i])) { out += input[i]; i += 1; continue; }
    const key = GLOSSARY_KEYS.find((candidate) => input.startsWith(candidate, i));
    if (key) {
      out += ` ${GLOSSARY[key]} `;
      translated.push([key, GLOSSARY[key]]);
      i += key.length;
    } else {
      i += 1; // unknown character: skip
    }
  }
  return { text: out.replace(/\s+/g, " ").trim(), translated };
}

/* ---------- the index ---------- */

/** Wraps the two files into a searchable index. `buffer` is the .bin contents (ArrayBuffer or Uint8Array). */
export function createIndex(meta, buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const dims = meta.dims;
  const vocabSize = meta.vocab.length;
  const termVectors = new Int8Array(bytes.buffer, bytes.byteOffset, vocabSize * dims);
  const courseVectors = new Int8Array(bytes.buffer, bytes.byteOffset + vocabSize * dims, meta.courses.length * dims);
  const termIndex = new Map(meta.vocab.map((term, i) => [term, i]));
  return { meta, dims, termVectors, courseVectors, termIndex };
}

/** The query's embedding (unit length), or null when no query word is in the vocabulary. */
export function embedQuery(index, query) {
  const { text, translated } = translateQuery(query);
  const counts = termCounts(text);
  const vector = new Float32Array(index.dims);
  const used = [];
  for (const [term, count] of counts) {
    const row = index.termIndex.get(term);
    if (row == null) continue;
    const weight = (1 + Math.log(count)) * index.meta.idf[row] * (term.includes("_") ? 1.6 : 1);
    const scale = (index.meta.termScale[row] / 127) * weight;
    const offset = row * index.dims;
    for (let d = 0; d < index.dims; d += 1) vector[d] += index.termVectors[offset + d] * scale;
    used.push(term);
  }
  let norm = 0;
  for (let d = 0; d < index.dims; d += 1) norm += vector[d] * vector[d];
  if (!norm) return { vector: null, used, text, translated };
  norm = Math.sqrt(norm);
  for (let d = 0; d < index.dims; d += 1) vector[d] /= norm;
  return { vector, used, text, translated };
}

/**
 * Top courses by cosine similarity. A small bonus goes to courses whose title contains a query
 * word, so an exact topic match ranks above a loosely related one.
 * @returns {{ results: { code, title, dept, latestTerm, score }[], used, text, translated }}
 */
export function search(index, query, { limit = 12, dept = "", minScore = 0.18 } = {}) {
  const embedded = embedQuery(index, query);
  if (!embedded.vector) return { ...embedded, vector: undefined, results: [] };
  const { dims, courseVectors, meta } = index;
  const queryStems = new Set(tokens(embedded.text));
  const wantDept = String(dept || "").toUpperCase();
  const scored = [];
  for (let c = 0; c < meta.courses.length; c += 1) {
    const course = meta.courses[c];
    if (wantDept && !course[0].startsWith(`${wantDept} `)) continue;
    let dot = 0;
    const offset = c * dims;
    for (let d = 0; d < dims; d += 1) dot += courseVectors[offset + d] * embedded.vector[d];
    let score = dot / 127;
    if (queryStems.size) {
      const titleStems = tokens(course[1]);
      const hits = titleStems.filter((stemmed) => queryStems.has(stemmed)).length;
      score += Math.min(0.12, hits * 0.05);
    }
    if (score >= minScore) scored.push([c, score]);
  }
  scored.sort((a, b) => b[1] - a[1]);
  const results = [];
  const seenTitles = new Set();
  for (const [c, score] of scored) {
    const [code, title, deptName, latestTerm] = meta.courses[c];
    const key = title.toLowerCase();
    if (seenTitles.has(key)) continue; // cross-listings: show once
    seenTitles.add(key);
    results.push({ code, title, dept: deptName, latestTerm, score: Math.round(score * 1000) / 1000 });
    if (results.length >= limit) break;
  }
  return { results, used: embedded.used, text: embedded.text, translated: embedded.translated };
}
