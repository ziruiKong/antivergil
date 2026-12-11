/* Scholar Publish: students post papers as PDFs.
   /scholar/archive/       browse and search (by course, field and topic)
   /scholar/archive/new/   new submission (title, authors and abstract read from the PDF)
   /p/2612.0417            a paper: the PDF with notes pinned to the page, versions, citation, permanent link
   Reads come from /api/papers (public); writes go through AntivergilScheduleCloud.archive (signed in). */
(function () {
  "use strict";
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const apiUrl = (query) => {
    const base = local ? location.origin : (window.COLUMBIA_AUTH?.scheduleApi || location.origin);
    return new URL(`/api/papers${query}`, base).href;
  };
  const SITE = local ? location.origin : "https://antivergil.cc";
  const permalink = (id) => `${SITE}/p/${id}`;
  const shortLink = (id) => `${SITE.replace(/^https?:\/\//, "")}/p/${id}`;
  const KINDS = { preprint: "Preprint", paper: "Paper", thesis: "Thesis", working: "Working paper", project: "Course project" };
  const LICENCES = ["CC BY 4.0", "CC BY-SA 4.0", "CC BY-NC 4.0", "CC0 1.0", "All rights reserved"];
  const MAX_BYTES = 4 * 1024 * 1024;

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmtDate = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const plural = (n, w) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;
  const sizeLabel = (b) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
  const authorLinks = (a) => {
    const link = (n) => { const href = `/scholar/archive/?q=${encodeURIComponent(n).replace(/%20/g, "+")}`; return `<a class="pub-author-link" href="${esc(href)}" data-pub-go="${esc(href)}">${esc(n)}</a>`; };
    const l = a.map(link);
    return l.length <= 2 ? l.join(" and ") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`;
  };
  const authorLine = (a) => (a.length <= 2 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

  function user() {
    // The local preview's test account has no Google id; it talks to the mock API in serve.mjs.
    try { const u = JSON.parse(localStorage.getItem("cu-auth-user") || "null"); return u?.sub || (local && u?.provider === "local") ? u : null; } catch { return null; }
  }
  async function cloud(body) {
    const u = user();
    if (!u) throw new Error("Sign in to post on Scholar.");
    if (!window.AntivergilScheduleCloud?.archive) throw new Error("Posting is unavailable right now.");
    return window.AntivergilScheduleCloud.archive(u, body);
  }
  async function getJson(query) {
    const r = await fetch(apiUrl(query), { headers: { Accept: "application/json" } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || "The archive is unavailable right now."), { status: r.status });
    return d;
  }
  const fileToBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.readAsDataURL(file);
  });

  /* ---------- pdf.js ---------- */
  let pdfjsReady = null;
  function pdfjs() {
    pdfjsReady ||= import(new URL("assets/pdf.min.mjs", document.baseURI).href).then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL("assets/pdf.worker.min.mjs", document.baseURI).href;
      return lib;
    });
    return pdfjsReady;
  }

  // Title, authors and abstract from the first pages: the largest type near the top is the title,
  // the lines under it (before "Abstract") are the authors, and the abstract runs to the introduction.
  async function readPdfDetails(file) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    try {
      const meta = await doc.getMetadata().catch(() => null);
      const page = await doc.getPage(1);
      const view = page.getViewport({ scale: 1 });
      const items = (await page.getTextContent()).items.filter((i) => String(i.str).trim());
      const lines = [];
      for (const i of items) {
        const size = Math.round(Math.hypot(i.transform[2], i.transform[3]) * 10) / 10;
        const y = i.transform[5];
        const line = lines.find((l) => Math.abs(l.y - y) < size * 0.5);
        if (line) { line.parts.push([i.transform[4], i.str]); line.size = Math.max(line.size, size); }
        else lines.push({ y, size, parts: [[i.transform[4], i.str]] });
      }
      lines.forEach((l) => { l.text = l.parts.sort((a, b) => a[0] - b[0]).map((p) => p[1]).join(" ").replace(/\s+/g, " ").trim(); });
      lines.sort((a, b) => b.y - a.y);
      const top = lines.filter((l) => l.y > view.height * 0.35 && l.text.length > 3 && !/^(arxiv|preprint|draft|working paper)\b/i.test(l.text));
      const biggest = Math.max(0, ...top.map((l) => l.size));
      const titleLines = [];
      for (const l of top) {
        if (l.size >= biggest - 0.6) titleLines.push(l);
        else if (titleLines.length) break;
      }
      let title = titleLines.map((l) => l.text).join(" ").replace(/\s+/g, " ").trim();
      const metaTitle = String(meta?.info?.Title || "").trim();
      if ((!title || title.length < 6) && metaTitle.length > 6 && !/\.(docx?|tex|pdf)$/i.test(metaTitle)) title = metaTitle;

      const after = lines.slice(lines.indexOf(titleLines.at(-1)) + 1);
      const authors = [];
      for (const l of after.slice(0, 6)) {
        if (/^abstract\b/i.test(l.text) || /introduction/i.test(l.text)) break;
        if (/@|university|college|department|school|institute|\d{4}|https?:/i.test(l.text)) continue;
        const names = l.text.replace(/[*†‡§¹²³⁰-⁹\d]+/g, "").split(/\s*(?:,|;|\band\b|&)\s*/i).map((n) => n.trim())
          .filter((n) => /^[\p{Lu}][\p{L}.'’-]+(?:\s+[\p{Lu}][\p{L}.'’-]*){1,3}$/u.test(n));
        if (names.length) authors.push(...names);
        else if (authors.length) break;
      }
      const metaAuthor = String(meta?.info?.Author || "").trim();
      if (!authors.length && metaAuthor && !/^(user|admin|owner|microsoft)/i.test(metaAuthor)) authors.push(...metaAuthor.split(/\s*(?:;|,|\band\b)\s*/i).filter(Boolean));

      let text = lines.map((l) => l.text).join("\n");
      if (doc.numPages > 1 && !/abstract/i.test(text)) {
        const p2 = await doc.getPage(2);
        text += "\n" + (await p2.getTextContent()).items.map((i) => i.str).join(" ");
      }
      const m = text.match(/\babstract\b[\s.:—–-]*([\s\S]+?)(?:\n\s*(?:\d+\.?|I\.)?\s*introduction\b|\n\s*(?:keywords?|key words|jel)\b|$)/i);
      const abstract = m ? m[1].replace(/-\n(?=\p{Ll})/gu, "").replace(/\s+/g, " ").trim().slice(0, 2400) : "";
      return { title: title.slice(0, 300), authors: [...new Set(authors)].slice(0, 12), abstract, pages: doc.numPages };
    } finally {
      doc.destroy();
    }
  }

  /* ---------- citations ---------- */
  const splitName = (n) => { const p = String(n).trim().split(/\s+/); const last = p.pop() || ""; return { last, first: p }; };
  const initials = (first) => first.map((f) => (f[0] ? f[0].toUpperCase() + "." : "")).filter(Boolean).join(" ");
  const yearOf = (w) => new Date(w.createdAt).getFullYear();
  function citeAPA(w) {
    const n = w.authors.map((a) => { const { last, first } = splitName(a); return last + (first.length ? ", " + initials(first) : ""); });
    const who = n.length === 1 ? n[0] : n.length === 2 ? `${n[0]}, & ${n[1]}` : `${n.slice(0, -1).join(", ")}, & ${n.at(-1)}`;
    return `${who} (${yearOf(w)}). ${w.title.replace(/\.$/, "")} (Version ${w.version}) [${KINDS[w.kind]}]. Antivergil Scholar. ${permalink(w.id)}`;
  }
  function citeMLA(w) {
    const a = w.authors.map(splitName);
    const full = (x) => `${x.first.join(" ")} ${x.last}`.trim();
    const who = a.length === 1 ? `${a[0].last}, ${a[0].first.join(" ")}` : a.length === 2 ? `${a[0].last}, ${a[0].first.join(" ")}, and ${full(a[1])}` : `${a[0].last}, ${a[0].first.join(" ")}, et al`;
    const d = new Date(w.updatedAt);
    const day = `${d.getDate()} ${d.toLocaleDateString("en-US", { month: "short" })}${d.getMonth() === 4 ? "" : "."} ${d.getFullYear()}`;
    return `${who.replace(/\.$/, "")}. “${w.title.replace(/\.$/, "")}.” Antivergil Scholar, version ${w.version}, ${day}, ${shortLink(w.id)}.`;
  }
  function bibKey(w) {
    const last = (splitName(w.authors[0] || "anon").last || "anon").normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase();
    const word = (w.title.toLowerCase().match(/[a-z]{4,}/g) || ["paper"]).find((x) => !/^(with|from|that|this|into|over|under|their|about|what|when|does)$/.test(x)) || "paper";
    return last + yearOf(w) + word;
  }
  function citeBib(w) {
    const f = (k, v) => `  ${k.padEnd(12)} = {${String(v).replace(/[{}]/g, "")}},\n`;
    return `@misc{${bibKey(w)},\n${f("title", w.title)}${f("author", w.authors.join(" and "))}${f("year", yearOf(w))}${f("howpublished", "Antivergil Scholar")}${f("note", `${KINDS[w.kind]}, version ${w.version}`)}${f("url", permalink(w.id))}}`;
  }
  const CITES = [["BibTeX", citeBib], ["APA", citeAPA], ["MLA", citeMLA]];

  /* ---------- state ---------- */
  const S = {
    root: null, view: "list", id: "", q: "", field: "", kind: "",
    list: null, listErr: "", listSeq: 0,
    mine: null, myComments: new Set(),
    works: new Map(), workErr: "", version: 0, tab: "overview", sheet: "", cite: "BibTeX",
    draft: null, busy: false, msg: "", pin: null, pdfDoc: null, pdfKey: "",
  };

  function parseLocation() {
    const parts = location.pathname.split("/").filter(Boolean);
    if (parts[0] === "p" && /^\d{4}\.\d{4,5}$/.test(parts[1] || "")) {
      if (S.id !== parts[1]) { S.version = 0; S.tab = "overview"; S.sheet = ""; S.pin = null; }
      S.view = "paper"; S.id = parts[1];
      return;
    }
    S.view = parts[0] === "scholar" && parts[2] === "new" ? "new" : "list";
    const q = new URLSearchParams(location.search);
    if (S.view === "list") { S.q = q.get("q") || ""; S.field = q.get("field") || ""; S.kind = q.get("kind") || ""; S.scope = q.get("mine") ? "mine" : "all"; }
  }

  function go(path) {
    if (location.pathname + location.search !== path) history.pushState(history.state, "", path);
    parseLocation();
    render();
    S.root?.closest(".sch-page")?.scrollTo?.({ top: 0 });
    document.title = title();
  }

  function title() {
    if (S.view === "paper") { const w = S.works.get(S.id); return w ? `${w.title} · Antivergil Scholar` : "Paper · Antivergil Scholar"; }
    return S.view === "new" ? "New submission · Antivergil Scholar" : "Student archive · Antivergil Scholar";
  }
  function path() {
    if (S.view === "paper") return `/p/${S.id}`;
    if (S.view === "new") return "/scholar/archive/new/";
    const q = new URLSearchParams();
    if (S.q) q.set("q", S.q);
    if (S.field) q.set("field", S.field);
    if (S.kind) q.set("kind", S.kind);
    if (S.scope === "mine") q.set("mine", "1");
    return `/scholar/archive/${q.toString() ? `?${q}` : ""}`;
  }

  function mount(el) {
    if (!el) return;
    const fresh = S.root !== el;
    S.root = el;
    parseLocation();
    if (fresh) bind(el);
    bindSide();
    render();
    loadMine();
  }

  function render() {
    if (!S.root) return;
    S.root.dataset.pubView = S.view;
    S.root.closest(".sch-layout")?.classList.toggle("is-pub-focus", S.view === "paper");
    if (S.view === "new") S.root.innerHTML = renderNew();
    else if (S.view === "paper") { S.root.innerHTML = renderPaper(); paintPaper(); }
    else { S.root.innerHTML = renderList(); paintMine(); loadList(); }
  }

  /* ---------- browse ---------- */
  async function loadMine() {
    if (!user() || S.mine) return;
    try {
      const d = await cloud();
      S.mine = d.works || [];
      S.myComments = new Set(d.myComments || []);
      if (S.view === "list") paintMine();
      if (S.view === "paper") paintPaper();
    } catch { S.mine = []; }
  }

  async function loadList() {
    const seq = ++S.listSeq;
    const q = new URLSearchParams();
    if (S.q) q.set("q", S.q);
    if (S.field) q.set("field", S.field);
    if (S.kind) q.set("kind", S.kind);
    try {
      const d = await getJson(`?${q}`);
      if (seq !== S.listSeq) return;
      S.list = d; S.listErr = "";
      if (!S.q && !S.field && !S.kind) keepDirectory(d);
      else if (!S.dir) keepDirectory({ list: [], facets: d.facets });
    } catch (e) {
      if (seq !== S.listSeq) return;
      S.listErr = e.message;
    }
    paintList();
  }

  // The archive reads like a front page: pills along the top, a dated rule, then three columns
  // with the newest paper large in the middle and the rest stacked down the sides.
  function renderList() {
    return `
      <section class="pub-film" data-pub-film aria-label="Antivergil Publish, launch film">
        <video data-pub-film-video muted loop playsinline preload="metadata" poster="/assets/film/publish-film-poster.jpg">
          <source src="/assets/film/publish-film.mp4" type="video/mp4" />
        </video>
        <div class="pub-film-bar">
          <button type="button" class="pub-film-btn" data-pub-film-play aria-label="Pause the film"><svg viewBox="0 0 20 20" aria-hidden="true"><path class="is-pause" d="M7 5v10M13 5v10"/><path class="is-play" d="M7 4.5v11l9-5.5z"/></svg></button>
          <button type="button" class="pub-film-btn" data-pub-film-sound aria-label="Turn the sound on"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 8v4h3l4 3.5v-11L7 8z"/><path class="is-on" d="M14 7.5a3.5 3.5 0 0 1 0 5M15.8 5.5a6.3 6.3 0 0 1 0 9"/><path class="is-off" d="m14 8 4 4m0-4-4 4"/></svg></button>
          <span class="pub-film-time" data-pub-film-time>0:35</span>
        </div>
      </section>
      <div class="pub-front-rule">
        <b data-pub-rule-label>${S.scope === "mine" ? "Your work" : "Latest papers"}</b>
        <span>${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span>
      </div>
      <div data-pub-list aria-live="polite"><p class="pub-state">Loading…</p></div>`;
  }

  function row(w) {
    return `<li class="pub-line" data-pub-go="/p/${esc(w.id)}" title="${esc(authorLine(w.authors))}">
      <time class="pub-line-date">${fmtDate(w.updatedAt)}</time>
      <span class="pub-line-field">${esc(w.fieldName)}</span>
      <a class="pub-line-title" href="/p/${esc(w.id)}" data-pub-go="/p/${esc(w.id)}">${esc(w.title)}</a>
      <span class="pub-pill-tag">${esc(KINDS[w.kind])}</span>
    </li>`;
  }

  // The film plays muted on a loop while it is on screen; the buttons pause it and turn the sound on.
  function setupFilm(box, show) {
    const v = box.querySelector("video");
    if (!v) return;
    if (!show) { v.pause(); return; }
    if (box.dataset.ready) return;
    box.dataset.ready = "1";
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const play = box.querySelector("[data-pub-film-play]");
    const sound = box.querySelector("[data-pub-film-sound]");
    const time = box.querySelector("[data-pub-film-time]");
    // play() rejects when a pause interrupts it; that is expected, not an error.
    const start = () => v.play().catch(() => {});
    const toggle = () => (v.paused ? start() : v.pause());
    const sync = () => {
      box.classList.toggle("is-paused", v.paused);
      box.classList.toggle("is-sound", !v.muted);
      play.setAttribute("aria-label", v.paused ? "Play the film" : "Pause the film");
      sound.setAttribute("aria-label", v.muted ? "Turn the sound on" : "Turn the sound off");
    };
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    v.addEventListener("timeupdate", () => { if (v.duration) time.textContent = fmt(Math.max(0, v.duration - v.currentTime)); });
    ["play", "pause", "volumechange"].forEach((e) => v.addEventListener(e, sync));
    play.addEventListener("click", toggle);
    sound.addEventListener("click", () => { v.muted = !v.muted; if (!v.muted) start(); });
    v.addEventListener("click", toggle);
    let wanted = !still;
    new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) { wanted = !v.paused; v.pause(); }
      else if (wanted && !box.hidden) v.play().catch(() => {});
    }, { threshold: 0.3 }).observe(box);
    if (!still) v.play().catch(() => {});
    sync();
  }

  function paintList() {
    const listEl = S.root?.querySelector("[data-pub-list]");
    if (!listEl) return;
    const label = S.root.querySelector("[data-pub-rule-label]");
    const d = S.list;
    const mine = S.scope === "mine" && S.mine?.length;
    const filtered = Boolean(S.q || S.field || S.kind);
    const front = !mine && !filtered;
    const film = S.root.querySelector("[data-pub-film]");
    if (film) { film.hidden = !front; setupFilm(film, front); }
    S.root.querySelector(".pub-front-rule")?.toggleAttribute("hidden", front);
    const fieldName = S.dir?.fields.find((f) => f.id === S.field)?.name;
    if (label) label.textContent = mine ? "Your work" : S.q ? `Results for “${S.q}”` : S.kind ? KINDS[S.kind] : fieldName || "Latest papers";
    paintSide();
    if (mine) {
      listEl.innerHTML = `<div class="pub-table-wrap"><table class="pub-table">
        <thead><tr><th>ID</th><th>Title</th><th>Version</th><th>Updated</th><th>Status</th></tr></thead>
        <tbody>${S.mine.map((w) => `<tr data-pub-go="/p/${esc(w.id)}">
          <td><span class="pub-id">${esc(w.id)}</span></td>
          <td class="pub-td-title"><a href="/p/${esc(w.id)}" data-pub-go="/p/${esc(w.id)}">${esc(w.title)}</a></td>
          <td>v${w.version}</td>
          <td class="pub-td-date">${fmtDate(w.updatedAt)}</td>
          <td>${w.withdrawnAt ? '<span class="pub-kind-tag is-off">Withdrawn</span>' : '<span class="pub-kind-tag">Live</span>'}</td>
        </tr>`).join("")}</tbody></table></div>`;
      return;
    }
    if (S.listErr) { listEl.innerHTML = `<p class="pub-state">${esc(S.listErr)}</p>`; return; }
    if (!d) return;
    if (!d.list.length) {
      listEl.innerHTML = filtered
        ? `<p class="pub-state">Nothing matches. Try fewer words, or <button type="button" class="pub-link" data-pub-clear>clear the filters</button>.</p>`
        : `<section class="pub-call"><div><p class="pub-pill-tag">Open call</p><h3>Be the first to post.</h3><p>A paper, a thesis chapter or a course project. It gets a permanent link and keeps every version.</p></div><a class="pub-pill is-dark" href="/scholar/archive/new/" data-pub-go="/scholar/archive/new/">New submission</a></section>`;
      return;
    }
    if (filtered) {
      listEl.innerHTML = `<ol class="pub-lines">${d.list.map(row).join("")}</ol>`;
      return;
    }
    listEl.innerHTML = `
      <section class="pub-sec" aria-label="Latest papers">
        <ol class="pub-lines">${d.list.slice(0, 20).map(row).join("")}</ol>
      </section>`;
  }

  // The archive's directory: fields, kinds and courses, kept from the unfiltered list for the sidebar.
  function keepDirectory(d) {
    const courses = new Map();
    for (const w of d.list) for (const c of w.courses) courses.set(c, (courses.get(c) || 0) + 1);
    const fields = (d.facets?.fields || []).slice();
    S.dir = {
      total: d.list.length || fields.reduce((n, f) => n + f.count, 0),
      fields,
      kinds: d.facets?.kinds || {},
      courses: [...courses.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8),
    };
  }

  // Publish's part of the Scholar sidebar: New submission, search, Your work, then the directory.
  const SIDE_PLUS = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"/></svg>';
  function paintSide(box = document.querySelector("[data-pub-side]")) {
    if (!box) return;
    if (!box.querySelector("[data-pub-side-list]")) {
      box.innerHTML = `<a class="pub-side-new" href="/scholar/archive/new/" data-pub-go="/scholar/archive/new/">${SIDE_PLUS}New submission</a>
        <label class="sch-side-search pub-side-search">
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.6 3.6"/></svg>
          <input type="search" data-pub-q placeholder="Search the archive" aria-label="Search the archive" autocomplete="off" />
        </label>
        <div data-pub-side-list></div>`;
    }
    const input = box.querySelector("[data-pub-q]");
    if (input && document.activeElement !== input) input.value = S.q;
    const dir = S.dir || { total: 0, fields: [], kinds: {}, courses: [] };
    const onList = S.view === "list";
    const minePicked = onList && S.scope === "mine";
    const item = (attr, label, n, on) => `<button type="button" class="sch-side-item pub-side-item${on ? " is-active" : ""}" ${attr}${on ? ' aria-current="true"' : ""}><span>${esc(label)}</span>${n != null ? `<small>${n}</small>` : ""}</button>`;
    const kinds = Object.entries(KINDS).filter(([k]) => dir.kinds[k]);
    box.querySelector("[data-pub-side-list]").innerHTML = `
      ${S.mine?.length ? item('data-pub-scope="mine"', "Your work", S.mine.length, minePicked) : ""}
      <p class="sch-side-label">Fields</p>
      ${item("data-pub-clear", "All papers", dir.total, onList && !minePicked && !S.field && !S.kind && !S.q)}
      ${dir.fields.map((f) => item(`data-pub-field="${esc(f.id)}"`, f.name, f.count, onList && !minePicked && S.field === f.id)).join("")}
      ${kinds.length ? `<p class="sch-side-label">Kinds</p>${kinds.map(([k, l]) => item(`data-pub-kind="${k}"`, l, dir.kinds[k], onList && !minePicked && S.kind === k)).join("")}` : ""}
      ${dir.courses.length ? `<p class="sch-side-label">Courses</p><div class="pub-side-chips">${dir.courses.map(([c]) => `<button type="button" class="pub-side-chip${onList && !minePicked && S.q === c ? " is-active" : ""}" data-pub-search="${esc(c)}">${esc(c)}</button>`).join("")}</div>` : ""}`;
    glideSide(box.querySelector("[data-pub-side-list]"));
  }

  // Like Plaza's sidebar: one highlight that glides to the current row. The list is redrawn on every
  // change, so a new highlight starts where the last one was and slides from there.
  let lastBead = null;
  function glideSide(list) {
    if (!list) return;
    const active = list.querySelector(":scope > .pub-side-item.is-active");
    const bead = document.createElement("span");
    bead.className = "pub-side-bead";
    bead.setAttribute("aria-hidden", "true");
    list.prepend(bead);
    if (!active || !active.offsetHeight) { lastBead = null; return; }
    const next = { y: active.offsetTop, h: active.offsetHeight };
    const put = (p) => { bead.style.transform = `translateY(${p.y}px)`; bead.style.height = `${p.h}px`; };
    if (lastBead && lastBead.y !== next.y && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      bead.style.transition = "none";
      put(lastBead);
      bead.classList.add("is-on");
      void bead.offsetWidth;
      bead.style.transition = "";
    }
    put(next);
    bead.classList.add("is-on");
    lastBead = next;
  }

  // Sidebar clicks change the archive view; from the submission form they bring you back to the list.
  function applyArchive() {
    if (S.view !== "list") return go(path());
    history.replaceState(history.state, "", path());
    if (S.scope === "mine") return paintList();
    return loadList();
  }
  function bindSide() {
    if (bindSide.done) return;
    bindSide.done = true;
    document.addEventListener("click", (e) => {
      const box = e.target.closest?.("[data-pub-side]");
      if (!box || !S.root) return;
      const t = e.target;
      const goEl = t.closest("[data-pub-go]");
      if (goEl) { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); return go(goEl.dataset.pubGo); }
      const btn = t.closest("button");
      if (!btn) return;
      S.view = S.view === "paper" ? "list" : S.view;
      if (btn.matches("[data-pub-scope]")) { S.scope = "mine"; S.q = ""; S.field = ""; S.kind = ""; }
      else if (btn.matches("[data-pub-clear]")) { S.scope = "all"; S.q = ""; S.field = ""; S.kind = ""; }
      else if (btn.matches("[data-pub-field]")) { S.scope = "all"; S.q = ""; S.kind = ""; S.field = btn.dataset.pubField; }
      else if (btn.matches("[data-pub-kind]")) { S.scope = "all"; S.q = ""; S.field = ""; S.kind = btn.dataset.pubKind; }
      else if (btn.matches("[data-pub-search]")) { S.scope = "all"; S.field = ""; S.kind = ""; S.q = btn.dataset.pubSearch; }
      else return;
      if (S.view === "new") { S.view = "list"; return go(path()); }
      applyArchive();
    });
    let timer = 0;
    document.addEventListener("input", (e) => {
      if (!e.target.matches?.("[data-pub-side] [data-pub-q]") || !S.root) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        S.scope = "all"; S.q = e.target.value.trim();
        if (S.view !== "list") { S.view = "list"; return go(path()); }
        applyArchive();
      }, 220);
    });
  }

  function paintMine() {
    if (S.view === "list") paintList();
    else paintSide();
  }

  /* ---------- new submission ---------- */
  function blankDraft() {
    const mine = (window.AntivergilMyCourses?.() || []).map((c) => c.code || c).filter(Boolean);
    return { file: null, reading: false, title: "", authors: user()?.name ? [user().name] : [], abstract: "", kind: "preprint", field: "", courses: [], suggested: mine.slice(0, 12), keywords: "", licence: "CC BY 4.0", ai: "", note: "", agree: false, error: "", progress: 0 };
  }
  function fieldOptions() {
    return (window.AntivergilScholar?.fields?.() || []).slice().sort((a, b) => a.name.localeCompare(b.name));
  }

  function renderNew() {
    S.draft ||= blankDraft();
    const d = S.draft;
    const signedIn = Boolean(user());
    const sk = (w) => `<span class="pub-skel" style="width:${w}%"></span>`;
    return `
      <nav class="pub-crumbs"><a href="/scholar/archive/" data-pub-go="/scholar/archive/">Student archive</a><span>/</span><span>New submission</span></nav>
      <form class="pub-form" data-pub-form novalidate>
        <header class="pub-form-head"><h2>New submission</h2><span>${d.busy ? "Posting…" : "Draft"}</span></header>
        ${signedIn ? "" : `<p class="pub-note">Sign in to post. You can fill in the form first; nothing is sent until you post.</p>`}
        <label class="pub-drop${d.file ? " has-file" : ""}${d.reading ? " is-reading" : ""}" data-pub-drop>
          <input type="file" accept="application/pdf,.pdf" data-pub-file hidden />
          ${d.file ? `<span class="pub-drop-doc" aria-hidden="true">PDF</span>
            <span class="pub-drop-text"><b>${esc(d.file.name)}</b><small>${d.reading ? "Reading the title, authors and abstract…" : `${sizeLabel(d.file.size)}${d.pages ? ` · ${plural(d.pages, "page")}` : ""} · Choose another file`}</small>
            <span class="pub-drop-bar"><i style="width:${d.reading ? 35 : 100}%"></i></span></span>`
          : `<span class="pub-drop-text"><b>Drop in a PDF</b><small>Or click to choose one, up to 4 MB. We'll fill in the title, authors and abstract for you.</small></span>`}
        </label>
        <label class="pub-field"><span>Title</span>${d.reading ? `<span class="pub-input is-skel">${sk(88)}</span>` : `<input class="pub-input" name="title" value="${esc(d.title)}" maxlength="300" required />`}</label>
        <label class="pub-field"><span>Authors <small>Separate names with commas. List every co-author.</small></span>${d.reading ? `<span class="pub-input is-skel">${sk(55)}</span>` : `<input class="pub-input" name="authors" value="${esc(d.authors.join(", "))}" maxlength="1200" required />`}</label>
        <label class="pub-field"><span>Abstract</span>${d.reading ? `<span class="pub-input is-skel is-tall">${sk(96)}${sk(90)}${sk(70)}</span>` : `<textarea class="pub-input" name="abstract" rows="7" maxlength="5000" required>${esc(d.abstract)}</textarea>`}</label>
        <div class="pub-field"><span>Kind</span>
          <div class="pub-seg" role="radiogroup">${Object.entries(KINDS).map(([k, label]) => `<button type="button" role="radio" aria-checked="${d.kind === k}" class="${d.kind === k ? "is-on" : ""}" data-pub-set-kind="${k}">${label}</button>`).join("")}</div>
        </div>
        <div class="pub-grid2">
          <label class="pub-field"><span>Field</span>
            <select class="pub-input" name="field" required><option value="">Choose a field</option>${fieldOptions().map((f) => `<option value="${esc(f.id)}"${d.field === f.id ? " selected" : ""}>${esc(f.name)}</option>`).join("")}</select>
          </label>
          <label class="pub-field"><span>Licence</span>
            <select class="pub-input" name="licence">${LICENCES.map((l) => `<option${d.licence === l ? " selected" : ""}>${l}</option>`).join("")}</select>
          </label>
        </div>
        <label class="pub-field"><span>Courses <small>Optional. The courses this work came from, like COMS W4995.</small></span>
          <input class="pub-input" name="courses" value="${esc(d.courses.join(", "))}" placeholder="ECON UN3412, STAT GU4241" />
          ${d.suggested.length ? `<span class="pub-suggest">${d.suggested.filter((c) => !d.courses.includes(c)).slice(0, 8).map((c) => `<button type="button" data-pub-add-course="${esc(c)}">${esc(c)}</button>`).join("")}</span>` : ""}
        </label>
        <label class="pub-field"><span>Keywords <small>Optional, comma-separated.</small></span><input class="pub-input" name="keywords" value="${esc(d.keywords)}" maxlength="400" /></label>
        <label class="pub-field"><span>AI assistance <small>Say which AI tools helped with text, code or analysis, and how. Leave empty if none.</small></span><textarea class="pub-input" name="ai" rows="2" maxlength="600">${esc(d.ai)}</textarea></label>
        <label class="pub-check"><input type="checkbox" name="agree" ${d.agree ? "checked" : ""} /> <span>This is my own work, every co-author agreed to post it, and it follows the <a href="/scholar/guidelines/" data-sch-go="guidelines">community guidelines</a>.</span></label>
        ${d.error ? `<p class="pub-error" role="alert">${esc(d.error)}</p>` : ""}
        <footer class="pub-form-foot">
          <small>Your PDF is checked against the community guidelines before it goes live. It gets a permanent link like ${esc(shortLink("2612.0417"))}.</small>
          <button type="submit" class="pub-btn is-primary" ${d.busy || d.reading ? "disabled" : ""}>${d.busy ? "Checking and posting…" : "Post"}</button>
        </footer>
      </form>`;
  }

  function readForm(form) {
    const d = S.draft;
    if (!form || d.reading) return;
    const v = (n) => form.elements[n]?.value ?? "";
    d.title = v("title"); d.abstract = v("abstract"); d.field = v("field"); d.licence = v("licence") || d.licence;
    d.authors = v("authors").split(/\s*[,;]\s*/).map((s) => s.trim()).filter(Boolean);
    d.courses = v("courses").toUpperCase().split(/\s*[,;]\s*/).map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean);
    d.keywords = v("keywords"); d.ai = v("ai"); d.agree = Boolean(form.elements.agree?.checked);
  }

  async function takeFile(file) {
    const d = S.draft;
    if (!file) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) { d.error = "Choose a PDF file."; render(); return; }
    if (file.size > MAX_BYTES) { d.error = "That PDF is over 4 MB. Compress it or remove large images, then try again."; render(); return; }
    readForm(S.root.querySelector("[data-pub-form]"));
    Object.assign(d, { file, reading: true, error: "" });
    render();
    try {
      const got = await readPdfDetails(file);
      d.pages = got.pages;
      if (got.title && !d.title) d.title = got.title;
      if (got.authors.length && (!d.authors.length || (d.authors.length === 1 && d.authors[0] === user()?.name))) d.authors = got.authors;
      if (got.abstract && !d.abstract) d.abstract = got.abstract;
    } catch {
      d.error = "We couldn't read this PDF's text. Fill in the details by hand, or export a text-based PDF.";
    }
    d.reading = false;
    render();
  }

  async function submitNew(form) {
    const d = S.draft;
    readForm(form);
    const missing = !d.file ? "Add your PDF." : d.title.trim().length < 3 ? "Add a title." : !d.authors.length ? "List at least one author."
      : d.abstract.trim().length < 40 ? "Write an abstract of at least a couple of sentences." : !d.field ? "Choose a field." : !d.agree ? "Confirm the work follows the community guidelines." : "";
    if (missing) { d.error = missing; render(); return; }
    if (!user()) { d.error = "Sign in to post. Your draft stays here."; render(); return; }
    d.busy = true; d.error = ""; render();
    try {
      const fieldName = fieldOptions().find((f) => f.id === d.field)?.name || d.field;
      const res = await cloud({
        action: "submit", agree: true, title: d.title, authors: d.authors, abstract: d.abstract, kind: d.kind, field: d.field, fieldName,
        courses: d.courses, keywords: d.keywords.split(",").map((s) => s.trim()).filter(Boolean), licence: d.licence, aiDisclosure: d.ai,
        fileName: d.file.name, content: await fileToBase64(d.file),
      });
      S.draft = null; S.mine = null; S.list = null;
      go(`/p/${res.id}`);
    } catch (e) {
      d.busy = false; d.error = e.message || "Posting failed. Try again."; render();
    }
  }

  /* ---------- paper ---------- */
  async function loadWork(id, force = false) {
    if (S.works.has(id) && !force) return S.works.get(id);
    const d = await getJson(`?id=${encodeURIComponent(id)}`);
    S.works.set(id, d.work);
    return d.work;
  }
  const isOwner = (w) => Boolean(S.mine?.some((m) => m.id === w.id));

  // The paper page is a workspace: the PDF in one pane, the paper's details in the other.
  function renderPaper() {
    return `<div class="pub-work" data-pub-paper><p class="pub-state">Loading…</p></div>`;
  }

  const ICONS = {
    back: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 10H4m5-5-5 5 5 5"/></svg>',
    download: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3.5v9m-4-4 4 4 4-4M4 15.5h12"/></svg>',
    prev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 5-5 5 5 5"/></svg>',
    next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 5 5 5-5 5"/></svg>',
  };

  async function paintPaper() {
    const host = S.root?.querySelector("[data-pub-paper]");
    if (!host) return;
    let w;
    try { w = await loadWork(S.id); } catch (e) {
      host.innerHTML = `<p class="pub-state">${e.status === 404 ? `There's no paper at ${esc(shortLink(S.id))}.` : esc(e.message)} <a class="pub-link" href="/scholar/archive/" data-pub-go="/scholar/archive/">Back to the archive</a></p>`;
      return;
    }
    if (S.view !== "paper" || w.id !== S.id) return;
    document.title = title();
    S.version ||= w.version;
    const v = w.versions.find((x) => x.version === S.version) || w.versions[0];
    const owner = isOwner(w);
    const pdfHref = apiUrl(`?pdf=${w.id}&v=${v.version}`);
    const tabs = [["overview", "Overview"], ["notes", `Notes${w.comments.length ? `<small>${w.comments.length}</small>` : ""}`], ["history", "History"], ["cite", "Cite"]];
    host.innerHTML = `
      <section class="pub-pane pub-reader" aria-label="PDF">
        <header class="pub-pane-head">
          <a class="pub-icon" href="/scholar/archive/" data-pub-go="/scholar/archive/" title="Student archive" aria-label="Back to the student archive">${ICONS.back}</a>
          <span class="pub-file" title="${esc(v.fileName)}">${esc(v.fileName)}</span>
          <span class="pub-hint" aria-hidden="true"></span>
          <a class="pub-icon" href="${esc(pdfHref)}" target="_blank" rel="noopener" title="Open the PDF" aria-label="Open the PDF">${ICONS.download}</a>
        </header>
        ${w.withdrawnAt ? `<p class="pub-withdrawn">Withdrawn on ${fmtDate(w.withdrawnAt)}. ${esc(w.withdrawnReason || "")}</p>` : ""}
        <div class="pub-pages" data-pub-pages><p class="pub-state">Loading the PDF…</p></div>
      </section>
      <aside class="pub-pane pub-side" aria-label="About this paper">
        <header class="pub-pane-head">
          <span class="pub-side-title">${esc(w.id)}</span>
          <span class="pub-vswitch" aria-label="Version">
            <button type="button" class="pub-icon is-sm" data-pub-ver="${v.version - 1}" ${v.version <= 1 ? "disabled" : ""} aria-label="Older version">${ICONS.prev}</button>
            <b>v${v.version}</b>
            <button type="button" class="pub-icon is-sm" data-pub-ver="${v.version + 1}" ${v.version >= w.version ? "disabled" : ""} aria-label="Newer version">${ICONS.next}</button>
          </span>
        </header>
        <nav class="pub-tabs" role="tablist">
          ${tabs.map(([k, label]) => `<button type="button" role="tab" aria-selected="${S.tab === k}" data-pub-tab="${k}">${label}</button>`).join("")}
        </nav>
        ${v.version !== w.version ? `<p class="pub-old">Reading version ${v.version} of ${w.version}. <button type="button" class="pub-link" data-pub-ver="${w.version}">Latest</button></p>` : ""}
        <div class="pub-tab-body" data-pub-tab-body>${S.sheet ? renderSheet(w) : renderTab(w, v, owner)}</div>
        ${!S.sheet && S.tab === "notes" && !w.withdrawnAt ? (user()
          ? `<form class="pub-composer" data-pub-note-form><textarea name="body" rows="2" maxlength="2000" placeholder="Add a note on the whole paper"></textarea><button type="submit" class="pub-send">Send</button></form>`
          : `<p class="pub-composer is-off">Sign in to add notes. Notes are signed with your name.</p>`) : ""}
      </aside>`;
    renderPages(w, v);
  }

  function pinned(w, v) {
    return w.comments.filter((c) => c.version === v.version && c.page && c.x != null && c.y != null);
  }

  function renderTab(w, v, owner) {
    if (S.tab === "history") {
      const sorted = w.versions.slice().sort((a, b) => b.version - a.version);
      return `<ol class="pub-history">${sorted.map((x, i) => {
        const prev = sorted[i + 1];
        const delta = prev ? x.words - prev.words : 0;
        return `<li class="${x.version === w.version ? "is-current" : ""}${x.version === v.version ? " is-reading" : ""}">
          <button type="button" data-pub-ver="${x.version}">Version ${x.version}${x.version === w.version ? '<span class="pub-current">Current</span>' : ""}</button>
          <small>${fmtDate(x.createdAt)} · ${esc(x.note)}${prev && delta ? ` · ${delta > 0 ? "+" : "−"}${Math.abs(delta).toLocaleString("en-US")} words` : x.words ? ` · ${x.words.toLocaleString("en-US")} words` : ""}</small>
        </li>`;
      }).join("")}</ol>
      <p class="pub-fine">Readers see the latest version. Earlier ones stay readable at the same link.</p>
      ${owner && !w.withdrawnAt ? `<button type="button" class="pub-btn is-dark" data-pub-sheet="version">Post a new version</button>` : ""}`;
    }
    if (S.tab === "cite") {
      const fn = CITES.find(([k]) => k === S.cite)[1];
      return `<div class="pub-seg-tabs" role="tablist">${CITES.map(([k]) => `<button type="button" role="tab" aria-selected="${k === S.cite}" data-pub-cite="${k}">${k}</button>`).join("")}</div>
        <pre class="pub-cite">${esc(fn(w))}</pre>
        <div class="pub-row-end"><button type="button" class="pub-btn is-dark" data-pub-copy-cite>Copy citation</button></div>`;
    }
    if (S.tab === "notes") {
      const pins = pinned(w, v);
      const list = w.comments.slice().sort((a, b) => (a.version === v.version ? 0 : 1) - (b.version === v.version ? 0 : 1));
      if (!list.length) return `<p class="pub-empty">No notes yet. Click anywhere on the PDF to pin a note to that spot.</p>`;
      return `<ol class="pub-notes">${list.map((c) => {
        const n = pins.indexOf(c) + 1;
        const mine = S.myComments.has(c.id);
        return `<li class="pub-note-card" data-pub-note="${esc(c.id)}">
          <p class="pub-note-who">${n ? `<button type="button" class="pub-pin is-static" data-pub-goto-pin="${esc(c.id)}" aria-label="Show note ${n} on the page">${n}</button>` : ""}<b>${esc(c.name)}</b>${c.isAuthor ? '<span class="pub-author">Author</span>' : ""}<small>${c.page ? `p. ${c.page} · ` : ""}${c.version !== v.version ? `v${c.version} · ` : ""}${fmtDate(c.createdAt)}</small></p>
          <p class="pub-note-body">${esc(c.body)}</p>
          ${mine || isOwner(w) ? `<button type="button" class="pub-link is-quiet" data-pub-uncomment="${esc(c.id)}">Delete</button>` : ""}
        </li>`;
      }).join("")}</ol>`;
    }
    const latest = w.versions.find((x) => x.version === w.version);
    return `<article class="pub-overview">
        <h1 class="pub-title">${esc(w.title)}</h1>
        <p class="pub-by">${authorLinks(w.authors)}</p>
        <h3 class="pub-sub">Abstract</h3>
        <p class="pub-abs">${esc(w.abstract)}</p>
        ${w.courses.length ? `<h3 class="pub-sub">Courses</h3><p class="pub-tags">${w.courses.map((c) => `<button type="button" class="pub-tag" data-pub-course="${esc(c)}">${esc(c)}</button>`).join("")}</p>` : ""}
        <dl class="pub-facts">
          <dt>Field</dt><dd>${esc(w.fieldName)}</dd>
          <dt>Kind</dt><dd>${esc(KINDS[w.kind])}</dd>
          <dt>Posted</dt><dd>${fmtDate(w.createdAt)} by ${esc(w.postedBy)}</dd>
          <dt>Latest</dt><dd>Version ${w.version}, ${fmtDate(latest?.createdAt || w.updatedAt)}${latest?.pages ? ` · ${plural(latest.pages, "page")}` : ""}</dd>
          <dt>Licence</dt><dd>${esc(w.licence)}</dd>
          ${w.keywords.length ? `<dt>Keywords</dt><dd>${w.keywords.map(esc).join(", ")}</dd>` : ""}
          <dt>AI use</dt><dd>${w.aiDisclosure ? esc(w.aiDisclosure) : "None declared"}</dd>
        </dl>
        <div class="pub-actions">
          <button type="button" class="pub-btn" data-pub-ask>Ask AI about it</button>
          <button type="button" class="pub-btn" data-pub-share>Share</button>
        </div>
        ${owner ? `<div class="pub-owner"><h3 class="pub-sub">You posted this</h3>
          <div class="pub-actions">${w.withdrawnAt ? "" : `<button type="button" class="pub-btn is-dark" data-pub-sheet="version">New version</button>
          <button type="button" class="pub-btn" data-pub-sheet="edit">Edit details</button>`}
          <button type="button" class="pub-btn is-danger" data-pub-sheet="delete">Delete</button></div></div>` : ""}
        <p class="pub-fine">Something wrong, like plagiarism or a data problem? <a href="/contact/">Report it</a>.</p>
      </article>`;
  }

  function renderSheet(w) {
    const back = `<button type="button" class="pub-link" data-pub-sheet="">Cancel</button>`;
    const err = S.msg ? `<p class="pub-error" role="alert">${esc(S.msg)}</p>` : "";
    if (S.sheet === "version") {
      return `<form class="pub-sheet" data-pub-version-form>
        <h3>Post version ${w.version + 1}</h3>
        <label class="pub-drop is-sm"><input type="file" accept="application/pdf,.pdf" name="file" /><span class="pub-drop-text"><b>Choose the new PDF</b><small>Up to 4 MB. The earlier versions stay readable.</small></span></label>
        <label class="pub-field"><span>What changed</span><input class="pub-input" name="note" maxlength="300" placeholder="New robustness section, fixed Table 2" required /></label>
        ${err}<footer>${back}<button type="submit" class="pub-btn is-primary" ${S.busy ? "disabled" : ""}>${S.busy ? "Checking and posting…" : "Post version"}</button></footer></form>`;
    }
    if (S.sheet === "edit") {
      return `<form class="pub-sheet" data-pub-edit-form>
        <h3>Edit details</h3>
        <label class="pub-field"><span>Title</span><input class="pub-input" name="title" value="${esc(w.title)}" maxlength="300" /></label>
        <label class="pub-field"><span>Authors</span><input class="pub-input" name="authors" value="${esc(w.authors.join(", "))}" /></label>
        <label class="pub-field"><span>Abstract</span><textarea class="pub-input" name="abstract" rows="6">${esc(w.abstract)}</textarea></label>
        <label class="pub-field"><span>Courses</span><input class="pub-input" name="courses" value="${esc(w.courses.join(", "))}" /></label>
        <label class="pub-field"><span>Keywords</span><input class="pub-input" name="keywords" value="${esc(w.keywords.join(", "))}" /></label>
        <label class="pub-field"><span>AI assistance</span><textarea class="pub-input" name="ai" rows="2">${esc(w.aiDisclosure)}</textarea></label>
        ${err}<footer>${back}<button type="submit" class="pub-btn is-primary" ${S.busy ? "disabled" : ""}>Save</button></footer></form>`;
    }
    if (S.sheet === "delete") {
      return `<form class="pub-sheet" data-pub-delete-form>
      <h3>Delete this work?</h3>
      <p class="pub-fine">The page, the PDF of every version and all notes on it are removed for good. Links to it will stop working. This can't be undone.</p>
      ${err}<footer>${back}<button type="submit" class="pub-btn is-danger" ${S.busy ? "disabled" : ""}>${S.busy ? "Deleting…" : "Delete"}</button></footer></form>`;
    }
    return `<form class="pub-sheet" data-pub-withdraw-form>
      <h3>Withdraw this work</h3>
      <p class="pub-fine">The page stays up with a notice and your reason, so existing links and citations still resolve. It leaves search results and stops taking notes.</p>
      <label class="pub-field"><span>Reason</span><textarea class="pub-input" name="reason" rows="3" maxlength="500" required></textarea></label>
      ${err}<footer>${back}<button type="submit" class="pub-btn is-danger" ${S.busy ? "disabled" : ""}>Withdraw</button></footer></form>`;
  }

  /* ---------- PDF pages with pinned notes ---------- */
  let pageObserver = null;
  // A faint, tiled watermark with the authors and the permanent link, laid over every page on screen.
  function watermark(w) {
    const text = `${authorLine(w.authors)} · ${shortLink(w.id)}`;
    const xml = text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="300"><text x="260" y="150" text-anchor="middle" transform="rotate(-28 260 150)" font-family="-apple-system, Segoe UI, Helvetica, Arial, sans-serif" font-size="15" letter-spacing=".4" fill="#000" fill-opacity=".055">${xml}</text></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  async function renderPages(w, v) {
    const box = S.root?.querySelector("[data-pub-pages]");
    if (!box) return;
    const key = `${w.id}@${v.version}`;
    try {
      // One download per version; a redraw while it is still loading waits for the same promise.
      if (S.pdfKey !== key) {
        S.pdfDoc?.destroy?.();
        S.pdfDoc = null; S.pdfKey = key;
        S.pdfLoad = pdfjs().then((lib) => lib.getDocument({ url: apiUrl(`?pdf=${w.id}&v=${v.version}`), isEvalSupported: false }).promise);
      }
      const doc = await S.pdfLoad;
      if (S.pdfKey === key) S.pdfDoc = doc;
    } catch {
      if (S.pdfKey === key) box.innerHTML = `<p class="pub-state">The PDF couldn't be shown here. <a class="pub-link" href="${esc(apiUrl(`?pdf=${w.id}&v=${v.version}`))}" target="_blank" rel="noopener">Open it in a new tab</a>.</p>`;
      return;
    }
    const doc = S.pdfDoc;
    if (!doc || S.pdfKey !== key || !box.isConnected) return;
    const first = await doc.getPage(1);
    const vp = first.getViewport({ scale: 1 });
    box.style.setProperty("--pub-wm", watermark(w));
    box.innerHTML = Array.from({ length: doc.numPages }, (_, i) => `
      <div class="pub-page" data-page="${i + 1}" style="aspect-ratio:${vp.width}/${vp.height}">
        <canvas aria-label="Page ${i + 1}"></canvas>
        <div class="pub-wm" aria-hidden="true"></div>
        <div class="pub-pins" data-pub-pins="${i + 1}"></div>
        <span class="pub-page-no">${i + 1}</span>
      </div>`).join("");
    paintPins(w, v);
    pageObserver?.disconnect();
    pageObserver = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting && !e.target.dataset.drawn) { e.target.dataset.drawn = "1"; drawPage(doc, e.target, key); }
    }), { rootMargin: "600px 0px" });
    box.querySelectorAll(".pub-page").forEach((p) => pageObserver.observe(p));
  }

  async function drawPage(doc, el, key) {
    const page = await doc.getPage(Number(el.dataset.page));
    if (S.pdfKey !== key) return;
    const canvas = el.querySelector("canvas");
    const width = el.clientWidth || 700;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const vp = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * ratio });
    canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise.catch(() => {});
    el.classList.add("is-drawn");
  }

  function paintPins(w, v) {
    const pins = pinned(w, v);
    S.root?.querySelectorAll("[data-pub-pins]").forEach((layer) => {
      const p = Number(layer.dataset.pubPins);
      layer.innerHTML = pins.map((c, i) => (c.page === p ? `<button type="button" class="pub-pin" style="left:${c.x * 100}%;top:${c.y * 100}%" data-pub-pin="${esc(c.id)}" aria-label="Note ${i + 1} by ${esc(c.name)}">${i + 1}</button>` : "")).join("")
        + (S.pin?.page === p ? `<span class="pub-pin is-draft" style="left:${S.pin.x * 100}%;top:${S.pin.y * 100}%">${pins.length + 1}</span>` : "");
    });
  }

  function closePinPop() {
    document.querySelector(".pub-pop")?.remove();
  }
  function openPinPop(anchor, html) {
    closePinPop();
    const pop = document.createElement("div");
    pop.className = "pub-pop";
    pop.innerHTML = html;
    document.body.append(pop);
    const r = anchor.getBoundingClientRect();
    // Keep the pop-up inside the reader pane: open to the right of the pin, or to its left when there's no room.
    const pane = anchor.closest(".pub-reader")?.getBoundingClientRect();
    const minLeft = Math.max(12, (pane?.left ?? 0) + 12);
    const maxRight = Math.min(innerWidth, pane?.right ?? innerWidth) - 12;
    const w = Math.max(200, Math.min(300, maxRight - minLeft));
    pop.style.width = `${w}px`;
    const left = r.right + 10 + w <= maxRight ? r.right + 10 : r.left - 10 - w;
    pop.style.left = `${Math.max(minLeft, Math.min(left, maxRight - w))}px`;
    const h = pop.offsetHeight;
    pop.style.top = `${Math.max(12, Math.min(r.top + r.height / 2 - 22, innerHeight - h - 12))}px`;
    pop.querySelector("textarea")?.focus();
    return pop;
  }

  function startPin(pageEl, event) {
    const w = S.works.get(S.id);
    if (!w || w.withdrawnAt) return;
    const r = pageEl.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (event.clientY - r.top) / r.height));
    S.pin = { page: Number(pageEl.dataset.page), x, y };
    const v = w.versions.find((z) => z.version === S.version) || w.versions[0];
    paintPins(w, v);
    const draft = pageEl.querySelector(".pub-pin.is-draft");
    if (!user()) {
      openPinPop(draft, `<p class="pub-pop-text">Sign in to leave a note on this spot. Notes are signed with your name.</p>`);
      return;
    }
    const pop = openPinPop(draft, `<form class="pub-pop-compose" data-pub-pin-form><span class="pub-pin is-static">${pinned(w, v).length + 1}</span>
      <textarea name="body" rows="1" maxlength="2000" placeholder="Add a note" aria-label="Note on this spot"></textarea>
      <button type="submit" class="pub-pop-send" aria-label="Send" disabled><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 15.5v-11m-4.5 4.5L10 4.5 14.5 9"/></svg></button></form>`);
    pop.classList.add("is-compose");
    const box = pop.querySelector("textarea");
    const send = pop.querySelector(".pub-pop-send");
    box.addEventListener("input", () => {
      box.style.height = "auto";
      box.style.height = `${Math.min(box.scrollHeight, 180)}px`;
      send.disabled = !box.value.trim();
    });
    box.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (box.value.trim()) box.form.requestSubmit(); }
    });
  }

  function showPin(id) {
    const w = S.works.get(S.id);
    const c = w?.comments.find((x) => x.id === id);
    const el = S.root?.querySelector(`[data-pub-pin="${CSS.escape(id)}"]`);
    if (!c || !el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setTimeout(() => openPinPop(el, `<p class="pub-pop-who"><span class="pub-pin is-static">${el.textContent}</span><b>${esc(c.name)}</b>${c.isAuthor ? '<span class="pub-author">Author</span>' : ""}<button type="button" class="pub-pop-x" data-pub-pop-cancel aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg></button></p><p class="pub-pop-text">${esc(c.body)}</p><small class="pub-pop-date">${fmtDate(c.createdAt)}</small>`), 280);
  }

  async function act(body, after) {
    S.busy = true; S.msg = "";
    try {
      const res = await cloud(body);
      S.busy = false;
      await after?.(res);
    } catch (e) {
      S.busy = false; S.msg = e.message || "That didn't work. Try again.";
      throw e;
    }
  }
  async function refreshPaper({ mine = false } = {}) {
    if (mine) { S.mine = null; await loadMine(); }
    try {
      const d = await cloud();
      S.mine = d.works || []; S.myComments = new Set(d.myComments || []);
    } catch {}
    await loadWork(S.id, true).catch(() => {});
    S.list = null;
    paintPaper();
  }

  /* ---------- events ---------- */
  function bind(el) {
    let searchTimer = 0;
    el.addEventListener("input", (e) => {
      if (e.target.matches("[data-pub-q]")) {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          S.q = e.target.value.trim();
          history.replaceState(history.state, "", path());
          loadList();
        }, 220);
      }
    });
    el.addEventListener("change", (e) => {
      if (e.target.matches("[data-pub-file]")) takeFile(e.target.files?.[0]);
      else if (e.target.closest("[data-pub-form]")) readForm(e.target.closest("[data-pub-form]"));
    });
    el.addEventListener("dragover", (e) => { const z = e.target.closest("[data-pub-drop]"); if (z) { e.preventDefault(); z.classList.add("is-over"); } });
    el.addEventListener("dragleave", (e) => e.target.closest("[data-pub-drop]")?.classList.remove("is-over"));
    el.addEventListener("drop", (e) => {
      const z = e.target.closest("[data-pub-drop]");
      if (!z) return;
      e.preventDefault();
      takeFile(e.dataTransfer?.files?.[0]);
    });
    el.addEventListener("submit", async (e) => {
      const f = e.target;
      e.preventDefault();
      if (f.matches("[data-pub-form]")) return submitNew(f);
      const w = S.works.get(S.id);
      if (!w) return;
      if (f.matches("[data-pub-note-form]")) {
        const body = f.elements.body.value.trim();
        if (!body) return;
        f.querySelector("button").disabled = true;
        try { await act({ action: "comment", id: w.id, version: S.version, body }, () => refreshPaper()); }
        catch (err) { f.querySelector("button").disabled = false; alertIn(f, err.message); }
        return;
      }
      if (f.matches("[data-pub-version-form]")) {
        const file = f.elements.file.files?.[0];
        if (!file) { S.msg = "Choose the new PDF."; return paintPaper(); }
        if (file.size > MAX_BYTES) { S.msg = "That PDF is over 4 MB."; return paintPaper(); }
        const note = f.elements.note.value.trim();
        S.busy = true; paintPaper();
        try {
          await act({ action: "version", id: w.id, note, fileName: file.name, content: await fileToBase64(file) }, async (res) => {
            S.sheet = ""; S.version = res.version; S.tab = "history"; await refreshPaper({ mine: true });
          });
        } catch { paintPaper(); }
        return;
      }
      if (f.matches("[data-pub-edit-form]")) {
        const v = (n) => f.elements[n].value;
        const list = (s) => s.split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean);
        const meta = { title: v("title"), authors: list(v("authors")), abstract: v("abstract"), courses: list(v("courses").toUpperCase()), keywords: list(v("keywords")), aiDisclosure: v("ai") };
        try { await act({ action: "edit", id: w.id, meta }, async () => { S.sheet = ""; await refreshPaper({ mine: true }); }); } catch { paintPaper(); }
        return;
      }
      if (f.matches("[data-pub-delete-form]")) {
        try {
          await act({ action: "delete", id: w.id }, async () => {
            S.sheet = ""; S.works.delete(w.id); S.mine = null; S.list = null;
            go("/scholar/archive/");
            await loadMine();
          });
        } catch { paintPaper(); }
        return;
      }
      if (f.matches("[data-pub-withdraw-form]")) {
        try { await act({ action: "withdraw", id: w.id, reason: f.elements.reason.value }, async () => { S.sheet = ""; await refreshPaper({ mine: true }); }); } catch { paintPaper(); }
      }
    });
    el.addEventListener("click", (e) => {
      const t = e.target;
      const goEl = t.closest("[data-pub-go]");
      if (goEl && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); return go(goEl.dataset.pubGo); }
      const fieldEl = t.closest("[data-pub-field]");
      if (fieldEl) { S.field = fieldEl.dataset.pubField; history.replaceState(history.state, "", path()); return loadList(); }
      const kindEl = t.closest("[data-pub-kind]");
      if (kindEl) { S.kind = S.kind === kindEl.dataset.pubKind ? "" : kindEl.dataset.pubKind; history.replaceState(history.state, "", path()); return loadList(); }
      if (t.closest("[data-pub-clear]")) { S.q = ""; S.field = ""; S.kind = ""; history.replaceState(history.state, "", path()); return render(); }
      const setKind = t.closest("[data-pub-set-kind]");
      if (setKind) { readForm(t.closest("form")); S.draft.kind = setKind.dataset.pubSetKind; return render(); }
      const addCourse = t.closest("[data-pub-add-course]");
      if (addCourse) { readForm(t.closest("form")); S.draft.courses = [...new Set([...S.draft.courses, addCourse.dataset.pubAddCourse])]; return render(); }
      const ver = t.closest("[data-pub-ver]");
      if (ver) { S.version = Number(ver.dataset.pubVer); closePinPop(); S.pin = null; return paintPaper(); }
      const tab = t.closest("[data-pub-tab]");
      if (tab) { S.tab = tab.dataset.pubTab; S.sheet = ""; S.msg = ""; return paintPaper(); }
      const cite = t.closest("[data-pub-cite]");
      if (cite) { S.cite = cite.dataset.pubCite; return paintPaper(); }
      const sheet = t.closest("[data-pub-sheet]");
      if (sheet) { S.sheet = sheet.dataset.pubSheet; S.msg = ""; return paintPaper(); }
      const copy = t.closest("[data-pub-copy]");
      if (copy) return copyText(copy, copy.dataset.pubCopy);
      const copyCite = t.closest("[data-pub-copy-cite]");
      if (copyCite) return copyText(copyCite, el.querySelector(".pub-cite")?.textContent || "", "Copy citation");
      if (t.closest("[data-pub-share]")) {
        const w = S.works.get(S.id);
        if (navigator.share) navigator.share({ title: w.title, url: permalink(w.id) }).catch(() => {});
        else copyText(t.closest("[data-pub-share]"), permalink(w.id), "Share");
        return;
      }
      const searchEl = t.closest("[data-pub-search]");
      if (searchEl) { S.q = searchEl.dataset.pubSearch; history.replaceState(history.state, "", path()); return render(); }
      const scope = t.closest("[data-pub-scope]");
      if (scope) { S.scope = scope.dataset.pubScope; return paintList(); }
      const course = t.closest("[data-pub-course]");
      if (course) return window.AntivergilCourseActions?.open(course.dataset.pubCourse);
      if (t.closest("[data-pub-ask]")) {
        const w = S.works.get(S.id);
        const ai = window.AntivergilAI;
        if (w && ai?.ask) { ai.open?.({ focus: false, pin: true }); setTimeout(() => ai.ask(`Help me read this student paper. Summarise the question, method and main finding, then suggest two questions I could leave as notes.\n\nTitle: ${w.title}\nAuthors: ${w.authors.join(", ")}\nAbstract: ${w.abstract}\nLink: ${permalink(w.id)}`), 60); }
        return;
      }
      const pinRef = t.closest("[data-pub-goto-pin]");
      if (pinRef) return showPin(pinRef.dataset.pubGotoPin);
      const pin = t.closest("[data-pub-pin]");
      if (pin) { e.stopPropagation(); return showPin(pin.dataset.pubPin); }
      const un = t.closest("[data-pub-uncomment]");
      if (un) {
        if (!confirm("Delete this note?")) return;
        act({ action: "uncomment", commentId: un.dataset.pubUncomment }, () => refreshPaper()).catch((err) => alert(err.message));
        return;
      }
      const page = t.closest(".pub-page");
      if (page && !t.closest(".pub-pin")) startPin(page, e);
    });
    // The pin popover lives on <body> so it isn't clipped by the scrolling page.
    document.addEventListener("click", (e) => {
      const pop = e.target.closest?.(".pub-pop");
      if (pop && e.target.closest("[data-pub-pop-cancel]")) { closePinPop(); clearDraftPin(); return; }
      if (!pop && !e.target.closest?.(".pub-page, .pub-pin, [data-pub-goto-pin]")) { if (document.querySelector(".pub-pop")) { closePinPop(); clearDraftPin(); } }
    });
    document.addEventListener("submit", async (e) => {
      const f = e.target.closest?.("[data-pub-pin-form]");
      if (!f) return;
      e.preventDefault();
      const w = S.works.get(S.id);
      const body = f.elements.body.value.trim();
      if (!w || !S.pin || !body) return;
      f.querySelector("[type=submit]").disabled = true;
      try {
        await act({ action: "comment", id: w.id, version: S.version, page: S.pin.page, x: S.pin.x, y: S.pin.y, body }, async () => {
          closePinPop(); S.pin = null; S.tab = "notes"; await refreshPaper();
        });
      } catch (err) { f.querySelector("[type=submit]").disabled = false; alertIn(f, err.message); }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.querySelector(".pub-pop")) { closePinPop(); clearDraftPin(); } });
  }

  function clearDraftPin() {
    if (!S.pin) return;
    S.pin = null;
    const w = S.works.get(S.id);
    if (w) paintPins(w, w.versions.find((v) => v.version === S.version) || w.versions[0]);
  }
  function alertIn(form, message) {
    form.querySelector(".pub-error")?.remove();
    form.insertAdjacentHTML("beforeend", `<p class="pub-error" role="alert">${esc(message)}</p>`);
  }
  function copyText(button, text, label) {
    const target = button.querySelector("[data-pub-label]") || button;
    label ??= target.textContent;
    navigator.clipboard?.writeText(text).then(() => {
      target.textContent = "Copied";
      setTimeout(() => { if (target.isConnected) target.textContent = label; }, 1400);
    });
  }

  window.AntivergilPublish = { mount, paintSide: (box) => paintSide(box), path: () => (S.root ? path() : location.pathname + location.search), title };
})();
