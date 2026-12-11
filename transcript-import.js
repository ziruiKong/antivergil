/* Transcript import: turn a pasted transcript, a transcript PDF, or a screenshot into completed courses.
   Text and PDFs are read in this browser (pdf.js); nothing is uploaded. Screenshots go to the AI assistant,
   which proposes the list through the review_completed_courses tool. Every path ends in the same review
   sheet: nothing is saved until the student confirms.
   Each page plugs in through configure({ catalog, existing, save, notify, signedIn }); the main app does so
   automatically (see the defaults below), /academic/ calls configure() itself.
   window.AntivergilTranscriptImport = { configure, open(options?), parse(text), review(rows, source), reviewProposed(courses) } */
(function () {
  "use strict";

  const normCode = (code) => String(code || "").normalize("NFKC").replace(/\s+/g, " ").trim().toUpperCase();
  const esc = (value) => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const titleCase = (text) => /[a-z]/.test(text) ? text : String(text || "").toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(And|Of|In|For|The|To|On|With|A|An)\b/g, (m, w, i) => (i ? w.toLowerCase() : w))
    .replace(/\b(Ii|Iii|Iv|Vi|Vii)\b/g, (m) => m.toUpperCase());

  // The main app (app.js) exposes these as globals; other pages call configure().
  const appDefaults = {
    catalog: () => (typeof academicCatalogCourses === "function" ? academicCatalogCourses() : []),
    existing: () => (typeof state !== "undefined" && Array.isArray(state.completedCourses) ? state.completedCourses : []),
    save: async (courses) => saveAcademicRecord(courses),
    notify: (message) => (typeof toast === "function" ? toast(message) : console.info(message)),
    signedIn: () => typeof authUser !== "undefined" && Boolean(authUser?.email),
    afterSave: () => { if (document.body.dataset.view === "me" && typeof renderMyPage === "function") renderMyPage(); },
  };
  let host = appDefaults;
  function configure(adapter = {}) {
    host = { ...appDefaults, ...adapter };
    catalogIndex = null;
  }

  const GRADES = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "F", "P", "CR", "NP", "W", "AUD", "IP"];
  const GRADE_SET = new Set(GRADES);
  const SEASONS = { spring: "Spring", summer: "Summer", fall: "Fall", autumn: "Fall", winter: "Winter" };
  const MAX_FILE_BYTES = 4 * 1024 * 1024;
  // Columbia-style codes: department letters, an optional school prefix, a 4-digit number (COMS W4111, STAT GR5203, IEOR E4004, ACCT B5001).
  const CODE_RE = /\b([A-Z]{2,5})\s*([A-Z]{1,2})?\s*(\d{4})([A-Z])?\b/;

  const TERM_PHRASE = /\b(?:(?:Spring|Summer|Fall|Autumn|Winter)\s*(?:Term|Semester)?\s*,?\s*20\d{2}|20\d{2}\s*[-–]?\s*(?:Spring|Summer|Fall|Autumn|Winter))\b/gi;
  // Words that look like a department before a 4-digit number but are not one.
  const NOT_DEPT = new Set(["PAGE", "TERM", "YEAR", "ID", "UNI", "TOTAL", "GPA", "DATE", "PRINTED", "ISSUED", "CLASS", "ROOM", "FALL", "SPRING", "SUMMER", "WINTER"]);
  const keyOf = (code) => String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

  let catalogIndex = null;
  function catalog() {
    if (catalogIndex) return catalogIndex;
    catalogIndex = new Map();
    let courses = [];
    try { courses = host.catalog() || []; } catch { courses = []; }
    // Second key without the school letter(s): transcripts sometimes print IEOR4004 for IEOR E4004.
    const loose = new Map();
    for (const course of courses) {
      if (!course?.code) continue;
      catalogIndex.set(keyOf(course.code), course);
      const m = normCode(course.code).match(/^([A-Z]{2,5}) [A-Z]{0,2}(\d{4}[A-Z]?)$/);
      if (m) {
        const k = `~${m[1]}${m[2]}`;
        loose.set(k, loose.has(k) && loose.get(k) !== course ? null : course); // ambiguous → null
      }
    }
    for (const [k, course] of loose) if (course) catalogIndex.set(k, course);
    return catalogIndex;
  }

  function canonicalCode(dept, school, number, suffix) {
    const raw = `${dept}${school || ""}${number}${suffix || ""}`;
    const known = catalog().get(raw) || (!school ? catalog().get(`~${dept}${number}${suffix || ""}`) : null);
    if (known) return { code: normCode(known.code), known };
    return { code: normCode(`${dept} ${school || ""}${number}${suffix || ""}`), known: null };
  }

  function termFrom(line) {
    const a = line.match(/\b(Spring|Summer|Fall|Autumn|Winter)\s*(?:Term|Semester)?\s*,?\s*(20\d{2})\b/i);
    if (a) return `${a[2]}-${SEASONS[a[1].toLowerCase()]}`;
    const b = line.match(/\b(20\d{2})\s*[-–]?\s*(Spring|Summer|Fall|Autumn|Winter)\b/i);
    if (b) return `${b[1]}-${SEASONS[b[2].toLowerCase()]}`;
    return "";
  }

  const creditToken = (token) => /^\d{1,2}(?:\.\d{1,2})?$/.test(token) && Number(token) <= 12;

  /* Parse transcript text into course rows. Each line with a course code becomes a row; the grade and points
     are read from the tokens at the end of the line (transcripts put them last, in either order). */
  function parse(text) {
    const rows = [];
    const seen = new Map();
    let term = "";
    const lines = String(text || "").replace(/\r/g, "").split("\n");
    for (const rawLine of lines) {
      const line = rawLine.replace(/\t/g, " ").replace(/\s+/g, " ").trim();
      if (!line) continue;
      const lineTerm = termFrom(line);
      // Blank out term phrases ("Fall 2025", "2025-Spring") so a year is never read as a course number.
      const upper = line.toUpperCase().replace(TERM_PHRASE, (m) => " ".repeat(m.length));
      const match = upper.match(CODE_RE);
      if (!match || NOT_DEPT.has(match[1])) {
        if (lineTerm) term = lineTerm;
        continue;
      }
      const at = upper.indexOf(match[0]);
      const termAt = line.search(TERM_PHRASE);
      if (lineTerm && termAt >= 0 && termAt < at) term = lineTerm; // "Fall 2025 IEOR E4004 …": the term leads the row
      const { code, known } = canonicalCode(match[1], match[2], match[3], match[4]);
      const after = line.slice(at + match[0].length).trim();
      const tokens = after.split(" ").filter(Boolean);
      let grade = "";
      let credits = null;
      // Look at the last few tokens only, so a word like "A" in a title is not taken for a grade.
      for (let i = tokens.length - 1, looked = 0; i >= 0 && looked < 5; i -= 1, looked += 1) {
        const token = tokens[i].toUpperCase().replace(/[,;]$/, "").replace(/^\((.*)\)$/, "$1");
        if (!grade && GRADE_SET.has(token)) { grade = token; tokens.splice(i, 1); continue; }
        if (credits == null && creditToken(token)) { credits = Number(token); tokens.splice(i, 1); continue; }
        if (/^(R|E|T|\*|#)$/.test(token)) { tokens.splice(i, 1); continue; } // repeat / transfer flags
        if (grade && credits != null) break;
      }
      const title = tokens.join(" ").replace(/^[-–:|]+\s*/, "").replace(/\s*[-–:|]+$/, "").trim();
      const row = {
        code,
        title: titleCase(known?.title || title || "").slice(0, 180),
        credits: credits ?? (Number(known?.credits) || 3),
        grade: grade || "IP",
        term: lineTerm || term,
        inCatalog: Boolean(known),
        gradeFound: Boolean(grade),
      };
      // The same course twice (a repeat): keep the later attempt.
      if (seen.has(code)) rows[seen.get(code)] = row;
      else { seen.set(code, rows.length); rows.push(row); }
    }
    return rows;
  }

  /* ---------- PDF text, in the browser ---------- */
  let pdfjsPromise = null;
  async function pdfText(file) {
    pdfjsPromise ||= import("/assets/pdf.min.mjs").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = "/assets/pdf.worker.min.mjs";
      return pdfjs;
    });
    const pdfjs = await pdfjsPromise;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const pages = [];
    try {
      for (let n = 1; n <= Math.min(doc.numPages, 20); n += 1) {
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        // Rebuild lines from positions: items on the same baseline form one line, left to right.
        const lines = new Map();
        for (const item of content.items) {
          if (!item.str?.trim()) continue;
          const y = Math.round(item.transform[5] / 2) * 2;
          if (!lines.has(y)) lines.set(y, []);
          lines.get(y).push({ x: item.transform[4], s: item.str });
        }
        pages.push([...lines.entries()].sort((a, b) => b[0] - a[0])
          .map(([, items]) => items.sort((a, b) => a.x - b.x).map((item) => item.s).join(" ")).join("\n"));
        page.cleanup();
      }
    } finally {
      doc.destroy();
    }
    return pages.join("\n");
  }

  /* ---------- Review sheet ---------- */
  let sheet = null;
  function ensureSheet() {
    if (sheet) return sheet;
    sheet = document.createElement("dialog");
    sheet.className = "ti-sheet";
    sheet.setAttribute("aria-labelledby", "ti-title");
    document.body.append(sheet);
    sheet.addEventListener("click", (event) => { if (event.target === sheet) sheet.close(); });
    return sheet;
  }

  function existingByCode() {
    return new Map((host.existing() || []).map((course) => [normCode(course.code), course]));
  }

  function statusOf(row, existing) {
    const saved = existing.get(row.code);
    if (!saved) return "new";
    return saved.grade === row.grade && Number(saved.credits) === Number(row.credits) && (saved.term || "") === (row.term || "") ? "same" : "update";
  }

  function gradeOptions(selected) {
    return GRADES.map((grade) => `<option value="${grade}"${grade === selected ? " selected" : ""}>${grade}</option>`).join("");
  }

  function showInput(message = "") {
    const dialog = ensureSheet();
    dialog.innerHTML = `
      <form method="dialog" class="ti-card ti-input">
        <header class="ti-head">
          <div><h2 id="ti-title">Import transcript</h2><p>Paste your transcript or choose a file. We'll list the courses for you to check before anything is saved.</p></div>
          <button class="ti-x" value="cancel" aria-label="Close">×</button>
        </header>
        <textarea class="ti-text" rows="9" placeholder="Paste from SSOL or Vergil, e.g.&#10;Fall 2025&#10;IEOR E4004  Optimization Models and Methods  3.0  A-&#10;COMS W4111  Introduction to Databases  3.0  B+" spellcheck="false"></textarea>
        <div class="ti-row">
          <label class="ti-file"><input type="file" accept=".pdf,.txt,text/plain,application/pdf,image/png,image/jpeg,image/webp" hidden><span>Choose PDF, text or screenshot…</span></label>
          <span class="ti-note">PDFs and text are read on this device. Screenshots are read by the AI assistant.</span>
        </div>
        <p class="ti-msg" role="status"${message ? "" : " hidden"}>${esc(message)}</p>
        <footer class="ti-foot">
          <button class="ti-btn" value="cancel">Cancel</button>
          <button class="ti-btn is-primary" type="button" data-ti-read>Find courses</button>
        </footer>
      </form>`;
    const textarea = dialog.querySelector(".ti-text");
    const msg = dialog.querySelector(".ti-msg");
    const say = (text) => { msg.textContent = text; msg.hidden = !text; };
    const readText = (text, source) => {
      const rows = parse(text);
      if (rows.length) { review(rows, source); return; }
      say("No course codes found. Check that the text includes codes like IEOR E4004, or ask the AI to read it.");
      addAiFallback(dialog, text);
    };
    dialog.querySelector("[data-ti-read]").addEventListener("click", () => {
      const text = textarea.value.trim();
      if (!text) { say("Paste your transcript first, or choose a file."); textarea.focus(); return; }
      readText(text, "pasted text");
    });
    dialog.querySelector(".ti-file input").addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      if (file.size > MAX_FILE_BYTES) { say("Choose a file up to 4 MB."); return; }
      try {
        if (/^image\//.test(file.type)) { await readScreenshot(file); return; }
        if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          say("Reading the PDF…");
          const text = await pdfText(file);
          if (text.replace(/\s/g, "").length < 20) { say("This PDF has no text layer (a scan?). Try a screenshot instead."); return; }
          textarea.value = text;
          readText(text, file.name);
          return;
        }
        const text = await file.text();
        textarea.value = text.slice(0, 200000);
        readText(text, file.name);
      } catch (error) {
        console.warn("Transcript file could not be read", error);
        say("That file could not be read. Try pasting the text instead.");
      }
    });
    if (!dialog.open) dialog.showModal();
    textarea.focus();
  }

  function addAiFallback(dialog, text) {
    if (dialog.querySelector("[data-ti-ai]") || !window.AntivergilAI?.ask) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ti-btn";
    button.dataset.tiAi = "1";
    button.textContent = "Ask AI to read it";
    button.addEventListener("click", () => {
      dialog.close();
      window.AntivergilAI.open?.({ pin: true });
      window.AntivergilAI.ask(`Read this transcript and call review_completed_courses with every course you find (code, title, credits, grade, term like 2025-Fall). Do not save anything yourself.\n\n${text.slice(0, 15000)}`);
    });
    dialog.querySelector(".ti-foot").prepend(button);
  }

  async function readScreenshot(file) {
    const ai = window.AntivergilAI;
    if (!ai?.attach || !ai?.ask) throw new Error("The AI assistant is not available on this page.");
    sheet?.close();
    ai.open?.({ pin: true });
    await ai.attach([file]);
    await ai.ask("This is a screenshot of my transcript. Read every course on it and call review_completed_courses with code, title, credits, grade and term (like 2025-Fall). Do not guess grades you cannot read; leave those courses out and tell me.");
  }

  function review(rows, source = "") {
    const dialog = ensureSheet();
    const existing = existingByCode();
    const items = rows.map((row) => ({ ...row, status: statusOf(row, existing), pick: false }));
    for (const item of items) item.pick = item.status !== "same" && item.grade !== "IP";
    const counts = () => ({
      fresh: items.filter((item) => item.status === "new").length,
      updates: items.filter((item) => item.status === "update").length,
      same: items.filter((item) => item.status === "same").length,
      picked: items.filter((item) => item.pick).length,
    });
    const render = () => {
      const c = counts();
      dialog.innerHTML = `
        <form method="dialog" class="ti-card ti-review">
          <header class="ti-head">
            <div><h2 id="ti-title">Check your courses</h2>
              <p>${items.length} found${source ? ` in ${esc(source)}` : ""} · ${c.fresh} new · ${c.updates} to update · ${c.same} already saved</p></div>
            <button class="ti-x" value="cancel" aria-label="Close">×</button>
          </header>
          <div class="ti-list" role="list">
            ${items.map((item, i) => `
              <div class="ti-item is-${item.status}" role="listitem">
                <input type="checkbox" data-i="${i}" aria-label="Import ${esc(item.code)}"${item.pick ? " checked" : ""}${item.status === "same" ? " disabled" : ""}>
                <div class="ti-course"><b>${esc(item.code)}</b><small>${esc(item.title || (item.inCatalog ? "" : "Not in our course list — check the code"))}</small></div>
                <input class="ti-term" data-term="${i}" value="${esc(item.term)}" placeholder="Term" maxlength="32" aria-label="Term for ${esc(item.code)}">
                <input class="ti-credits" data-credits="${i}" type="number" min="0" max="12" step="0.5" value="${esc(item.credits)}" aria-label="Credits for ${esc(item.code)}">
                <select class="ti-grade${item.gradeFound ? "" : " is-guess"}" data-grade="${i}" aria-label="Grade for ${esc(item.code)}">${gradeOptions(item.grade)}</select>
                <span class="ti-pill is-${item.status}">${item.status === "new" ? "New" : item.status === "update" ? "Update" : "Saved"}</span>
              </div>`).join("")}
          </div>
          <p class="ti-hint">Courses without a grade are marked IP (in progress) and left unticked. Grades you change here are what gets saved.</p>
          <footer class="ti-foot">
            <button class="ti-btn" type="button" data-ti-back>Back</button>
            <button class="ti-btn is-primary" type="button" data-ti-save${c.picked ? "" : " disabled"}>Import ${c.picked} ${c.picked === 1 ? "course" : "courses"}</button>
          </footer>
        </form>`;
      dialog.querySelectorAll("[data-i]").forEach((box) => box.addEventListener("change", () => { items[Number(box.dataset.i)].pick = box.checked; render(); }));
      dialog.querySelectorAll("[data-grade]").forEach((select) => select.addEventListener("change", () => {
        const item = items[Number(select.dataset.grade)];
        item.grade = select.value; item.gradeFound = true;
        item.status = statusOf(item, existing);
        if (item.status !== "same") item.pick = true;
        render();
      }));
      dialog.querySelectorAll("[data-credits]").forEach((input) => input.addEventListener("change", () => {
        const item = items[Number(input.dataset.credits)];
        item.credits = Math.max(0, Math.min(12, Math.round(Number(input.value) * 2) / 2 || 0));
        item.status = statusOf(item, existing);
        render();
      }));
      dialog.querySelectorAll("[data-term]").forEach((input) => input.addEventListener("change", () => {
        const item = items[Number(input.dataset.term)];
        item.term = input.value.trim().slice(0, 32);
        item.status = statusOf(item, existing);
        render();
      }));
      dialog.querySelector("[data-ti-back]").addEventListener("click", () => showInput());
      dialog.querySelector("[data-ti-save]")?.addEventListener("click", async (event) => {
        const picked = items.filter((item) => item.pick && item.status !== "same");
        if (!picked.length) return;
        event.currentTarget.disabled = true;
        const now = new Date().toISOString();
        const byCode = existingByCode();
        for (const item of picked) {
          byCode.set(item.code, { code: item.code, title: item.title, grade: item.grade, credits: item.credits, term: item.term, updatedAt: now });
        }
        try {
          const saved = await host.save([...byCode.values()]);
          dialog.close();
          host.afterSave?.(saved);
          host.notify(`${picked.length} ${picked.length === 1 ? "course" : "courses"} imported${saved?.synced ? " and synced" : ""}.`);
        } catch (error) {
          const button = dialog.querySelector("[data-ti-save]");
          if (button) button.disabled = false;
          host.notify(error.message || "The courses could not be saved.");
        }
      });
    };
    render();
    if (!dialog.open) dialog.showModal();
  }

  // From the AI tool: validate what the model proposed, then open the same review sheet.
  function reviewProposed(courses = [], source = "the AI assistant") {
    const rows = [];
    const seen = new Set();
    for (const course of Array.isArray(courses) ? courses.slice(0, 120) : []) {
      const match = String(course?.code || "").toUpperCase().match(CODE_RE);
      if (!match) continue;
      const { code, known } = canonicalCode(match[1], match[2], match[3], match[4]);
      if (seen.has(code)) continue;
      seen.add(code);
      const grade = GRADE_SET.has(String(course.grade || "").toUpperCase()) ? String(course.grade).toUpperCase() : "IP";
      const credits = Number(course.credits);
      rows.push({
        code,
        title: titleCase(String(known?.title || course.title || "")).slice(0, 180),
        credits: Number.isFinite(credits) && credits >= 0 && credits <= 12 ? Math.round(credits * 2) / 2 : (Number(known?.credits) || 3),
        grade,
        term: termFrom(String(course.term || "")) || String(course.term || "").slice(0, 32),
        inCatalog: Boolean(known),
        gradeFound: grade !== "IP",
      });
    }
    if (!rows.length) return { opened: false, count: 0, message: "No valid course codes in the proposal." };
    review(rows, source);
    return { opened: true, count: rows.length, message: "A review list is open. The student confirms which courses to save; nothing is saved yet." };
  }

  function open(options = {}) {
    if (!host.signedIn()) { host.notify("Sign in to save your completed courses."); return; }
    catalogIndex = null; // pick up the current catalog
    if (options.text) {
      const rows = parse(options.text);
      if (rows.length) { review(rows, options.source || "pasted text"); return; }
    }
    showInput();
  }

  window.AntivergilTranscriptImport = { configure, open, parse, review, reviewProposed };
})();
