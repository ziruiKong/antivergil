/* Syllabi and course files.
   - The course popup's Materials tab: drop a PDF and the AI files it (type, title, term, instructor),
     reads a syllabus's grading, exams, workload and textbooks, and pins it first. Students can ask
     for a syllabus nobody has shared yet and get a message when one arrives.
   - The library at /syllabi/: every shared file, searchable across courses.
   Loads before app.js and uses its helpers (esc, toast, authUser, openCourse, …) only when called. */
(function () {
  const KINDS = [
    ["syllabus", "Syllabus"],
    ["notes", "Notes"],
    ["study_guide", "Study guide"],
    ["exam", "Past exam"],
    ["file", "Other"],
  ];
  const KIND_LABEL = Object.fromEntries(KINDS);
  const MB = 1048576;
  const TAKEDOWN = "contact@antivergil.cc";
  const SEGMENT_COLORS = ["#3e63dd", "#ee6f2d", "#2f9e72", "#b5489a", "#c99a1a", "#5b6b7f", "#1f8fb5", "#8a5cf6", "#d4483b", "#6a994e", "#9c6644", "#7d8597"];

  const h = (value) => (typeof esc === "function" ? esc(value) : String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));
  const user = () => (typeof authUser !== "undefined" ? authUser : null);
  const cloud = () => window.AntivergilScheduleCloud;
  const say = (message) => (typeof toast === "function" ? toast(message) : null);

  function termName(term) {
    const match = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall)$/);
    return match ? `${match[2]} ${match[1]}` : "";
  }
  function sizeLabel(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return "";
    return n >= MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
  }
  function dateLabel(iso) {
    const date = new Date(`${iso}T12:00:00`);
    return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  const fileTitle = (file) => String(file.name || "Shared PDF").replace(/\.pdf$/i, "");
  // Catalog titles arrive in capitals ("THE SCIENCE OF PSYCHOLOGY"); show them in title case.
  const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);
  function courseTitleCase(title) {
    const text = String(title || "").trim();
    if (!text || text !== text.toUpperCase()) return text;
    return text.toLowerCase().replace(/[a-z][a-z'’]*/g, (word, at) => (at > 0 && SMALL_WORDS.has(word) ? word : word[0].toUpperCase() + word.slice(1)))
      .replace(/\b(Ii|Iii|Iv|Vi|Vii|Ai|Us|Uk|Eu)\b/g, (word) => word.toUpperCase());
  }

  function takedownHref(course, file) {
    const subject = `Removal request: ${course} — ${fileTitle(file)}`;
    const body = `I am the instructor (or rights holder) of this file and ask that it be removed from Antivergil.\n\nCourse: ${course}\nFile: ${fileTitle(file)}\nFile ID: ${file.id}\n\nName and role:\n`;
    return `mailto:${TAKEDOWN}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  /* ---------- What the AI read out of a syllabus ---------- */

  function factsHTML(file, course) {
    const facts = file.facts || {};
    const grading = Array.isArray(facts.grading) ? facts.grading : [];
    const exams = Array.isArray(facts.exams) ? facts.exams : [];
    const books = Array.isArray(facts.textbooks) ? facts.textbooks : [];
    const total = grading.reduce((sum, row) => sum + (Number(row.weight) || 0), 0) || 100;
    const parts = [];
    if (facts.summary) parts.push(`<p class="syl-summary">${h(facts.summary)}</p>`);
    if (grading.length) {
      parts.push(`<div class="syl-block"><h5>Grading</h5>
        <div class="syl-bar" role="img" aria-label="${h(grading.map((row) => `${row.item} ${row.weight}%`).join(", "))}">
          ${grading.map((row, i) => `<span style="flex:${Number(row.weight) / total};background:${SEGMENT_COLORS[i % SEGMENT_COLORS.length]}" title="${h(row.item)} · ${h(row.weight)}%"></span>`).join("")}
        </div>
        <ul class="syl-legend">${grading.map((row, i) => `<li><i style="background:${SEGMENT_COLORS[i % SEGMENT_COLORS.length]}"></i>${h(row.item)} <b>${h(row.weight)}%</b></li>`).join("")}</ul>
      </div>`);
    }
    if (exams.length) {
      const today = todayKey();
      const upcoming = exams.filter((exam) => exam.date && exam.date >= today && !examInCalendar(course, exam));
      parts.push(`<div class="syl-block"><h5>Exams</h5><ul class="syl-exams">${exams.map((exam, i) => `<li>
          <span><b>${h(exam.name)}</b>${exam.date ? ` · ${h(dateLabel(exam.date))}` : exam.when ? ` · ${h(exam.when)}` : ""}</span>
          ${!exam.date ? "" : examInCalendar(course, exam)
            ? '<span class="syl-cal is-added">In calendar</span>'
            : `<button type="button" class="syl-cal" data-syl-cal="${i}" data-file="${h(file.id)}">Add to calendar</button>`}
        </li>`).join("")}</ul>${upcoming.length > 1 ? `<button type="button" class="syl-cal syl-cal-all" data-syl-cal-all data-file="${h(file.id)}">Add all ${upcoming.length} upcoming dates</button>` : ""}</div>`);
    }
    if (facts.hoursPerWeek || facts.workload) {
      parts.push(`<div class="syl-block"><h5>Workload</h5><p>${facts.hoursPerWeek ? `<b>~${h(facts.hoursPerWeek)} h/week</b>${facts.hoursEstimated ? " <small>AI estimate</small>" : ""}${facts.workload ? " · " : ""}` : ""}${h(facts.workload || "")}</p></div>`);
    }
    if (books.length) parts.push(`<div class="syl-block"><h5>Textbooks</h5><ul class="syl-books">${books.map((book) => `<li>${h(book)}</li>`).join("")}</ul></div>`);
    if (!parts.length) return "";
    return `<div class="syl-facts" data-course="${h(course)}">${parts.join("")}
      <small class="syl-note">Read from the PDF by AI. Check the file itself before relying on a date or weight.</small></div>`;
  }

  function todayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function examInCalendar(course, exam) {
    try { return Boolean(window.AntivergilCalendarAI?.hasSyllabusExam?.(course, exam)); }
    catch { return false; }
  }

  /** Add exams from one syllabus to the calendar (already-added ones are skipped). Returns true if any were added. */
  async function addExamsToCalendar(file, exams, course) {
    const calendar = window.AntivergilCalendarAI;
    if (!calendar?.addSyllabusExams || !exams.length) return false;
    try {
      const result = await calendar.addSyllabusExams(exams.map((exam) => ({ course, name: exam.name, date: exam.date, when: exam.when || "" })));
      say(result.added
        ? `${result.added === 1 ? "Exam" : `${result.added} exam dates`} added to your calendar.`
        : "Already in your calendar.");
      return result.added > 0;
    } catch (error) {
      say(error.message || "The exam could not be added.");
      return false;
    }
  }

  /* ---------- Upload: drop a PDF, the AI does the rest ---------- */

  function guessKind(name) {
    const text = String(name || "").toLowerCase();
    if (/syllab|course info|course outline/.test(text)) return "syllabus";
    if (/midterm|final|exam|quiz/.test(text) && !/review|guide|practice sol/.test(text)) return "exam";
    if (/review|study guide|cheat|practice/.test(text)) return "study_guide";
    if (/notes|lecture|slides/.test(text)) return "notes";
    return "auto";
  }

  function readBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.onerror = () => reject(new Error("The file could not be read."));
      reader.readAsDataURL(file);
    });
  }

  /** Uploads one PDF to a course. Fields left empty are filled in from the AI's read of the file. */
  async function uploadCourseFile({ course, file, kind = "auto", title = "", term = "", instructor = "", courseTitle = "", department = "" }) {
    const limit = kind === "syllabus" || kind === "auto" ? 3 * MB : MB;
    if (!file || !/\.pdf$/i.test(file.name) && file.type !== "application/pdf") throw new Error("Choose a PDF.");
    if (file.size > limit) throw new Error(limit > MB ? "A syllabus can be up to 3 MB." : "This type of file can be up to 1 MB. Choose Syllabus or Auto for larger syllabi.");
    const cleanTitle = String(title || "").trim().replace(/[\\/\x00-\x1f]/g, "-").replace(/\.pdf$/i, "").slice(0, 145).trim();
    const fallback = file.name.replace(/[\\/\x00-\x1f]/g, "-").replace(/\.pdf$/i, "").slice(0, 145).trim() || "Course file";
    const content = await readBase64(file);
    const result = await cloud().courseCommunity(user(), course, {
      method: "PUT",
      files: true,
      body: {
        name: `${cleanTitle || fallback}.pdf`,
        autoTitle: !cleanTitle,
        content,
        kind,
        term,
        instructor,
        courseTitle,
        department,
      },
    });
    // The AI orb celebrates points earned.
    if (Number(result?.awarded) > 0) document.dispatchEvent(new CustomEvent("antivergil-points", { detail: { points: Number(result.awarded), reason: "upload" } }));
    return result;
  }

  function uploadResultMessage(result) {
    const kind = KIND_LABEL[result.kind] || "File";
    const parts = [`Filed as ${kind.toLowerCase()}${result.term ? ` · ${termName(result.term)}` : ""}${result.instructor ? ` · ${result.instructor}` : ""}.`];
    if (result.awarded > 0) parts.push(`+${result.awarded} point${result.awarded === 1 ? "" : "s"}${result.asks > 0 ? `, including ${Math.min(result.asks, result.awarded - 3)} for the student${result.asks === 1 ? "" : "s"} who asked` : ""}${Number.isFinite(result.points) ? ` · ${result.points} total` : ""}.`);
    else if (result.duplicate) parts.push("This syllabus was already shared for that term and instructor, so it earns no points.");
    if (result.notified > 0) parts.push(`${result.notified} student${result.notified === 1 ? " who asked was" : "s who asked were"} told.`);
    return parts.join(" ");
  }

  function failureMessage(error) {
    if (error.code === "FILE_PERSONAL_INFO") return ["File not uploaded", error.message, "Black out names, IDs and grades, then upload again."];
    if (error.code === "FILE_BLOCKED") return ["File not uploaded", error.message, ""];
    if (error.code === "UPLOADS_MUTED") return ["Uploads temporarily paused", error.message, ""];
    return ["Upload failed", error.message || "Try again.", "Nothing was added."];
  }

  function statusCard(host, state, title, message = "", detail = "") {
    if (!host) return;
    host.dataset.state = state;
    host.innerHTML = `<div class="course-status-card"><strong>${h(title)}</strong>${message ? `<span>${h(message)}</span>` : ""}${detail ? `<small>${h(detail)}</small>` : ""}</div>`;
  }

  function dropZoneHTML({ withCourse = false, compact = false, row = false } = {}) {
    return `<form class="syl-drop" data-syl-drop novalidate>
      <label class="syl-drop-zone">
        <input type="file" name="pdf" accept=".pdf,application/pdf">
        ${row || compact ? `<span class="syl-row-plus" aria-hidden="true">${icon("plus")}</span>` : `<span class="syl-drop-icon" aria-hidden="true">PDF</span>`}
        <span class="syl-drop-text">${row ? `<strong>Share a PDF</strong>
        <small>Drop one here. The AI files it; a new syllabus earns 3 points.</small>` : compact ? `<strong>Share a PDF</strong>
        <small>Drop it here · syllabi earn 3–10 points</small>` : `<strong>Drop a PDF here, or click to choose</strong>
        <small>The AI files it for you: type, title, term and instructor. A new syllabus earns 3 points.</small>`}</span>
      </label>
      <div class="syl-drop-details" hidden>
        <div class="syl-drop-file"><span class="syl-drop-icon" aria-hidden="true">PDF</span><b data-syl-name></b><small data-syl-size></small><button type="button" class="syl-link" data-syl-clear>Change</button></div>
        ${withCourse ? `<label class="syl-field syl-course-field"><span>Course</span><input name="course" list="syl-course-codes" autocomplete="off" placeholder="e.g. COMS W4111" required><small data-syl-course-hint></small></label>` : ""}
        <div class="syl-fields">
          <label class="syl-field"><span>Type</span><select name="kind"><option value="auto">Let the AI decide</option>${KINDS.map(([value, label]) => `<option value="${value}">${label}</option>`).join("")}</select></label>
          <label class="syl-field"><span>Title</span><input name="title" maxlength="145" autocomplete="off" placeholder="Leave blank: the AI names it"></label>
        </div>
        <details class="syl-more"><summary>Term and instructor (optional, read from the PDF)</summary>
          <div class="syl-fields">
            <label class="syl-field"><span>Term</span><input name="term" placeholder="Fall 2026" autocomplete="off"></label>
            <label class="syl-field"><span>Instructor</span><input name="instructor" placeholder="As on the syllabus" autocomplete="off"></label>
          </div>
        </details>
        <p class="syl-drop-rules">Course materials are reviewed against the course's subject. Files that show a student's grades, ID or contact details are turned away.</p>
        <button class="btn primary" type="submit">Upload</button>
      </div>
    </form>`;
  }

  /** Wires a drop zone. onFile(file) can prefill fields; onSubmit(fields) does the upload. */
  function bindDropZone(form, { onFile, onSubmit }) {
    const input = form.querySelector('input[type="file"]');
    const zone = form.querySelector(".syl-drop-zone");
    const details = form.querySelector(".syl-drop-details");
    let chosen = null;
    const choose = async (file) => {
      if (!file) return;
      chosen = file;
      zone.hidden = true;
      details.hidden = false;
      form.querySelector("[data-syl-name]").textContent = file.name;
      form.querySelector("[data-syl-size]").textContent = sizeLabel(file.size);
      form.elements.kind.value = guessKind(file.name);
      await onFile?.(file, form);
    };
    const clear = () => {
      chosen = null;
      form.reset();
      zone.hidden = false;
      details.hidden = true;
    };
    input.addEventListener("change", () => choose(input.files[0]));
    for (const type of ["dragenter", "dragover"]) zone.addEventListener(type, (event) => { event.preventDefault(); zone.classList.add("is-over"); });
    for (const type of ["dragleave", "drop"]) zone.addEventListener(type, () => zone.classList.remove("is-over"));
    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      const file = [...(event.dataTransfer?.files || [])].find((item) => /\.pdf$/i.test(item.name) || item.type === "application/pdf");
      if (file) choose(file);
      else say("Drop a PDF file.");
    });
    form.querySelector("[data-syl-clear]").addEventListener("click", clear);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!chosen) return;
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        const ok = await onSubmit({
          file: chosen,
          kind: form.elements.kind.value,
          title: form.elements.title.value,
          term: form.elements.term.value,
          instructor: form.elements.instructor.value,
          course: form.elements.course?.value || "",
        });
        if (ok !== false) clear();
      } finally {
        submit.disabled = false;
      }
    });
    return { choose, clear };
  }

  /* ---------- Reading a dropped PDF in the browser, to find its course ---------- */

  let pdfjsPromise = null;
  async function firstPagesText(file, pages = 2) {
    pdfjsPromise ||= import("/assets/pdf.min.mjs").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = "/assets/pdf.worker.min.mjs";
      return pdfjs;
    });
    const pdfjs = await pdfjsPromise;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    try {
      const out = [];
      for (let n = 1; n <= Math.min(doc.numPages, pages); n += 1) {
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        out.push(content.items.map((item) => item.str).join(" "));
        page.cleanup();
      }
      return out.join("\n");
    } finally {
      doc.destroy();
    }
  }

  let catalog = null;
  async function courseCatalog() {
    if (catalog) return catalog;
    const index = typeof loadCourseHistoryIndex === "function" ? await loadCourseHistoryIndex().catch(() => null) : null;
    const rows = (index?.courses || []).filter((row) => Array.isArray(row));
    const byKey = new Map();
    for (const row of rows) {
      const [code, title, deptCode, deptName] = row;
      const number = String(code).match(/(\d{4})[A-Z]?$/)?.[1];
      const entry = { code, title, deptCode, deptName };
      for (const key of [String(code).replace(/\s+/g, ""), `${deptCode}${number}`]) {
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(entry);
      }
    }
    catalog = { rows, byKey, byCode: new Map(rows.map((row) => [row[0], { code: row[0], title: row[1], deptCode: row[2], deptName: row[3] }])) };
    return catalog;
  }

  /** Course codes written in the text ("COMS W4111", "COMS 4111", "ECON UN1105"), matched to the catalog. */
  async function detectCourses(text, fileName = "") {
    const { byKey } = await courseCatalog();
    // A full code written in the PDF ("PSYC UN1001") wins; a bare "PSYC 1001" or a file name only
    // suggests every catalog course with that department and number.
    const exact = new Map();
    const loose = new Map();
    const pattern = /\b([A-Z]{4})[\s-]?([A-Z]{1,2})?[\s-]?(\d{4})[A-Z]?\b/g;
    for (const source of [String(text || ""), String(fileName).toUpperCase().replace(/[_]/g, " ")]) {
      for (const [, dept, prefix = "", number] of source.matchAll(pattern)) {
        const precise = prefix ? byKey.get(`${dept}${prefix}${number}`) : null;
        for (const hit of precise || []) exact.set(hit.code, hit);
        if (!precise) for (const hit of byKey.get(`${dept}${number}`) || []) loose.set(hit.code, hit);
      }
    }
    const found = exact.size ? [...exact.values()] : [...loose.values()];
    return found.slice(0, 4);
  }

  /* ---------- The Materials tab in the course popup ---------- */

  function bindCourseFiles(host, { code, section = "", term = "", title = "", department = "", instructor = "" }) {
    if (!host) return;
    const next = encodeURIComponent(typeof coursePermalink === "function" ? coursePermalink(code, term, section) : location.pathname);
    if (!cloud()?.enabled || !user()) {
      host.innerHTML = `<div class="course-files-access">
        <div><strong>Sign in to access course files</strong><p>Read the syllabus, download materials or share a PDF with other students.</p></div>
        <a class="btn primary" href="/login/?next=${next}">Sign in</a>
      </div>`;
      return;
    }
    // One grouped list, as in iOS Settings: the syllabus request, the files, then a row to share one.
    host.innerHTML = `<div class="syl-group">
        <div class="syl-request" data-syl-request hidden></div>
        <ul class="syl-files" data-syl-list><li class="course-files-empty">Loading files…</li></ul>
        ${dropZoneHTML({ row: true })}
      </div>
      <div role="status" aria-live="polite" data-syl-status></div>`;
    const list = host.querySelector("[data-syl-list]");
    const status = host.querySelector("[data-syl-status]");
    const requestHost = host.querySelector("[data-syl-request]");
    let files = [];
    let unlocked = true;
    let lastResult = null;
    const call = (method, body, id) => cloud().courseCommunity(user(), code, { method, body, id, files: true });

    function render(result) {
      lastResult = result;
      files = result.files || [];
      unlocked = Number(result.points) > 0;
      const syllabi = files.filter((file) => file.kind === "syllabus");
      list.innerHTML = files.map((file, index) => {
        const isSyllabus = file.kind === "syllabus";
        const meta = file.unread ? "The AI is reading this file…" : [KIND_LABEL[file.kind] || "PDF", termName(file.term), file.instructor, file.pageCount ? `${file.pageCount} pp.` : "", sizeLabel(file.byteSize)].filter(Boolean).join(" · ");
        const facts = isSyllabus ? factsHTML(file, code) : "";
        return `<li class="syl-file${isSyllabus ? " is-syllabus" : ""}" data-kind="${h(file.kind || "file")}">
          <div class="syl-file-row">
            <button class="course-file-download${unlocked ? "" : " is-locked"}" type="button" data-download="${h(file.id)}" title="${unlocked ? `Download ${h(file.name)}` : "Upload a course PDF to unlock downloads"}"${unlocked ? "" : ' disabled aria-disabled="true"'}>
              <span class="course-file-icon" aria-hidden="true">${icon(isSyllabus ? "syllabus" : "page")}</span>
              <span class="course-file-copy"><strong>${h(fileTitle(file))}</strong><small>${h(unlocked ? meta : "Upload to unlock download")}</small></span>
              <span class="syl-row-end" aria-hidden="true">${icon(unlocked ? "download" : "lock")}</span>
            </button>
            ${file.own ? `<button class="course-file-remove" type="button" data-remove="${h(file.id)}">Remove</button>` : ""}
          </div>
          ${facts ? `<details class="syl-facts-wrap"${index === 0 ? " open" : ""}><summary>What's in this syllabus</summary>${facts}</details>` : ""}
          ${isSyllabus ? `<a class="syl-takedown" href="${takedownHref(code, file)}">Instructor? Request removal</a>` : ""}
        </li>`;
      }).join("") || '<li class="course-files-empty">No files shared yet</li>';
      // No syllabus yet: ask for one, and see how many others did.
      requestHost.hidden = syllabi.length > 0;
      if (!syllabi.length) {
        const others = Math.max(0, (Number(result.syllabusRequests) || 0) - (result.syllabusRequested ? 1 : 0));
        const reward = Number(result.syllabusReward) || 3;
        requestHost.innerHTML = `<div><strong>No syllabus yet</strong><span>${others ? `${others} other student${others === 1 ? " has" : "s have"} asked · sharing it pays ${reward} points` : "Ask for it and we'll message you when someone shares one."}</span></div>
          <button type="button" class="syl-text-btn${result.syllabusRequested ? " is-on" : ""}" data-syl-ask="${result.syllabusRequested ? "off" : "on"}">${result.syllabusRequested ? "Asked · Undo" : "Ask for it"}</button>`;
      }
      const dropHelp = host.querySelector(".syl-group .syl-drop-zone small");
      if (dropHelp) dropHelp.textContent = syllabi.length || !(Number(result.syllabusReward) > 3)
        ? "Drop one here. The AI files it; a new syllabus earns 3 points."
        : `Drop one here. The AI files it; the syllabus earns ${result.syllabusReward} points.`;
      if (!unlocked && files.length) statusCard(status, "info", "Downloads locked", "Upload a course PDF to unlock downloads. Uploading does not use points.");
      const unread = files.filter((file) => file.unread);
      if (unread.length) {
        Promise.allSettled(unread.map((file) => readOldFile(code, file.id))).then((done) => {
          if (done.some((item) => item.status === "fulfilled" && item.value) && host.isConnected) load();
        });
      }
    }
    async function load() {
      try { render(await call("GET")); }
      catch (error) {
        if (error.status === 401) { bindCourseFiles(host, { code, section, term, title, department, instructor }); return; }
        list.innerHTML = `<li class="course-files-empty">${h(error.message || "Files could not be loaded.")}</li>`;
      }
    }

    bindDropZone(host.querySelector("[data-syl-drop]"), {
      onSubmit: async (fields) => {
        statusCard(status, "busy", "Reading your PDF", "The AI is checking it and filing it. This takes up to a minute; no points are used.");
        try {
          const result = await uploadCourseFile({ course: code, ...fields, courseTitle: title, department });
          forgetTermFacts(code);
          await load();
          statusCard(status, "success", result.kind === "syllabus" ? "Syllabus added" : "File added", uploadResultMessage(result));
          return true;
        } catch (error) {
          const [heading, message, detail] = failureMessage(error);
          statusCard(status, "error", heading, message, detail);
          return false;
        }
      },
    });

    host.addEventListener("click", async (event) => {
      const cal = event.target.closest("[data-syl-cal], [data-syl-cal-all]");
      if (cal) {
        const file = files.find((item) => item.id === cal.dataset.file);
        const exams = (file?.facts?.exams || []).filter((exam) => exam?.date);
        const today = todayKey();
        const chosen = cal.hasAttribute("data-syl-cal-all")
          ? exams.filter((exam) => exam.date >= today)
          : [file?.facts?.exams?.[Number(cal.dataset.sylCal)]].filter((exam) => exam?.date);
        cal.disabled = true;
        if (await addExamsToCalendar(file, chosen, code) && lastResult && host.isConnected) render(lastResult);
        else cal.disabled = false;
        return;
      }
      const ask = event.target.closest("[data-syl-ask]");
      if (ask) {
        ask.disabled = true;
        try {
          await call("PUT", { action: "syllabus-request", on: ask.dataset.sylAsk === "on" });
          await load();
          if (ask.dataset.sylAsk === "on") say("We'll message you when a syllabus is shared.");
        } catch (error) { statusCard(status, "error", "Request not saved", error.message); }
        return;
      }
      const action = event.target.closest("[data-remove], [data-download]");
      if (!action || action.disabled) return;
      action.disabled = true;
      try {
        if (action.hasAttribute("data-remove")) {
          const result = await call("DELETE", undefined, action.dataset.remove);
          await load();
          const reversed = Number(result?.reversed) || 0;
          statusCard(status, "success", "File removed", `${reversed ? `Same-day upload reversed: −${reversed} point${reversed === 1 ? "" : "s"}. ` : ""}${Number.isFinite(result?.points) ? `${result.points} total.` : ""}`);
        } else {
          await downloadFile(code, action.dataset.download);
        }
      } catch (error) { statusCard(status, "error", "That didn't work", error.message); }
      finally { action.disabled = false; }
    });
    load();
  }

  // Files shared before the library existed were never read. The first student to see one has it
  // read now, one file at a time; each file is asked for once per page visit.
  const oldReads = new Map();
  let oldReadQueue = Promise.resolve();
  function readOldFile(course, id) {
    if (oldReads.has(id)) return oldReads.get(id);
    const job = oldReadQueue.then(async () => {
      const { byCode } = await courseCatalog().catch(() => ({ byCode: new Map() }));
      const entry = byCode.get(course);
      const result = await cloud().courseCommunity(user(), course, {
        method: "PUT",
        files: true,
        body: { action: "read-file", fileId: id, courseTitle: entry?.title || "", department: entry?.deptName || "" },
      });
      return result?.file || null;
    });
    oldReadQueue = job.catch(() => null);
    oldReads.set(id, job);
    return job;
  }

  async function downloadFile(course, id) {
    const file = await cloud().courseCommunity(user(), course, { method: "GET", id, files: true });
    const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(file.content), (char) => char.charCodeAt(0))], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  /* ---------- The library page, /syllabi/ ---------- */

  const library = { root: null, filters: { q: "", dept: "", term: "", kind: "syllabus" }, view: "", results: [], facets: null, offset: 0, hasMore: false, seq: 0,
    wanted: { rows: null, rule: null, titles: null, loading: false, error: "", seq: 0 } };

  function readFilters() {
    const params = new URLSearchParams(location.search);
    library.filters = {
      q: params.get("q") || "",
      dept: (params.get("dept") || "").toUpperCase(),
      term: params.get("term") || "",
      kind: params.get("kind") || "syllabus",
    };
    library.view = params.get("view") === "wanted" ? "wanted" : "";
  }
  function libraryPath() {
    if (library.view === "wanted") return "/syllabi/?view=wanted";
    const params = new URLSearchParams();
    const { q, dept, term, kind } = library.filters;
    if (q) params.set("q", q);
    if (dept) params.set("dept", dept);
    if (term) params.set("term", term);
    if (kind && kind !== "syllabus") params.set("kind", kind);
    const query = params.toString();
    return `/syllabi/${query ? `?${query}` : ""}`;
  }

  function snippetHTML(snippet) {
    return h(snippet || "").replace(/&lt;&lt;/g, "<mark>").replace(/&gt;&gt;/g, "</mark>");
  }

  const ICONS = {
    syllabus: '<path d="M6 2.5h5.5L15 6v11.5H6z"/><path d="M11.5 2.5V6H15M8.5 10h4M8.5 13h4"/>',
    notes: '<path d="M4 16.5 5 13l8.5-8.5 2.5 2.5L7.5 15.5z"/><path d="M11.5 6.5 14 9"/>',
    study_guide: '<path d="M6 2.5h8v15l-4-3-4 3z"/>',
    exam: '<path d="M6 2.5h8.5v15H6z"/><path d="m8.5 10 1.5 1.5 3-3"/>',
    all: '<path d="M3.5 6.5 10 3l6.5 3.5L10 10z"/><path d="m3.5 10 6.5 3.5 6.5-3.5M3.5 13.5 10 17l6.5-3.5"/>',
    grade: '<circle cx="10" cy="10" r="6.5"/><path d="M10 3.5V10l4.6 4.6"/>',
    calendar: '<rect x="3.5" y="4.5" width="13" height="12" rx="2.5"/><path d="M3.5 8.5h13M7 3v3M13 3v3"/>',
    book: '<path d="M4 4.5c2.5-1 4.5-.5 6 1 1.5-1.5 3.5-2 6-1v11c-2.5-1-4.5-.5-6 1-1.5-1.5-3.5-2-6-1z"/><path d="M10 5.5v11"/>',
    page: '<path d="M6 2.5h5.5L15 6v11.5H6z"/><path d="M11.5 2.5V6H15"/>',
    open: '<path d="M8 4.5H4.5v11h11V12M11 3.5h5.5V9M16.5 3.5 9 11"/>',
    download: '<path d="M10 3.5v9M6 9l4 4 4-4M4 16.5h12"/>',
    plus: '<path d="M10 4v12M4 10h12"/>',
    lock: '<rect x="4.5" y="9" width="11" height="8" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 20 20" aria-hidden="true">${ICONS[name] || ICONS.all}</svg>`;

  // Where an exam falls in its term, from 0 (first day) to 1 (last day of finals).
  const TERM_SPAN = { Spring: ["01-20", "05-15"], Summer: ["05-26", "08-14"], Fall: ["09-02", "12-22"] };
  function termRange(term, exams) {
    let match = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall)$/);
    if (!match) {
      const first = exams.find((exam) => /^\d{4}-\d{2}-\d{2}$/.test(exam.date || ""));
      if (!first) return null;
      const month = Number(first.date.slice(5, 7));
      match = [null, first.date.slice(0, 4), month <= 5 ? "Spring" : month <= 8 ? "Summer" : "Fall"];
    }
    const [from, to] = TERM_SPAN[match[2]];
    return { start: Date.parse(`${match[1]}-${from}T00:00:00`), end: Date.parse(`${match[1]}-${to}T23:59:59`) };
  }
  function examPosition(exam, index, count, range) {
    if (range && /^\d{4}-\d{2}-\d{2}$/.test(exam.date || "")) {
      const at = (Date.parse(`${exam.date}T12:00:00`) - range.start) / (range.end - range.start);
      if (at >= -0.05 && at <= 1.05) return Math.min(1, Math.max(0, at));
    }
    const text = `${exam.name} ${exam.when}`;
    if (/final/i.test(text)) return 0.97;
    const week = text.match(/week\s*(\d{1,2})/i);
    if (week) return Math.min(0.95, Math.max(0.03, (Number(week[1]) - 0.5) / 15));
    return (index + 1) / (count + 1);
  }
  function monthTicks(range) {
    if (!range) return "";
    const ticks = [];
    const date = new Date(range.start);
    date.setDate(1);
    for (date.setMonth(date.getMonth() + 1); date.getTime() < range.end; date.setMonth(date.getMonth() + 1)) {
      ticks.push(`<i class="syl-tick" style="left:${(((date.getTime() - range.start) / (range.end - range.start)) * 100).toFixed(1)}%"></i>`);
    }
    const now = Date.now();
    if (now > range.start && now < range.end) {
      ticks.push(`<i class="syl-today" style="left:${(((now - range.start) / (range.end - range.start)) * 100).toFixed(1)}%" data-tip="Today"></i>`);
    }
    return ticks.join("");
  }

  function gradingBar(grading) {
    if (!grading.length) return `<div class="syl-bar is-card is-empty" data-tip="No grading breakdown in this file" role="img" aria-label="No grading breakdown"></div>`;
    const label = grading.map((row) => `${row.item} ${row.weight}%`).join(", ");
    return `<div class="syl-bar is-card" role="img" aria-label="Grading: ${h(label)}">${grading.map((row, i) =>
      `<span style="flex:${Number(row.weight)};--c:${SEGMENT_COLORS[i % SEGMENT_COLORS.length]}" data-tip="${h(row.item)} · ${h(row.weight)}%"></span>`).join("")}</div>`;
  }

  function examTrack(file, exams) {
    const range = termRange(file.term, exams);
    if (!exams.length) return `<div class="syl-track is-empty" data-tip="No exams listed in this file" role="img" aria-label="No exams listed">${monthTicks(range)}</div>`;
    const label = exams.map((exam) => `${exam.name} ${exam.date ? dateLabel(exam.date) : exam.when || ""}`.trim()).join(", ");
    return `<div class="syl-track" role="img" aria-label="Exams: ${h(label)}">${monthTicks(range)}${exams.map((exam, i) => {
      const at = examPosition(exam, i, exams.length, range);
      const when = exam.date ? dateLabel(exam.date) : exam.when || "Date not given";
      return `<i class="syl-exam${/final/i.test(exam.name) ? " is-final" : ""}" style="left:${(at * 100).toFixed(1)}%" data-tip="${h(exam.name)} · ${h(when)}"></i>`;
    }).join("")}</div>`;
  }

  function workloadGauge(facts) {
    const hours = Number(facts.hoursPerWeek) || 0;
    const level = !hours ? 0 : hours <= 3 ? 1 : hours <= 6 ? 2 : hours <= 9 ? 3 : hours <= 12 ? 4 : 5;
    const tip = hours ? `About ${hours} hours a week${facts.hoursEstimated ? " (AI estimate)" : ""}${facts.workload ? ` · ${facts.workload}` : ""}` : facts.workload || "Weekly hours not given";
    return `<span class="syl-stat syl-gauge${level ? "" : " is-empty"}" data-tip="${h(tip)}" aria-label="${h(tip)}" role="img">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= level ? "is-on" : ""}" style="height:${4 + n * 2}px"></i>`).join("")}</span>`;
  }

  function resultHTML(file) {
    const facts = file.facts || {};
    const grading = Array.isArray(facts.grading) ? facts.grading : [];
    const exams = Array.isArray(facts.exams) ? facts.exams : [];
    const books = Array.isArray(facts.textbooks) ? facts.textbooks : [];
    const title = courseTitleCase(file.courseTitle) || fileTitle(file);
    const who = [termName(file.term), file.instructor].filter(Boolean).join(" · ");
    const pages = Number(file.pageCount) || 0;
    return `<article class="syl-card${file.unread ? " is-reading" : ""}" data-kind="${h(file.kind)}">
      <p class="syl-card-kicker"><button type="button" data-syl-open="${h(file.course)}">${h(file.course)}</button><span${file.unread ? ' data-tip="The AI is reading this file for the first time"' : ""}>${file.unread ? "Reading…" : h(KIND_LABEL[file.kind] || "File")}</span></p>
      <h3 title="${h(file.name)}">${h(title)}</h3>
      <p class="syl-card-meta">${h(who) || "&nbsp;"}</p>
      ${file.snippet ? `<p class="syl-snippet">…${snippetHTML(file.snippet)}…</p>` : ""}
      <div class="syl-viz">
        <span class="syl-viz-icon" data-tip="Grading">${icon("grade")}</span>${gradingBar(grading)}
        <span class="syl-viz-icon" data-tip="Exams across the term">${icon("calendar")}</span>${examTrack(file, exams)}
      </div>
      <footer>
        ${workloadGauge(facts)}
        <span class="syl-stat${books.length ? "" : " is-empty"}" data-tip="${h(books.length ? books.join("\n") : "No textbooks listed")}">${icon("book")}<b>${books.length || "–"}</b></span>
        <span class="syl-stat${pages ? "" : " is-empty"}" data-tip="${pages ? `${pages} page${pages === 1 ? "" : "s"}` : "Page count unknown"}">${icon("page")}<b>${pages || "–"}</b></span>
        <span class="syl-card-actions">
          <button type="button" class="syl-icon-btn" data-syl-open="${h(file.course)}" data-tip="Open the course" aria-label="Open ${h(file.course)}">${icon("open")}</button>
          <button type="button" class="syl-icon-btn is-dark" data-syl-get="${h(file.id)}" data-course="${h(file.course)}" data-tip="Download the PDF" aria-label="Download ${h(fileTitle(file))}">${icon("download")}</button>
        </span>
      </footer>
    </article>`;
  }

  // One floating label for every chart part on the page.
  function bindTips(root) {
    const tip = document.createElement("div");
    tip.className = "syl-tip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    document.body.appendChild(tip);
    let current = null;
    const show = (target) => {
      current = target;
      tip.textContent = target.dataset.tip;
      tip.hidden = false;
      const box = target.getBoundingClientRect();
      const width = tip.offsetWidth;
      const left = Math.min(window.innerWidth - width - 8, Math.max(8, box.left + box.width / 2 - width / 2));
      const above = box.top - tip.offsetHeight - 8;
      tip.style.left = `${left}px`;
      tip.style.top = `${above > 8 ? above : box.bottom + 8}px`;
    };
    const hide = () => { current = null; tip.hidden = true; };
    root.addEventListener("pointerover", (event) => {
      const target = event.target.closest("[data-tip]");
      if (target && root.contains(target)) { if (target !== current) show(target); } else if (current) hide();
    });
    root.addEventListener("pointerleave", hide);
    root.addEventListener("focusin", (event) => { const target = event.target.closest("[data-tip]"); if (target) show(target); });
    root.addEventListener("focusout", hide);
    window.addEventListener("scroll", hide, { passive: true, capture: true });
  }

  function sideRow({ attr, value, label, count = "", active = false, iconName = "", tip = "" }) {
    return `<button type="button" ${attr}="${h(value)}" class="syl-row${active ? " is-active" : ""}"${active ? ' aria-current="true"' : ""}${tip ? ` data-tip="${h(tip)}"` : ""}>
      ${iconName ? icon(iconName) : ""}<span>${h(label)}</span>${count !== "" ? `<em>${h(count)}</em>` : ""}
    </button>`;
  }

  function renderLibrary() {
    const root = library.root;
    if (!root) return;
    const { q, dept, term, kind } = library.filters;
    const facets = library.facets || { kinds: {}, terms: [], depts: [], wanted: [], myRequests: [] };
    const syllabusCount = facets.kinds?.syllabus?.files || 0;
    const courseCount = facets.kinds?.syllabus?.courses || 0;
    const countEl = root.querySelector("[data-syl-count]");
    if (countEl) countEl.textContent = library.facets
      ? `${syllabusCount} ${syllabusCount === 1 ? "syllabus" : "syllabi"} · ${courseCount} course${courseCount === 1 ? "" : "s"}`
      : "";
    const count = (value) => (!library.facets ? "" : value === "all"
      ? Object.values(facets.kinds || {}).reduce((sum, row) => sum + row.files, 0)
      : facets.kinds?.[value]?.files || 0);
    root.querySelector("[data-syl-kinds]").innerHTML = [["syllabus", "Syllabi"], ["notes", "Notes"], ["study_guide", "Study guides"], ["exam", "Past exams"], ["all", "All files"]]
      .map(([value, label]) => sideRow({ attr: "data-syl-kind", value, label, count: count(value), active: !library.view && kind === value, iconName: value })).join("");
    const depts = facets.depts || [];
    const deptList = [...depts, ...(dept && !depts.some((row) => row.dept === dept) ? [{ dept, files: "" }] : [])];
    root.querySelector("[data-syl-depts]").innerHTML = sideRow({ attr: "data-syl-dept", value: "", label: "All departments", active: !dept })
      + deptList.map((row) => sideRow({ attr: "data-syl-dept", value: row.dept, label: row.dept, count: row.files, active: row.dept === dept })).join("");
    root.querySelector("[data-syl-terms]").innerHTML = sideRow({ attr: "data-syl-term", value: "", label: "Any term", active: !term })
      + (facets.terms || []).map((value) => sideRow({ attr: "data-syl-term", value, label: termName(value), active: value === term })).join("");
    const wanted = facets.wanted || [];
    root.querySelector("[data-syl-wanted-wrap]").hidden = !wanted.length;
    root.querySelector("[data-syl-wanted]").innerHTML = wanted.map((row) => sideRow({ attr: "data-syl-open", value: row.course, label: row.course,
      count: `+${row.reward || 3}`, tip: `${row.requests} student${row.requests === 1 ? "" : "s"} asked · sharing it pays ${row.reward || 3} points` })).join("");
    const wantedLink = root.querySelector("[data-syl-wanted-page]");
    wantedLink.classList.toggle("is-active", library.view === "wanted");
    if (library.view === "wanted") wantedLink.setAttribute("aria-current", "page"); else wantedLink.removeAttribute("aria-current");
    const mine = facets.myRequests || [];
    root.querySelector("[data-syl-mine-wrap]").hidden = !mine.length;
    root.querySelector("[data-syl-mine]").innerHTML = mine.map((course) => sideRow({ attr: "data-syl-open", value: course, label: course })).join("");
    const top = document.getElementById("search");
    if (top && onLibrary() && document.activeElement !== top) top.value = q;
    const headingEl = root.querySelector("[data-syl-heading]");
    if (headingEl) headingEl.textContent = { syllabus: "Syllabi", notes: "Notes", study_guide: "Study guides", exam: "Past exams", all: "All files" }[kind] || "Syllabi";

    const results = root.querySelector("[data-syl-results]");
    results.classList.toggle("is-wanted", library.view === "wanted");
    if (library.view === "wanted") {
      results.innerHTML = wantedHTML();
      return;
    }
    if (library.loading && !library.results.length) {
      results.innerHTML = '<p class="syl-empty">Searching the library…</p>';
    } else if (library.error) {
      results.innerHTML = `<p class="syl-empty">${h(library.error)}</p>`;
    } else if (!library.results.length) {
      results.innerHTML = `<div class="syl-empty"><strong>${q || dept || term ? "Nothing matches yet" : "The library is just starting"}</strong>
        <span>${q || dept || term ? "Try fewer words, another term, or All files." : "Share a syllabus from one of your courses to start it off."}</span></div>`;
    } else {
      results.innerHTML = library.results.map(resultHTML).join("")
        + (library.hasMore ? '<button type="button" class="syl-pill syl-more-btn" data-syl-more>Show more</button>' : "");
    }
  }

  // Old files on this page, and a few more from anywhere, are read in the background; each card
  // updates as its file is read, then the counts refresh.
  function readLibraryUnread() {
    const targets = new Map();
    for (const file of library.results) if (file.unread) targets.set(file.id, file.course);
    for (const row of library.facets?.unread || []) targets.set(row.id, row.course);
    const fresh = [...targets].filter(([id]) => !oldReads.has(id));
    if (!fresh.length) return;
    Promise.allSettled(fresh.map(([id, course]) => readOldFile(course, id).then((file) => {
      if (!file) return;
      const index = library.results.findIndex((row) => row.id === file.id);
      if (index < 0) return;
      library.results[index] = { ...library.results[index], ...file, course: library.results[index].course };
      renderLibrary();
    }))).then(() => { if (library.root?.isConnected) searchLibrary(); });
  }

  async function searchLibrary({ append = false } = {}) {
    const seq = ++library.seq;
    library.loading = true;
    library.error = "";
    if (!append) { library.offset = 0; renderLibrary(); }
    try {
      const result = await cloud().fileLibrary(user(), { ...library.filters, offset: append ? library.offset : 0 });
      if (seq !== library.seq) return;
      library.results = append ? [...library.results, ...result.results] : result.results;
      library.hasMore = Boolean(result.hasMore);
      library.offset = library.results.length;
      if (result.facets) library.facets = result.facets;
    } catch (error) {
      if (seq !== library.seq) return;
      library.error = error.status === 401 ? "Sign in again to search the library." : error.message || "The library is unavailable right now.";
    } finally {
      if (seq === library.seq) {
        library.loading = false;
        renderLibrary();
        if (!library.error) readLibraryUnread();
      }
    }
  }

  function setFilters(patch) {
    const leaving = library.view === "wanted";
    library.view = "";
    library.filters = { ...library.filters, ...patch };
    history[leaving ? "pushState" : "replaceState"](history.state, "", libraryPath());
    searchLibrary();
  }

  /* ---------- Most wanted: the syllabi students are waiting for ---------- */

  function openWanted() {
    if (library.view !== "wanted") {
      library.view = "wanted";
      history.pushState(history.state, "", libraryPath());
    }
    renderLibrary();
    loadWanted();
    library.root?.querySelector(".syl-main")?.scrollIntoView({ block: "start" });
  }

  async function loadWanted() {
    const wanted = library.wanted;
    const seq = ++wanted.seq;
    wanted.loading = true;
    wanted.error = "";
    renderLibrary();
    try {
      const [result, catalog] = await Promise.all([
        cloud().fileLibrary(user(), { wanted: 1 }),
        courseCatalog().catch(() => null),
      ]);
      if (seq !== wanted.seq) return;
      wanted.rows = result.wanted || [];
      wanted.rule = result.rule || null;
      if (catalog) wanted.titles = catalog.byCode;
    } catch (error) {
      if (seq !== wanted.seq) return;
      wanted.error = error.status === 401 ? "Sign in again to see what students are asking for." : error.message || "Requests are unavailable right now.";
    } finally {
      if (seq === wanted.seq) {
        wanted.loading = false;
        renderLibrary();
      }
    }
  }

  function wantedHTML() {
    const wanted = library.wanted;
    const rule = wanted.rule || { base: 3, perAsk: 1, max: 10 };
    const head = `<header class="syl-wanted-head">
        <h2>Most wanted</h2>
        <p>Syllabi students are waiting for. The more students ask, the more sharing one pays.</p>
        <div class="syl-wanted-rule" aria-label="Sharing pays ${rule.base} points, plus ${rule.perAsk} for each student who asked, up to ${rule.max}">
          <span><b>${rule.base}</b> to share</span><span><b>+${rule.perAsk}</b> per ask</span><span><b>${rule.max}</b> at most</span>
        </div>
      </header>`;
    if (wanted.error) return `${head}<p class="syl-empty">${h(wanted.error)}</p>`;
    if (!wanted.rows) return `${head}<p class="syl-empty">Loading requests…</p>`;
    if (!wanted.rows.length) {
      return `${head}<div class="syl-empty"><strong>Nobody is waiting right now</strong>
        <span>When students ask for a course's syllabus in its Materials tab, the course shows up here.</span></div>`;
    }
    const most = Math.max(...wanted.rows.map((row) => row.requests));
    return `${head}<ol class="syl-wanted-list">${wanted.rows.map((row, index) => {
      const entry = wanted.titles?.get(row.course);
      const days = row.firstAsked ? Math.max(0, Math.floor((Date.now() - Date.parse(row.firstAsked)) / 86400000)) : null;
      const waiting = days == null ? "" : days < 1 ? "asked today" : `waiting ${days} day${days === 1 ? "" : "s"}`;
      const asks = `${row.requests} student${row.requests === 1 ? "" : "s"} asked`;
      return `<li class="syl-wanted-row">
        <span class="syl-wanted-rank">${index + 1}</span>
        <button type="button" class="syl-wanted-course" data-syl-open="${h(row.course)}" title="Open ${h(row.course)}">
          <strong>${h(row.course)}</strong><small>${h(courseTitleCase(entry?.title) || "")}</small>
        </button>
        <span class="syl-wanted-demand" data-tip="${h(`${asks}${waiting ? ` · ${waiting}` : ""}`)}" aria-label="${h(asks)}">
          <span class="syl-wanted-track"><i style="width:${Math.max(6, (row.requests / most) * 100).toFixed(1)}%"></i></span><b>${row.requests}</b>
        </span>
        <span class="syl-wanted-reward${row.reward >= rule.max ? " is-max" : ""}" data-tip="Share it for ${row.reward} points${row.reward >= rule.max ? " (the most a syllabus pays)" : ""}">+${row.reward}</span>
        <span class="syl-wanted-actions">
          <button type="button" class="syl-text-btn${row.mine ? " is-on" : ""}" data-syl-want="${h(row.course)}" data-on="${row.mine ? "off" : "on"}"${row.mine ? ' data-tip="You asked. Click to withdraw."' : ""}>${row.mine ? "Asked" : "Ask too"}</button>
          <button type="button" class="syl-wanted-share" data-syl-share="${h(row.course)}">${icon("plus")}<span>Share</span></button>
        </span>
      </li>`;
    }).join("")}</ol>`;
  }

  // On /syllabi/ the site's top search bar searches the library instead of the course catalog.
  const onLibrary = () => document.body?.dataset.view === "syllabi" && Boolean(library.root);
  let topSearchBound = false;
  function bindTopSearch() {
    const input = document.getElementById("search");
    if (input && document.activeElement !== input) input.value = library.filters.q || "";
    if (topSearchBound) return;
    topSearchBound = true;
    let typing = 0;
    const isTop = (event) => event.target?.id === "search" && onLibrary();
    // Capture on the document so the catalog's suggestions and Enter handling never run here.
    document.addEventListener("input", (event) => {
      if (!isTop(event)) return;
      event.stopImmediatePropagation();
      if (typeof positionSearchCaret === "function") positionSearchCaret();
      clearTimeout(typing);
      typing = setTimeout(() => setFilters({ q: event.target.value.trim() }), 350);
    }, true);
    document.addEventListener("keydown", (event) => {
      if (!isTop(event) || event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      clearTimeout(typing);
      setFilters({ q: event.target.value.trim() });
    }, true);
    document.addEventListener("focusin", (event) => { if (isTop(event)) event.stopImmediatePropagation(); }, true);
    // Leaving the library: don't carry its query into the catalog search.
    new MutationObserver(() => {
      const box = document.getElementById("search");
      if (document.body.dataset.view !== "syllabi" && box && library.filters.q && box.value.trim() === library.filters.q) {
        box.value = "";
        if (typeof positionSearchCaret === "function") positionSearchCaret();
      }
    }).observe(document.body, { attributes: true, attributeFilter: ["data-view"] });
  }

  function mountLibrary(root) {
    if (!root) return;
    readFilters();
    if (library.root === root && root.dataset.mounted === "true") {
      bindTopSearch();
      searchLibrary();
      if (library.view === "wanted") loadWanted();
      return;
    }
    library.root = root;
    root.dataset.mounted = "true";
    root.innerHTML = `<div class="syl-page">
      <div class="syl-layout">
        <aside class="syl-side" aria-label="Library filters">
          <section class="syl-share">
            <div role="status" aria-live="polite" data-syl-status></div>
            ${dropZoneHTML({ withCourse: true, compact: true })}
            <datalist id="syl-course-codes"></datalist>
          </section>
          <nav class="syl-rows" data-syl-kinds></nav>
          <p class="syl-heading">Departments</p>
          <nav class="syl-rows" data-syl-depts></nav>
          <p class="syl-heading">Terms</p>
          <nav class="syl-rows" data-syl-terms></nav>
          <div data-syl-wanted-wrap hidden><button type="button" class="syl-heading syl-heading-link" data-syl-wanted-page>Most wanted<span>See all</span><svg class="syl-chev" viewBox="0 0 8 14" aria-hidden="true"><path d="M1.5 1.5 6.5 7l-5 5.5"/></svg></button><nav class="syl-rows" data-syl-wanted></nav></div>
          <div data-syl-mine-wrap hidden><p class="syl-heading">You asked for</p><nav class="syl-rows" data-syl-mine></nav></div>
          <p class="syl-fineprint">Shared by students for studying. Instructors can ask for removal at <a href="mailto:${TAKEDOWN}">${TAKEDOWN}</a>.</p>
        </aside>
        <section class="syl-main">
          <section class="syl-results" data-syl-results aria-live="polite"></section>
        </section>
      </div>
    </div>`;
    if (!cloud()?.enabled || !user()) {
      root.querySelector(".syl-layout").innerHTML = `<div class="course-files-access"><div><strong>Sign in to use the syllabus library</strong><p>The library is open to signed-in students.</p></div><a class="btn primary" href="/login/?next=${encodeURIComponent("/syllabi/")}">Sign in</a></div>`;
      return;
    }
    bindTips(root);
    bindTopSearch();
    root.addEventListener("click", async (event) => {
      const kind = event.target.closest("[data-syl-kind]");
      if (kind) { setFilters({ kind: kind.dataset.sylKind }); return; }
      const dept = event.target.closest("[data-syl-dept]");
      if (dept) { setFilters({ dept: dept.dataset.sylDept }); return; }
      const term = event.target.closest("[data-syl-term]");
      if (term) { setFilters({ term: term.dataset.sylTerm }); return; }
      if (event.target.closest("[data-syl-more]")) { searchLibrary({ append: true }); return; }
      if (event.target.closest("[data-syl-wanted-page]")) { openWanted(); return; }
      const want = event.target.closest("[data-syl-want]");
      if (want) {
        want.disabled = true;
        try {
          await cloud().courseCommunity(user(), want.dataset.sylWant, { method: "PUT", files: true, body: { action: "syllabus-request", on: want.dataset.on === "on" } });
          if (want.dataset.on === "on") say("We'll message you when someone shares it.");
          await loadWanted();
          searchLibrary();
        } catch (error) { say(error.message || "Request not saved."); }
        finally { want.disabled = false; }
        return;
      }
      const shareFor = event.target.closest("[data-syl-share]");
      if (shareFor) {
        // Share for this course: the upload in the side panel takes it as the course.
        const form = root.querySelector("[data-syl-drop]");
        form.dataset.presetCourse = shareFor.dataset.sylShare;
        form.querySelector('input[type="file"]').click();
        return;
      }
      const open = event.target.closest("[data-syl-open]");
      if (open) {
        if (typeof openCourse === "function") openCourse(open.dataset.sylOpen);
        // Land on the Materials tab, where the syllabus and upload live.
        setTimeout(() => document.querySelector('#modal .m-folder-tab[data-mtab="materials"]')?.click(), 60);
        return;
      }
      const get = event.target.closest("[data-syl-get]");
      if (get) {
        get.disabled = true;
        try { await downloadFile(get.dataset.course, get.dataset.sylGet); }
        catch (error) { say(error.status === 403 ? "Share a course PDF to unlock downloads (uploading uses no points)." : error.message); }
        finally { get.disabled = false; }
      }
    });

    // Sharing from the library: the course is read from the PDF itself when it can be.
    const share = root.querySelector("[data-syl-drop]");
    const status = root.querySelector("[data-syl-status]");
    courseCatalog().then(({ rows }) => {
      root.querySelector("#syl-course-codes").innerHTML = rows.slice(0, 6000).map((row) => `<option value="${h(row[0])}">${h(row[1])}</option>`).join("");
    });
    bindDropZone(share, {
      onFile: async (file, form) => {
        const hint = form.querySelector("[data-syl-course-hint]");
        const preset = form.dataset.presetCourse;
        delete form.dataset.presetCourse;
        if (preset) {
          form.elements.course.value = preset;
          hint.textContent = "Sharing for students who asked. Change the code if the PDF is for another course.";
          return;
        }
        hint.textContent = "Looking for the course code in the PDF…";
        try {
          const found = await detectCourses(await firstPagesText(file).catch(() => ""), file.name);
          if (found.length) {
            form.elements.course.value = found[0].code;
            hint.innerHTML = found.length === 1
              ? `Found in the PDF: ${h(found[0].title || "")}`
              : `Found: ${found.map((row) => `<button type="button" class="syl-link" data-syl-pick="${h(row.code)}">${h(row.code)}</button>`).join(" ")}`;
          } else {
            hint.textContent = "No course code found in the PDF. Type it in.";
          }
        } catch {
          hint.textContent = "Type the course code.";
        }
      },
      onSubmit: async (fields) => {
        const { byCode } = await courseCatalog();
        const typed = String(fields.course || "").trim().toUpperCase().replace(/\s+/g, " ");
        const entry = byCode.get(typed) || [...byCode.values()].find((row) => row.code.replace(/\s+/g, "") === typed.replace(/\s+/g, ""));
        if (!entry) {
          statusCard(status, "error", "Which course?", "Choose a course code from the list, like COMS W4111.");
          return false;
        }
        statusCard(status, "busy", `Reading your PDF for ${entry.code}`, "The AI is checking it and filing it. This takes up to a minute.");
        try {
          const result = await uploadCourseFile({ course: entry.code, ...fields, courseTitle: entry.title, department: entry.deptName });
          statusCard(status, "success", result.kind === "syllabus" ? "Syllabus added" : "File added", uploadResultMessage(result));
          searchLibrary();
          if (library.view === "wanted") loadWanted();
          return true;
        } catch (error) {
          const [heading, message, detail] = failureMessage(error);
          statusCard(status, "error", heading, message, detail);
          return false;
        }
      },
    });
    share.addEventListener("click", (event) => {
      const pick = event.target.closest("[data-syl-pick]");
      if (pick) share.elements.course.value = pick.dataset.sylPick;
    });
    window.addEventListener("popstate", () => {
      if (!onLibrary() || !location.pathname.startsWith("/syllabi")) return;
      readFilters();
      searchLibrary();
      if (library.view === "wanted") loadWanted();
    });
    searchLibrary();
    if (library.view === "wanted") loadWanted();
  }

  /* ---------- For the AI assistant ---------- */

  /** A course's syllabi and the facts read from them, for the AI's read_course_syllabus tool. */
  async function syllabusForAi(course) {
    if (!cloud()?.enabled || !user()) return { error: "Sign in to read shared syllabi." };
    const code = String(course || "").trim().toUpperCase().replace(/\s+/g, " ");
    const result = await cloud().courseCommunity(user(), code, { method: "GET", files: true });
    const syllabi = (result.files || []).filter((file) => file.kind === "syllabus");
    return {
      course: code,
      syllabi: syllabi.slice(0, 3).map((file) => ({
        title: fileTitle(file),
        term: termName(file.term),
        instructor: file.instructor || "",
        ...(file.facts || {}),
      })),
      otherFiles: (result.files || []).filter((file) => file.kind !== "syllabus").slice(0, 8).map((file) => ({ title: fileTitle(file), type: KIND_LABEL[file.kind] || "Other" })),
      studentsAskingForSyllabus: syllabi.length ? 0 : Number(result.syllabusRequests) || 0,
      note: syllabi.length ? "Facts were read from student-shared PDFs by AI; tell the student to check the file for exact dates." : "No syllabus has been shared for this course yet. The student can ask for one in the course's Materials tab.",
    };
  }

  /* ---------- For the Calendar and the Planner ---------- */

  const termFactsCache = new Map();
  const courseKey = (course) => String(course || "").trim().toUpperCase().replace(/\s+/g, " ");

  /**
   * A course's exam dates and weekly hours for a term, from its shared syllabi: {course, exams:[{name, date,
   * when}], otherTerms, hours, syllabi} or {signedOut: true}. Read once per visit; an upload clears it.
   */
  function termFacts(course, term) {
    const code = courseKey(course);
    const key = `${code}|${term}`;
    if (!termFactsCache.has(key)) {
      const promise = (async () => {
        if (!cloud()?.enabled || !user()) return { course: code, signedOut: true, exams: [], otherTerms: [], hours: null, syllabi: 0 };
        const result = await cloud().courseCommunity(user(), code, { method: "GET", files: true });
        const files = result.files || [];
        const insights = window.AntivergilPlanInsights;
        const { exams, otherTerms } = insights.syllabusExams(files, term, todayKey());
        return { course: code, exams, otherTerms, hours: insights.syllabusHours(files, term), syllabi: files.filter((file) => file.kind === "syllabus").length };
      })();
      termFactsCache.set(key, promise);
      promise.catch(() => termFactsCache.delete(key));
    }
    return termFactsCache.get(key);
  }

  function forgetTermFacts(course) {
    const code = courseKey(course);
    for (const key of [...termFactsCache.keys()]) if (key.startsWith(`${code}|`)) termFactsCache.delete(key);
  }

  window.AntivergilSyllabi = {
    bindCourseFiles,
    mountLibrary,
    syllabusForAi,
    termFacts,
    path: () => (library.root ? libraryPath() : `/syllabi/${location.pathname.startsWith("/syllabi") ? location.search : ""}`),
    title: () => (library.filters.q ? `${library.filters.q} · Syllabi · Antivergil` : "Syllabi · Antivergil"),
  };
})();
