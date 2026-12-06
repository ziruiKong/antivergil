// Builds dist/chrome and dist/edge from src/. Node built-ins only (no dependencies).
// Usage: node scripts/build.mjs [chrome|edge ...]
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const distRoot = path.join(root, "dist");
const targets = process.argv.slice(2).length ? process.argv.slice(2) : ["chrome", "edge"];

const ALLOWED_PERMISSIONS = ["storage", "activeTab", "scripting", "sidePanel", "contextMenus"];
const ALLOWED_HOSTS = ["https://antivergil.cc/*", "https://antivergil-schedule.netlify.app/*"];

/* ---------- per-browser manifest ---------- */

function manifestFor(browser) {
  const manifest = JSON.parse(readFileSync(path.join(src, "manifest.base.json"), "utf8"));
  // Chrome and Edge are both Chromium MV3 and accept the same manifest.
  // Store-specific differences (e.g. a fixed "key" for a stable dev ID) belong here.
  if (browser === "edge") manifest.description = manifest.description.replace("By Vergil", "For Microsoft Edge. By Vergil");
  return manifest;
}

/* ---------- term list from the site's data/ ---------- */

const SEASON = { Spring: 1, Summer: 2, Fall: 3, Winter: 0 };
/** Newest 6 terms that have data/courses-<term>.json in the repository (published to antivergil.cc/data/). */
export function termsFromData(dataDir = path.resolve(root, "..", "data")) {
  if (!existsSync(dataDir)) return null;
  const terms = readdirSync(dataDir)
    .map((name) => name.match(/^courses-(\d{4})-(Spring|Summer|Fall|Winter)\.json$/))
    .filter(Boolean)
    .sort((a, b) => b[1] - a[1] || SEASON[b[2]] - SEASON[a[2]])
    .map((m) => `${m[1]}-${m[2]}`);
  return terms.length ? terms.slice(0, 6) : null;
}

/* ---------- icons (PNG written by hand) ---------- */

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = pixel(x, y);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
/** Flat accent tile (#6588B5) with a white "V" stroke, 4×4 supersampled. */
function icon(size) {
  const accent = [0x65, 0x88, 0xb5];
  const radius = 0.22, stroke = size <= 16 ? 0.13 : 0.11;
  const inside = (u, v) => {
    const cx = Math.min(Math.max(u, radius), 1 - radius), cy = Math.min(Math.max(v, radius), 1 - radius);
    return Math.hypot(u - cx, v - cy) <= radius;
  };
  const onV = (u, v) => distToSegment(u, v, 0.28, 0.3, 0.5, 0.72) <= stroke / 2 || distToSegment(u, v, 0.72, 0.3, 0.5, 0.72) <= stroke / 2;
  return png(size, (x, y) => {
    let tile = 0, mark = 0;
    for (let sy = 0; sy < 4; sy += 1) for (let sx = 0; sx < 4; sx += 1) {
      const u = (x + (sx + 0.5) / 4) / size, v = (y + (sy + 0.5) / 4) / size;
      if (inside(u, v)) { tile += 1; if (onV(u, v)) mark += 1; }
    }
    if (!tile) return [0, 0, 0, 0];
    const m = mark / tile;
    return [0, 1, 2].map((i) => Math.round(accent[i] * (1 - m) + 255 * m)).concat(Math.round((tile / 16) * 255));
  });
}

/* ---------- static safety checks ---------- */

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

function check(dir, manifest) {
  const problems = [];
  for (const file of walk(dir)) {
    const rel = path.relative(dir, file).replaceAll("\\", "/");
    if (!/\.(js|html|css|json)$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    if (/\.js$/.test(file)) {
      if (/\beval\s*\(/.test(text)) problems.push(`${rel}: eval()`);
      if (/new\s+Function\s*\(/.test(text)) problems.push(`${rel}: new Function()`);
      if (/set(?:Timeout|Interval)\(\s*["'`]/.test(text)) problems.push(`${rel}: string timer`);
      if (/\bimport\s*\(?[^;]*?["']https?:/.test(text)) problems.push(`${rel}: remote import`);
      if (/\.innerHTML\s*=|insertAdjacentHTML|document\.write/.test(text)) problems.push(`${rel}: HTML injection API`);
      if (/(api[_-]?key|secret|client_secret|sk_live|sk_test)\s*[:=]\s*["'][^"']{8,}/i.test(text)) problems.push(`${rel}: looks like a secret`);
    }
    if (/\.html$/.test(file)) {
      if (/<script[^>]+src=["']https?:/i.test(text)) problems.push(`${rel}: remote script`);
      if (/<script(?![^>]*\bsrc=)[^>]*>\s*\S/i.test(text)) problems.push(`${rel}: inline script`);
      if (/<link[^>]+href=["']https?:/i.test(text)) problems.push(`${rel}: remote stylesheet`);
    }
    if (/\.css$/.test(file) && /@import\s+url\(["']?https?:/.test(text)) problems.push(`${rel}: remote CSS import`);
  }
  const extra = manifest.permissions.filter((p) => !ALLOWED_PERMISSIONS.includes(p));
  if (extra.length) problems.push(`manifest: unexpected permissions ${extra.join(", ")}`);
  const hosts = manifest.host_permissions.filter((h) => !ALLOWED_HOSTS.includes(h));
  if (hosts.length) problems.push(`manifest: unexpected host permissions ${hosts.join(", ")}`);
  // Only the HUD page may be web-accessible, and only to Vergil.
  for (const entry of manifest.web_accessible_resources || []) {
    if (JSON.stringify(entry.resources) !== JSON.stringify(["hud/hud.html"])) problems.push(`manifest: unexpected web_accessible_resources ${entry.resources}`);
    if (JSON.stringify(entry.matches) !== JSON.stringify(["https://vergil.columbia.edu/*"])) problems.push(`manifest: web_accessible_resources exposed to ${entry.matches}`);
    for (const ref of entry.resources) if (!existsSync(path.join(dir, ref))) problems.push(`manifest: missing ${ref}`);
  }
  for (const ref of [manifest.action.default_popup, manifest.side_panel.default_path, manifest.options_page, manifest.background.service_worker, ...Object.values(manifest.icons)]) {
    if (!existsSync(path.join(dir, ref))) problems.push(`manifest: missing ${ref}`);
  }
  return problems;
}

/* ---------- build ---------- */

let failed = false;
for (const browser of targets) {
  if (!["chrome", "edge"].includes(browser)) throw new Error(`Unknown target ${browser}`);
  const out = path.join(distRoot, browser);
  if (!out.startsWith(distRoot + path.sep)) throw new Error("Refusing to write outside dist/.");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(src, out, { recursive: true, filter: (from) => !from.endsWith("manifest.base.json") });
  mkdirSync(path.join(out, "icons"), { recursive: true });
  for (const size of [16, 32, 48, 128]) writeFileSync(path.join(out, "icons", `icon-${size}.png`), icon(size));
  const terms = termsFromData();
  if (terms) {
    writeFileSync(path.join(out, "lib", "terms.js"), "// Generated by scripts/build.mjs from data/courses-<term>.json.\n"
      + `export const TERMS = ${JSON.stringify(terms)};\nexport const DEFAULT_TERM = TERMS[0];\n`);
  }
  const manifest = manifestFor(browser);
  writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  const problems = check(out, manifest);
  const files = walk(out).length;
  if (problems.length) {
    failed = true;
    console.error(`✗ ${browser}: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
  } else {
    console.log(`✓ ${browser}: dist/${browser} (${files} files, manifest v${manifest.version}, checks passed)`);
  }
}
if (failed) process.exit(1);
