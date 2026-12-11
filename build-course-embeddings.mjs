// Builds the semantic-search index (see semantic-search.mjs): LSA course embeddings.
// 1. TF-IDF over each recent course's title (×3), department and catalog description, with
//    adjacent word pairs so phrases like "causal inference" are terms of their own.
// 2. Randomized truncated SVD (Halko, Martinsson & Tropp 2011) to DIMS dense dimensions: words
//    that appear in the same kinds of courses end up close together, so a query matches courses
//    that never use its exact words.
// 3. Course vectors and term vectors, int8-quantized, into data/course-embeddings.{json,bin}.
//   node build-course-embeddings.mjs [outputDir]
import { mkdir, writeFile } from "./build-output.mjs"; // passes through outside a site build
import path from "node:path";
import { fileURLToPath } from "node:url";
import { displayTitle, isSupportSection, loadColumbiaCourses } from "./course-corpus.mjs";
import { recentCourseCodes } from "./build-similar-courses.mjs";
import { termCounts } from "./semantic-search.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
export const DIMS = 192;
const OVERSAMPLE = 24;
const POWER_ITERATIONS = 3;
const MAX_VOCAB = 14000;

// Deterministic PRNG so rebuilding from the same data gives the same files (and cacheable diffs).
function random(seed = 20261211) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gaussian(rand) {
  return Math.sqrt(-2 * Math.log(rand() || 1e-12)) * Math.cos(2 * Math.PI * rand());
}

/** Orthonormalizes the columns of an n × l row-major matrix in place (modified Gram–Schmidt, twice). */
function orthonormalize(matrix, n, l) {
  for (let pass = 0; pass < 2; pass += 1) {
    for (let j = 0; j < l; j += 1) {
      for (let i = 0; i < j; i += 1) {
        let dot = 0;
        for (let r = 0; r < n; r += 1) dot += matrix[r * l + i] * matrix[r * l + j];
        for (let r = 0; r < n; r += 1) matrix[r * l + j] -= dot * matrix[r * l + i];
      }
      let norm = 0;
      for (let r = 0; r < n; r += 1) norm += matrix[r * l + j] ** 2;
      norm = Math.sqrt(norm) || 1;
      for (let r = 0; r < n; r += 1) matrix[r * l + j] /= norm;
    }
  }
}

