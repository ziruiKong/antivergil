// Web Push without a dependency: VAPID (RFC 8292) and aes128gcm payload encryption (RFC 8291, RFC 8188).
// Keys come from Netlify env vars (generate them with `node scripts/vapid-keys.mjs`):
//   VAPID_PUBLIC_KEY   base64url, 65-byte uncompressed P-256 point (also given to browsers)
//   VAPID_PRIVATE_KEY  base64url, 32-byte private scalar (secret)
//   VAPID_SUBJECT      mailto: or https: contact for push services (optional)
import { createECDH, createHmac, createCipheriv, createPrivateKey, randomBytes, sign } from "node:crypto";

const b64url = (buffer) => Buffer.from(buffer).toString("base64url");
const fromB64url = (text) => Buffer.from(String(text || ""), "base64url");
const hmac = (key, data) => createHmac("sha256", key).update(data).digest();

export function vapidConfig(env = process.env) {
  const publicKey = String(env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = String(env.VAPID_PRIVATE_KEY || "").trim();
  const subject = String(env.VAPID_SUBJECT || "https://antivergil.cc/contact/").trim();
  if (fromB64url(publicKey).length !== 65 || fromB64url(privateKey).length !== 32) return null;
  if (!/^(mailto:|https:\/\/)/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

export function generateVapidKeys() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64url(ecdh.getPublicKey()), privateKey: b64url(ecdh.getPrivateKey()) };
}

function vapidPrivateKeyObject({ publicKey, privateKey }) {
  const point = fromB64url(publicKey);
  return createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", d: b64url(fromB64url(privateKey)), x: b64url(point.subarray(1, 33)), y: b64url(point.subarray(33, 65)) },
  });
}

/** The Authorization header value for one push service origin, valid for 12 hours. */
export function vapidAuthorization(endpoint, config, now = Date.now()) {
  const audience = new URL(endpoint).origin;
  const header = b64url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64url(JSON.stringify({ aud: audience, exp: Math.floor(now / 1000) + 12 * 3600, sub: config.subject }));
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), { key: vapidPrivateKeyObject(config), dsaEncoding: "ieee-p1363" });
  return `vapid t=${header}.${claims}.${b64url(signature)}, k=${config.publicKey}`;
}

/** Encrypt one payload for one subscription (RFC 8291 §3.4, single aes128gcm record). */
export function encryptPayload(subscription, payload, { salt = randomBytes(16), serverKeys } = {}) {
  const uaPublic = fromB64url(subscription?.keys?.p256dh);
  const authSecret = fromB64url(subscription?.keys?.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || authSecret.length < 16) throw new Error("Invalid push subscription keys.");
  const ecdh = createECDH("prime256v1");
  if (serverKeys) ecdh.setPrivateKey(serverKeys);
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(uaPublic);
  const prkKey = hmac(authSecret, sharedSecret);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01")).subarray(0, 12);
  const plaintext = Buffer.concat([Buffer.from(payload), Buffer.from([2])]); // 0x02: last (only) record, no padding
  const cipher = createCipheriv("aes-128-gcm", cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096);
  return Buffer.concat([salt, recordSize, Buffer.from([asPublic.length]), asPublic, ciphertext]);
}

const PUSH_HOSTS = /(^|\.)(googleapis\.com|mozilla\.com|mozaws\.net|windows\.com|notify\.windows\.com|push\.apple\.com)$/i;

/** Only real browser push services: a subscription endpoint can never point the server at an arbitrary URL. */
export function validPushEndpoint(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.test(url.hostname) && url.href.length <= 800;
  } catch {
    return false;
  }
}

/**
 * Send one notification. Resolves to { ok, gone, status }: gone means the subscription expired
 * (404/410) and should be deleted.
 */
export async function sendPush(subscription, message, config, { ttl = 6 * 3600, urgency = "high", topic = "", fetcher = fetch } = {}) {
  if (!validPushEndpoint(subscription?.endpoint)) return { ok: false, gone: true, status: 0 };
  const body = encryptPayload(subscription, JSON.stringify(message).slice(0, 3000));
  const headers = {
    TTL: String(ttl),
    Urgency: urgency,
    "Content-Encoding": "aes128gcm",
    "Content-Type": "application/octet-stream",
    Authorization: vapidAuthorization(subscription.endpoint, config),
  };
  // Topic collapses repeats for the same section while the device is offline (max 32 url-safe chars).
  const cleanTopic = String(topic || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
  if (cleanTopic) headers.Topic = cleanTopic;
  const response = await fetcher(subscription.endpoint, { method: "POST", headers, body, signal: AbortSignal.timeout(8000) });
  return { ok: response.ok, gone: response.status === 404 || response.status === 410, status: response.status };
}
