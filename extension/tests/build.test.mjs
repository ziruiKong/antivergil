import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("build produces chrome and edge with minimal permissions", () => {
  const output = execFileSync(process.execPath, [path.join(root, "scripts/build.mjs")], { cwd: root, encoding: "utf8" });
  assert.match(output, /chrome: .*checks passed/);
  assert.match(output, /edge: .*checks passed/);
  for (const browser of ["chrome", "edge"]) {
    const manifest = JSON.parse(readFileSync(path.join(root, "dist", browser, "manifest.json"), "utf8"));
    assert.equal(manifest.manifest_version, 3);
    // "alarms" (no install warning) polls seat alerts; "notifications" is optional, asked for on use.
    assert.deepEqual(manifest.permissions.sort(), ["activeTab", "alarms", "contextMenus", "scripting", "sidePanel", "storage"]);
    assert.deepEqual(manifest.optional_permissions, ["notifications"]);
    assert.deepEqual(manifest.host_permissions, ["https://antivergil.cc/*", "https://antivergil-schedule.netlify.app/*"]);
    assert.deepEqual(manifest.optional_host_permissions, ["https://*.columbia.edu/*"]);
    assert.equal(manifest.content_scripts, undefined, "no always-on content scripts");
    assert.deepEqual(manifest.web_accessible_resources, [{ resources: ["hud/hud.html"], matches: ["https://vergil.columbia.edu/*"] }], "only the HUD page, only for Vergil");
    for (const size of [16, 32, 48, 128]) {
      const png = readFileSync(path.join(root, "dist", browser, `icons/icon-${size}.png`));
      assert.equal(png.readUInt32BE(16), size);
    }
    assert.ok(existsSync(path.join(root, "dist", browser, "content/overlay.js")));
    // Term list generated from ../data/courses-<term>.json when the site data is present.
    const terms = readFileSync(path.join(root, "dist", browser, "lib/terms.js"), "utf8");
    if (existsSync(path.join(root, "..", "data", "courses-2027-Spring.json"))) assert.match(terms, /Generated[\s\S]*"2027-Spring"/);
  }
});
