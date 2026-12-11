// Builds dist/chrome and dist/edge from src/. Node built-ins only (no dependencies).
// Usage: node scripts/build.mjs [chrome|edge ...] [--release]
// --release also writes release/antivergil-<browser>-<version>.zip (manifest at the zip root, as the
// stores want) and release/store-logo-300.png.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, deflateRawSync, inflateSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const distRoot = path.join(root, "dist");
const args = process.argv.slice(2);
const release = args.includes("--release");
const targets = args.filter((a) => !a.startsWith("--")).length ? args.filter((a) => !a.startsWith("--")) : ["chrome", "edge"];
const releaseRoot = path.join(root, "release");

const ALLOWED_PERMISSIONS = ["storage", "activeTab", "scripting", "sidePanel", "contextMenus", "alarms"];
const ALLOWED_OPTIONAL_PERMISSIONS = ["notifications"];
const ALLOWED_HOSTS = ["https://antivergil.cc/*", "https://antivergil-schedule.netlify.app/*"];

/* ---------- per-browser manifest ---------- */

function manifestFor(browser) {
  const manifest = JSON.parse(readFileSync(path.join(src, "manifest.base.json"), "utf8"));
  // Chrome and Edge are both Chromium MV3 and accept the same manifest.
  // Store-specific differences (e.g. a fixed "key" for a stable dev ID) belong here.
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
/* The extension uses the website's icon (assets/favicon.png, 256×256 RGBA), scaled down here. */
const SITE_ICON = path.join(root, "..", "assets", "favicon.png");

/** Decodes an 8-bit RGBA, non-interlaced PNG. */
function decodePng(buf) {
  let pos = 8, width = 0, height = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) throw new Error("Site icon must be 8-bit RGBA, not interlaced.");
    } else if (type === "IDAT") idat.push(data);
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= 4 ? out[y * stride + x - 4] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? out[(y - 1) * stride + x - 4] : 0;
      let pred = 0;
      if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + x] = (v + pred) & 0xff;
    }
  }
  return { width, height, pixels: out };
}

let siteIcon = null;
/** The site icon at `size`×`size`: area-averaged with premultiplied alpha so edges stay clean. */
function icon(size) {
  siteIcon ||= decodePng(readFileSync(SITE_ICON));
  const { width, height, pixels } = siteIcon;
  return png(size, (x, y) => {
    const x0 = (x * width) / size, x1 = ((x + 1) * width) / size, y0 = (y * height) / size, y1 = ((y + 1) * height) / size;
    let r = 0, g = 0, b = 0, a = 0, area = 0;
    for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy += 1) {
      const wy = Math.min(sy + 1, y1) - Math.max(sy, y0);
      for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx += 1) {
        const w = wy * (Math.min(sx + 1, x1) - Math.max(sx, x0));
        const o = (sy * width + sx) * 4;
        const alpha = pixels[o + 3] / 255;
        r += pixels[o] * alpha * w; g += pixels[o + 1] * alpha * w; b += pixels[o + 2] * alpha * w; a += alpha * w; area += w;
      }
    }
    return a ? [Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round((a / area) * 255)] : [0, 0, 0, 0];
  });
}

/* ---------- zip (deflate, no dependencies) ---------- */

function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, "utf8");
    const packed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10); local.writeUInt16LE(0x21, 12); // 1980-01-01, fixed so builds are reproducible
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(packed.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, packed);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + packed.length;
  }
  const dir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, dir, end]);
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
  const optional = (manifest.optional_permissions || []).filter((p) => !ALLOWED_OPTIONAL_PERMISSIONS.includes(p));
  if (optional.length) problems.push(`manifest: unexpected optional permissions ${optional.join(", ")}`);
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
    if (release) {
      mkdirSync(releaseRoot, { recursive: true });
      const entries = walk(out).sort().map((file) => ({ name: path.relative(out, file).replaceAll("\\", "/"), data: readFileSync(file) }));
      const name = `antivergil-${browser}-${manifest.version}.zip`;
      writeFileSync(path.join(releaseRoot, name), zip(entries));
      writeFileSync(path.join(releaseRoot, "store-logo-256.png"), readFileSync(SITE_ICON));
      console.log(`  release/${name} (${entries.length} files), release/store-logo-256.png`);
    }
  }
}
if (failed) process.exit(1);
