// DEV ONLY: serves dist/chrome on http://localhost:<port> with dev/shim.js injected
// so popup / side panel / options can be viewed in a normal tab. Usage:
//   node scripts/build.mjs chrome && node scripts/preview.mjs 8020
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist", "chrome");
const port = Number(process.argv[2]) || 8020;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  let file = url.pathname === "/" ? "/popup/popup.html" : decodeURIComponent(url.pathname);
  const base = file === "/__dev/shim.js" ? path.join(root, "dev") : dist;
  if (file === "/__dev/shim.js") file = "/shim.js";
  const full = path.join(base, file);
  if (!full.startsWith(base)) { res.writeHead(403).end(); return; }
  try {
    let body = await readFile(full);
    const ext = path.extname(full);
    if (ext === ".html") body = Buffer.from(body.toString("utf8").replace("<head>", '<head>\n  <script src="/__dev/shim.js"></script>'));
    res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream", "Cache-Control": "no-store" }).end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, () => console.log(`Vergil extension preview: http://localhost:${port}/popup/popup.html`));
