// Local preview stand-in for Scholar Publish (netlify/functions/papers.mjs and /api/schedule?archive).
// Same validation and response shapes as the real backend, stored in .preview-archive.tmp.
// There is no AI safety review here: the preview account posts straight away.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  cleanMeta, cleanPdf, cleanText, countWords, initialsOf, listWorks, paperId, paperIdPrefix, validPaperId,
} from "./netlify/functions/lib/scholar-archive.mjs";
import { extractPdfTextFromBase64 } from "./netlify/functions/lib/pdf-text.mjs";

const ME = { subject: "local-preview", name: "Preview Student" };

export function createPreviewArchive(dir) {
  const file = path.join(dir, ".preview-archive.tmp");
  const load = () => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return { works: [] }; } };
  const save = (db) => fs.writeFileSync(file, JSON.stringify(db));
  const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };
  const publicWork = (w) => {
    const { subject, files, ...rest } = w;
    return rest;
  };
  async function readBody(req) {
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 6_000_000) return null;
    }
    try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
  }

  // GET /api/papers
  function publicApi(req, res) {
    const params = new URL(req.url, "http://localhost").searchParams;
    const db = load();
    const pdfId = params.get("pdf");
    if (pdfId) {
      const w = db.works.find((x) => x.id === pdfId);
      const v = Number(params.get("v")) || w?.version;
      const pdf = w?.files?.[v];
      if (!pdf) return json(res, 404, { error: "Not found." });
      const bytes = Buffer.from(pdf.content, "base64");
      res.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": bytes.length, "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(pdf.name)}`, "Cache-Control": "no-store" });
      return res.end(bytes);
    }
    const id = params.get("id");
    if (id) {
      const w = db.works.find((x) => x.id === id);
      if (!w) return json(res, 404, { error: "Not found." });
      return json(res, 200, { work: { ...publicWork(w), comments: w.comments.map(({ subject, ...c }) => c) } });
    }
    const rows = db.works.filter((w) => !w.withdrawnAt)
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .map((w) => ({ ...publicWork(w), commentCount: w.comments.length, versions: undefined, comments: undefined }));
    return json(res, 200, listWorks(rows, params));
  }

  async function readPdf(pdf) {
    try {
      const text = await extractPdfTextFromBase64(pdf.content);
      return { words: countWords(text.text), pages: text.pageCount };
    } catch (error) {
      return { error: error?.message || "The PDF text could not be read." };
    }
  }

  // GET/PUT /api/preview/schedule?archive
  async function signedApi(req, res) {
    const db = load();
    if (req.method === "GET") {
      return json(res, 200, {
        works: db.works.filter((w) => w.subject === ME.subject).map(publicWork),
        myComments: db.works.flatMap((w) => w.comments.filter((c) => c.subject === ME.subject).map((c) => c.id)),
      });
    }
    if (req.method !== "PUT") return json(res, 405, { error: "Method not allowed." });
    const body = await readBody(req);
    if (!body) return json(res, 413, { error: "That PDF is too large. The limit is 4 MB." });
    const now = new Date().toISOString();
    const own = (id) => db.works.find((w) => w.id === id && w.subject === ME.subject);
    const done = (payload) => { save(db); return json(res, 200, payload); };

    switch (body.action) {
      case "submit": {
        if (body.agree !== true) return json(res, 400, { error: "Confirm the work follows the community guidelines." });
        const { meta, error } = cleanMeta(body);
        if (error) return json(res, 400, { error });
        const { pdf, error: pdfError } = cleanPdf(body);
        if (pdfError) return json(res, 400, { error: pdfError });
        const read = await readPdf(pdf);
        if (read.error) return json(res, 422, { error: read.error });
        const prefix = paperIdPrefix();
        const next = 1 + Math.max(0, ...db.works.filter((w) => w.id.startsWith(prefix + ".")).map((w) => Number(w.id.split(".")[1])));
        const id = paperId(prefix, next);
        db.works.push({
          id, subject: ME.subject, postedBy: ME.name, ...meta, version: 1, createdAt: now, updatedAt: now, withdrawnAt: null, withdrawnReason: null,
          versions: [{ version: 1, note: cleanText(body.note, 300) || "First version", words: read.words, pages: read.pages, fileName: pdf.name, size: pdf.size, createdAt: now }],
          files: { 1: { name: pdf.name, content: pdf.content } }, comments: [],
        });
        return done({ id, version: 1 });
      }
      case "version": {
        const w = own(body.id);
        if (!w) return json(res, 403, { error: "Only the author can post a new version." });
        if (w.withdrawnAt) return json(res, 409, { error: "This work was withdrawn." });
        const { pdf, error: pdfError } = cleanPdf(body);
        if (pdfError) return json(res, 400, { error: pdfError });
        const note = cleanText(body.note, 300);
        if (note.length < 3) return json(res, 400, { error: "Say what changed in this version." });
        const { meta, error } = cleanMeta(body.meta || {}, { partial: true });
        if (error) return json(res, 400, { error });
        const read = await readPdf(pdf);
        if (read.error) return json(res, 422, { error: read.error });
        const version = w.version + 1;
        w.versions.unshift({ version, note, words: read.words, pages: read.pages, fileName: pdf.name, size: pdf.size, createdAt: now });
        w.files[version] = { name: pdf.name, content: pdf.content };
        Object.assign(w, ["title", "abstract", "authors"].reduce((acc, k) => (meta[k] ? { ...acc, [k]: meta[k] } : acc), {}), { version, updatedAt: now });
        return done({ id: w.id, version });
      }
      case "edit": {
        const w = own(body.id);
        if (!w) return json(res, 403, { error: "Only the author can edit this work." });
        const { meta, error } = cleanMeta(body.meta || {}, { partial: true });
        if (error) return json(res, 400, { error });
        Object.assign(w, meta, { updatedAt: now });
        return done({ id: w.id });
      }
      case "withdraw": {
        const w = own(body.id);
        if (!w) return json(res, 403, { error: "Only the author can withdraw this work." });
        const reason = cleanText(body.reason, 500, { lines: true });
        if (reason.length < 10) return json(res, 400, { error: "Say briefly why you are withdrawing it." });
        Object.assign(w, { withdrawnAt: w.withdrawnAt || now, withdrawnReason: reason, updatedAt: now });
        return done({ id: w.id, withdrawn: true });
      }
      case "delete": {
        const w = own(body.id);
        if (!w) return json(res, 403, { error: "Only the author can delete this work." });
        db.works = db.works.filter((x) => x !== w);
        return done({ id: w.id, deleted: true });
      }
      case "comment": {
        const w = validPaperId(body.id) && db.works.find((x) => x.id === body.id && !x.withdrawnAt);
        if (!w) return json(res, 404, { error: "This work isn't open for comments." });
        const text = cleanText(body.body, 2000, { lines: true });
        if (text.length < 2) return json(res, 400, { error: "Write a comment first." });
        const id = randomUUID();
        w.comments.push({
          id, subject: ME.subject, name: ME.name, initials: initialsOf(ME.name), isAuthor: w.subject === ME.subject,
          version: Math.min(Math.max(Number(body.version) || 1, 1), w.version),
          page: Number.isInteger(body.page) && body.page > 0 ? body.page : null,
          x: Number.isInteger(body.page) && Number.isFinite(body.x) && body.x >= 0 && body.x <= 1 ? body.x : null,
          y: Number.isInteger(body.page) && Number.isFinite(body.y) && body.y >= 0 && body.y <= 1 ? body.y : null, quote: cleanText(body.quote, 500), body: text, createdAt: now,
        });
        return done({ id });
      }
      case "uncomment": {
        for (const w of db.works) {
          const i = w.comments.findIndex((c) => c.id === body.commentId && (c.subject === ME.subject || w.subject === ME.subject));
          if (i >= 0) { w.comments.splice(i, 1); return done({ deleted: true }); }
        }
        return json(res, 403, { error: "You can delete only your own comments, or comments on your work." });
      }
      default:
        return json(res, 400, { error: "Unknown action." });
    }
  }

  return { publicApi, signedApi };
}