/** Eigen-decomposition of a symmetric l × l matrix (cyclic Jacobi). Returns { values, vectors (columns) }. */
function symmetricEigen(input, l) {
  const a = Float64Array.from(input);
  const v = new Float64Array(l * l);
  for (let i = 0; i < l; i += 1) v[i * l + i] = 1;
  for (let sweep = 0; sweep < 60; sweep += 1) {
    let off = 0;
    for (let p = 0; p < l; p += 1) for (let q = p + 1; q < l; q += 1) off += a[p * l + q] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < l; p += 1) {
      for (let q = p + 1; q < l; q += 1) {
        const apq = a[p * l + q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (a[q * l + q] - a[p * l + p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < l; k += 1) {
          const akp = a[k * l + p], akq = a[k * l + q];
          a[k * l + p] = c * akp - s * akq;
          a[k * l + q] = s * akp + c * akq;
        }
        for (let k = 0; k < l; k += 1) {
          const apk = a[p * l + k], aqk = a[q * l + k];
          a[p * l + k] = c * apk - s * aqk;
          a[q * l + k] = s * apk + c * aqk;
        }
        for (let k = 0; k < l; k += 1) {
          const vkp = v[k * l + p], vkq = v[k * l + q];
          v[k * l + p] = c * vkp - s * vkq;
          v[k * l + q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const values = Array.from({ length: l }, (_, i) => a[i * l + i]);
  return { values, vectors: v };
}

export function buildEmbeddings(courses, candidates, { dims = DIMS } = {}) {
  // Documents
  const docs = [];
  for (const course of courses.values()) {
    if (!candidates.has(course.code) || isSupportSection(course)) continue;
    if (!course.title && !course.desc) continue;
    const counts = termCounts(course.title, 3);
    termCounts(course.dept, 1, counts);
    termCounts(course.desc, 1, counts);
    if (counts.size) docs.push({ course, counts });
  }
  const n = docs.length;
  // Vocabulary: in at least 3 courses and at most 8% of them; the most widespread MAX_VOCAB.
  const df = new Map();
  for (const doc of docs) for (const term of doc.counts.keys()) df.set(term, (df.get(term) || 0) + 1);
  const vocab = [...df].filter(([, count]) => count >= 3 && count <= Math.max(40, n * 0.08))
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_VOCAB).map(([term]) => term).sort();
  const termIndex = new Map(vocab.map((term, i) => [term, i]));
  const idf = vocab.map((term) => Math.log(n / df.get(term)));
  // Sparse rows, unit length
  const rows = docs.map((doc) => {
    const entries = [];
    let norm = 0;
    for (const [term, count] of doc.counts) {
      const j = termIndex.get(term);
      if (j == null) continue;
      const weight = (1 + Math.log(count)) * idf[j];
      entries.push([j, weight]);
      norm += weight * weight;
    }
    norm = Math.sqrt(norm) || 1;
    return entries.map(([j, weight]) => [j, weight / norm]);
  });
  const m = vocab.length;
  const l = Math.min(dims + OVERSAMPLE, m, n);
  const rand = random();
  // Y = X Ω
  const omega = new Float64Array(m * l);
  for (let i = 0; i < omega.length; i += 1) omega[i] = gaussian(rand);
  const timesX = (right) => { // X (n×m) · right (m×l) → n×l
    const out = new Float64Array(n * l);
    rows.forEach((entries, r) => {
      for (const [j, w] of entries) for (let c = 0; c < l; c += 1) out[r * l + c] += w * right[j * l + c];
    });
    return out;
  };
  const timesXt = (left) => { // Xᵀ (m×n) · left (n×l) → m×l
    const out = new Float64Array(m * l);
    rows.forEach((entries, r) => {
      for (const [j, w] of entries) for (let c = 0; c < l; c += 1) out[j * l + c] += w * left[r * l + c];
    });
    return out;
  };
  let q = timesX(omega);
  orthonormalize(q, n, l);
  for (let it = 0; it < POWER_ITERATIONS; it += 1) {
    const z = timesXt(q);
    orthonormalize(z, m, l);
    q = timesX(z);
    orthonormalize(q, n, l);
  }
  // B = Qᵀ X; work with Zt = Xᵀ Q (m × l) = Bᵀ
  const zt = timesXt(q);
  const bbt = new Float64Array(l * l); // B Bᵀ = Ztᵀ Zt
  for (let r = 0; r < m; r += 1) {
    for (let i = 0; i < l; i += 1) {
      const zi = zt[r * l + i];
      if (!zi) continue;
      for (let j = i; j < l; j += 1) bbt[i * l + j] += zi * zt[r * l + j];
    }
  }
  for (let i = 0; i < l; i += 1) for (let j = 0; j < i; j += 1) bbt[i * l + j] = bbt[j * l + i];
  const { values, vectors } = symmetricEigen(bbt, l);
  const order = values.map((value, i) => [value, i]).sort((a, b) => b[0] - a[0]).slice(0, dims);
  const k = order.length;
  const singular = order.map(([value]) => Math.sqrt(Math.max(value, 0)));
  // Term vectors V = Zt · U_B · S⁻¹ (m × k); course vectors = Q · U_B · S (n × k)
  const termVectors = new Float64Array(m * k);
  for (let r = 0; r < m; r += 1) {
    for (let c = 0; c < k; c += 1) {
      const col = order[c][1];
      let sum = 0;
      for (let i = 0; i < l; i += 1) sum += zt[r * l + i] * vectors[i * l + col];
      termVectors[r * k + c] = singular[c] ? sum / singular[c] : 0;
    }
  }
  const courseVectors = new Float64Array(n * k);
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < k; c += 1) {
      const col = order[c][1];
      let sum = 0;
      for (let i = 0; i < l; i += 1) sum += q[r * l + i] * vectors[i * l + col];
      courseVectors[r * k + c] = sum * singular[c];
    }
  }
  // Quantize: course rows to unit length × 127; term rows scaled by their own max.
  const courseBytes = new Int8Array(n * k);
  for (let r = 0; r < n; r += 1) {
    let norm = 0;
    for (let c = 0; c < k; c += 1) norm += courseVectors[r * k + c] ** 2;
    norm = Math.sqrt(norm) || 1;
    for (let c = 0; c < k; c += 1) courseBytes[r * k + c] = Math.round((courseVectors[r * k + c] / norm) * 127);
  }
  const termBytes = new Int8Array(m * k);
  const termScale = new Array(m);
  for (let r = 0; r < m; r += 1) {
    let max = 0;
    for (let c = 0; c < k; c += 1) max = Math.max(max, Math.abs(termVectors[r * k + c]));
    termScale[r] = Number((max || 1e-9).toPrecision(6));
    for (let c = 0; c < k; c += 1) termBytes[r * k + c] = Math.round((termVectors[r * k + c] / (max || 1)) * 127);
  }
  const explained = singular.reduce((sum, value) => sum + value * value, 0);
  return {
    meta: {
      version: 1,
      generatedAt: new Date().toISOString(),
      method: `LSA: TF-IDF (title ×3, department, description; words and word pairs) → randomized truncated SVD, ${k} dimensions. Courses offered in the last three years.`,
      dims: k,
      vocab,
      idf: idf.map((value) => Number(value.toFixed(4))),
      termScale,
      courses: docs.map(({ course }) => [course.code, displayTitle(course.title), course.dept || "", course.latestTerm]),
      stats: { courses: n, vocab: m, explainedVariance: Number((explained / n).toFixed(4)) },
    },
    binary: Buffer.concat([Buffer.from(termBytes.buffer), Buffer.from(courseBytes.buffer)]),
  };
}

export async function writeCourseEmbeddings(outputDir, { courses, terms } = {}) {
  if (!courses) ({ courses, terms } = await loadColumbiaCourses(path.join(root, "data")));
  const candidates = recentCourseCodes(courses, terms, 3);
  const { meta, binary } = buildEmbeddings(courses, candidates);
  await mkdir(outputDir, { recursive: true });
  await writeFile(path.join(outputDir, "course-embeddings.json"), JSON.stringify(meta));
  await writeFile(path.join(outputDir, "course-embeddings.bin"), binary);
  return meta.stats;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const started = Date.now();
  const stats = await writeCourseEmbeddings(path.resolve(process.argv[2] || path.join(root, "data")));
  console.log(`course-embeddings: ${stats.courses} courses, ${stats.vocab} terms, ${((Date.now() - started) / 1000).toFixed(1)}s`);
}
