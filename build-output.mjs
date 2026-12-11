// Incremental output for build-site.mjs.
// The build used to delete _site and copy ~500 MB of data and assets every time. Now:
//   - writeFile / mkdir are drop-in replacements that skip a file whose content hash has not changed
//     since the last build (paths outside _site pass straight through);
//   - copyTree copies only files whose size or modification time changed;
//   - finish() deletes outputs the build no longer produces and saves the manifest
//     (_site/.build-manifest.json).
// `node build-site.mjs --clean` (or a missing / unreadable manifest) starts from an empty _site.
import { createHash } from "node:crypto";
import { copyFile, mkdir as fsMkdir, readFile, readdir, rm, stat, writeFile as fsWriteFile } from "node:fs/promises";
import path from "node:path";

const MANIFEST = ".build-manifest.json";
const VERSION = 1;

let root = "";
let previous = { files: {}, copies: {} };
let next = { files: {}, copies: {} };
const copiedNow = new Set();
const stats = { written: 0, unchanged: 0, copied: 0, copySkipped: 0, removed: 0 };

const rel = (absolute) => {
  if (!root) return null;
  const relative = path.relative(root, absolute);
  return relative && !relative.startsWith("..") && !path.isAbsolute(relative) ? relative.split(path.sep).join("/") : null;
};
const hashOf = (content) => createHash("sha1").update(content).digest("hex");
const exists = (file) => stat(file).then(() => true, () => false);

/** Starts a build into `outputDir`. Returns { incremental } (false when it had to start clean). */
export async function beginOutput(outputDir, { clean = false } = {}) {
  root = path.resolve(outputDir);
  next = { files: {}, copies: {} };
  copiedNow.clear();
  Object.keys(stats).forEach((key) => { stats[key] = 0; });
  let manifest = null;
  if (!clean) {
    try {
      manifest = JSON.parse(await readFile(path.join(root, MANIFEST), "utf8"));
      if (manifest?.version !== VERSION || typeof manifest.files !== "object" || typeof manifest.copies !== "object") manifest = null;
    } catch { manifest = null; }
  }
  if (!manifest) {
    await rm(root, { recursive: true, force: true });
    await fsMkdir(root, { recursive: true });
    previous = { files: {}, copies: {} };
    return { incremental: false };
  }
  previous = manifest;
  return { incremental: true };
}

export async function mkdir(dir, options) {
  return fsMkdir(dir, options);
}

/** Same signature as fs/promises writeFile; skips unchanged outputs. */
export async function writeFile(file, content, options) {
  const key = rel(path.resolve(file));
  if (key == null) return fsWriteFile(file, content, options);
  const hash = hashOf(content); // string, Buffer or typed array
  next.files[key] = hash;
  delete next.copies[key];
  if (previous.files[key] === hash && !copiedNow.has(key) && await exists(file)) {
    stats.unchanged += 1;
    return undefined;
  }
  stats.written += 1;
  return fsWriteFile(file, content, options);
}

/** Copies one file if its size or modification time changed. */
export async function copyOne(source, target) {
  const key = rel(path.resolve(target));
  const info = await stat(source);
  const stamp = `${info.size}:${Math.round(info.mtimeMs)}`;
  if (key != null) {
    next.copies[key] = stamp;
    // Files a later step overwrites (e.g. data/similar-courses.json) keep their generated hash.
    if (previous.copies[key] === stamp && await exists(target)) { stats.copySkipped += 1; return; }
    copiedNow.add(key);
  }
  await fsMkdir(path.dirname(target), { recursive: true });
  await copyFile(source, target);
  stats.copied += 1;
}

/** Recursive copy of a directory, file by file, skipping unchanged files. */
export async function copyTree(sourceDir, targetDir) {
  const entries = await readdir(sourceDir, { withFileTypes: true });
  await fsMkdir(targetDir, { recursive: true });
  const tasks = [];
  for (const entry of entries) {
    const from = path.join(sourceDir, entry.name);
    const to = path.join(targetDir, entry.name);
    if (entry.isDirectory()) tasks.push(() => copyTree(from, to));
    else if (entry.isFile()) tasks.push(() => copyOne(from, to));
  }
  // Bounded fan-out: at most 32 copies or subdirectories at a time per directory.
  for (let i = 0; i < tasks.length; i += 32) await Promise.all(tasks.slice(i, i + 32).map((task) => task()));
}

/** Removes outputs that this build did not produce, saves the manifest and returns counts. */
export async function finishOutput() {
  const produced = new Set([...Object.keys(next.files), ...Object.keys(next.copies)]);
  const stale = [...new Set([...Object.keys(previous.files), ...Object.keys(previous.copies)])].filter((key) => !produced.has(key));
  for (const key of stale) {
    await rm(path.join(root, ...key.split("/")), { force: true });
    stats.removed += 1;
  }
  await fsWriteFile(path.join(root, MANIFEST), JSON.stringify({ version: VERSION, builtAt: new Date().toISOString(), ...next }));
  return { ...stats };
}
