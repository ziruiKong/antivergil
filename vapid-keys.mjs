// Generate the key pair for browser push (seat alerts). Run once:
//   node vapid-keys.mjs
// It writes .local-vapid-keys (git-ignored). Copy the three values into Netlify →
// Site configuration → Environment variables, then redeploy the functions.
import { writeFileSync, existsSync } from "node:fs";
import { generateVapidKeys } from "./netlify/functions/lib/web-push.mjs";

const file = new URL("./.local-vapid-keys", import.meta.url);
if (existsSync(file) && !process.argv.includes("--force")) {
  console.log(".local-vapid-keys already exists. Pass --force to replace it (every browser would need to subscribe again).");
  process.exit(0);
}
const { publicKey, privateKey } = generateVapidKeys();
writeFileSync(file, `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\nVAPID_SUBJECT=https://antivergil.cc/contact/\n`, { mode: 0o600 });
console.log("Wrote .local-vapid-keys. Add these Netlify environment variables:\n  VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT");
