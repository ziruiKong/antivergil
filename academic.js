(function () {
  const store = window.AntivergilProfile;
  const root = document.querySelector("#academic-record-root");
  const accountLabel = document.querySelector("[data-academic-account]");
  const toastNode = document.querySelector("[data-academic-toast]");
  let user = null;
  let courses = [];
  let historyIndex = null;
  let historyPromise = null;
  let toastTimer = null;

  try {
    user = JSON.parse(localStorage.getItem("cu-auth-user") || "null");
  } catch {}
  if (!user?.email) {
    try {
      const entry = document.cookie.split("; ").find((item) => item.startsWith("antivergil-auth="));
      user = entry ? JSON.parse(decodeURIComponent(entry.slice("antivergil-auth=".length))) : null;
      if (user?.email) localStorage.setItem("cu-auth-user", JSON.stringify(user));
    } catch {}
  }
  if (!user?.email || !store) {
    try { sessionStorage.setItem("antivergil-next", "/academic/"); } catch {}
    location.replace("/login/");
    return;
  }
  if (!store.read(user.email)) {
    try { sessionStorage.setItem("antivergil-next", "/academic/"); } catch {}
    location.replace("/onboarding/?edit=1");
    return;
  }

  const esc = (value) => String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  function showToast(message) {
    if (!toastNode) return;
    clearTimeout(toastTimer);
    toastNode.textContent = message;
    toastNode.hidden = false;
    toastTimer = setTimeout(() => { toastNode.hidden = true; }, 2400);
  }

  function normalizeCode(value) {
    return String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
  }

  function gradeOptions(selected = "A") {
    return store.GRADE_OPTIONS.map((grade) =>
      `<option value="${esc(grade.id)}"${grade.id === selected ? " selected" : ""}>${esc(grade.id)}${grade.points == null ? " · no GPA" : ""}</option>`).join("");
  }

  function termOptions(selected = "") {
    const profile = store.read(user.email) || {};
    const currentYear = new Date().getFullYear();
    const firstYear = Math.max(2000, Number(profile.startYear) || currentYear - 4);
    const lastYear = Math.max(
      firstYear,
      Number(profile.graduationYear) || currentYear,
      currentYear,
    );
    const terms = new Set();
    for (let year = firstYear; year <= lastYear; year += 1) {
      for (const season of ["Spring", "Summer", "Fall"]) terms.add(`${year}-${season}`);
    }
    for (const semester of Array.isArray(window.SEMESTERS) ? window.SEMESTERS : []) {
      if (semester?.term) terms.add(String(semester.term));
    }
    for (const course of courses) {
      if (course?.term) terms.add(String(course.term));
    }
    const seasonRank = { Winter: 4, Fall: 3, Summer: 2, Spring: 1 };
    const sorted = [...terms]
      .map((term) => {
        const match = /^(\d{4})-(Spring|Summer|Fall|Winter)$/i.exec(term);
        return {
          term,
          year: match ? Number(match[1]) : 0,
          season: match ? seasonRank[match[2][0].toUpperCase() + match[2].slice(1).toLowerCase()] || 0 : 0,
        };
      })
      .sort((left, right) => right.year - left.year || right.season - left.season || right.term.localeCompare(left.term));
    return `<option value="">Select term</option>${sorted.map(({ term }) =>
      `<option value="${esc(term)}"${term === selected ? " selected" : ""}>${esc(term)}</option>`).join("")}`;
  }

  function academicPanel() {
    const summary = store.academicSummary(courses);
    return `<section class="my-academic-panel">
      <div class="my-academic-head">
        <div>
          <span class="my-profile-overline">Academic record</span>
          <h2>Completed courses</h2>
          <p>Grades and credits are saved to your profile and used by planning, prerequisite checks, and Antivergil AI. GPA is a calculated estimate, not an official transcript.</p>
          <button type="button" class="ti-open" data-academic-import><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>Import transcript</button>
        </div>
        <div class="my-gpa-summary" aria-label="Cumulative GPA">
          <span>Cumulative GPA</span>
          <b>${summary.gpa == null ? "—" : Number(summary.gpa).toFixed(2)}</b>
          <small>${summary.gpaCredits ? `${summary.gpaCredits} GPA credits · ${summary.scale} scale` : `No graded credits · ${summary.scale} scale`}</small>
        </div>
      </div>
      <form class="my-academic-form" data-completed-course-form>
        <div class="my-academic-code-field">
          <label for="academic-course-code">Course code</label>
          <input id="academic-course-code" name="code" required maxlength="24" autocomplete="off" placeholder="e.g. COMS W1004">
          <div class="my-academic-course-results" data-academic-course-results role="listbox" hidden></div>
        </div>
        <label>Course title<input name="title" maxlength="180" placeholder="Optional title"></label>
        <label>Grade<select name="grade">${gradeOptions()}</select></label>
        <label>Credits<input name="credits" type="number" min="0" max="12" step="0.5" value="3" required></label>
        <label>Term<select name="term">${termOptions()}</select></label>
        <button type="submit">Add course</button>
      </form>
      <p class="my-academic-message" data-academic-message role="status" hidden></p>
      <div class="my-academic-meta">
        <span>${summary.totalCourses} ${summary.totalCourses === 1 ? "course" : "courses"}</span>
        <span>${summary.earnedCredits} credits earned</span>
        <span>${summary.gradedCourses} grades included</span>
        <span>P / NP / W / AUD / IP excluded from GPA</span>
      </div>
      ${courses.length ? `<div class="my-completed-course-list">${courses.map((course) => `
        <div class="my-completed-course-row">
          <button type="button" class="my-completed-course-open" data-academic-course-open="${esc(course.code)}">
            <b>${esc(course.code)}</b>
            <span>${esc(course.title || "Course title not saved")}</span>
            ${course.term ? `<small>${esc(course.term)}</small>` : ""}
          </button>
          <label><span>Grade</span><select data-academic-grade="${esc(course.code)}">${gradeOptions(course.grade)}</select></label>
          <label><span>Credits</span><input data-academic-credits="${esc(course.code)}" type="number" min="0" max="12" step="0.5" value="${esc(course.credits)}"></label>
          <button type="button" class="my-completed-course-remove" data-academic-remove="${esc(course.code)}" aria-label="Remove ${esc(course.code)}" title="Remove">×</button>
        </div>`).join("")}</div>`
        : '<div class="dept-empty my-empty"><b>No completed courses saved.</b><span>Add your first course above to calculate GPA and improve planning.</span></div>'}
    </section>`;
  }

  function render() {
    courses = store.readAcademicRecord(user.email).completedCourses;
    if (accountLabel) accountLabel.textContent = user.name || user.email;
    root.innerHTML = academicPanel();
    bindPanel();
  }

  async function persist(nextCourses) {
    const saved = store.saveAcademicRecord(user.email, nextCourses);
    if (!saved) throw new Error("The academic record could not be saved.");
    courses = saved.completedCourses;
    let synced = false;
    if (window.AntivergilScheduleCloud?.enabled && window.AntivergilScheduleCloud?.profile) {
      try {
        await window.AntivergilScheduleCloud.profile(user, store.cloudPayload(saved.profile));
        synced = true;
      } catch {}
    }
    window.dispatchEvent(new CustomEvent("antivergil-academic-record-updated", { detail: saved }));
    return { saved, synced };
  }

  function loadHistoryIndex() {
    if (window.ANTIVERGIL_COURSE_HISTORY?.courses) {
      historyIndex = window.ANTIVERGIL_COURSE_HISTORY;
      return Promise.resolve(historyIndex);
    }
    if (historyPromise) return historyPromise;
    historyPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "data/course-history-index.js?v=course-history-20261201-1";
      script.onload = () => {
        historyIndex = window.ANTIVERGIL_COURSE_HISTORY;
        resolve(historyIndex);
      };
      script.onerror = () => {
        historyPromise = null;
        reject(new Error("Course suggestions are temporarily unavailable."));
      };
      document.head.append(script);
    });
    return historyPromise;
  }

  function historyMatches(query) {
    if (!historyIndex || !query) return [];
    const needle = query.toLowerCase();
    return historyIndex.courses
      .filter((entry) => `${entry[0]} ${entry[1]} ${(entry[4] || []).join(" ")}`.toLowerCase().includes(needle))
      .sort((left, right) => {
        const leftCode = left[0].toLowerCase();
        const rightCode = right[0].toLowerCase();
        const leftScore = leftCode === needle ? 3 : leftCode.startsWith(needle) ? 2 : 1;
        const rightScore = rightCode === needle ? 3 : rightCode.startsWith(needle) ? 2 : 1;
        return rightScore - leftScore || left[0].localeCompare(right[0]);
      })
      .slice(0, 8);
  }

  function bindPanel() {
    root.querySelector("[data-academic-import]")?.addEventListener("click", async () => {
      // Course titles come from the history index; load it first so codes can be matched.
      try { await loadHistoryIndex(); } catch {}
      window.AntivergilTranscriptImport?.open();
    });
    const form = root.querySelector("[data-completed-course-form]");
    const message = root.querySelector("[data-academic-message]");
    const codeInput = form.elements.code;
    const titleInput = form.elements.title;
    const creditsInput = form.elements.credits;
    const resultBox = root.querySelector("[data-academic-course-results]");
    const setMessage = (text) => {
      message.textContent = text || "";
      message.hidden = !text;
    };
    let suggestionTimer = 0;
    codeInput.addEventListener("input", () => {
      clearTimeout(suggestionTimer);
      suggestionTimer = setTimeout(async () => {
        const query = codeInput.value.trim();
        if (query.length < 2) {
          resultBox.hidden = true;
          return;
        }
        try {
          await loadHistoryIndex();
          const matches = historyMatches(query);
          resultBox.innerHTML = matches.length
            ? matches.map((entry) => `<button type="button" data-academic-suggestion="${esc(entry[0])}" data-academic-title="${esc(entry[1])}"><b>${esc(entry[0])}</b><span>${esc(entry[1])}</span></button>`).join("")
            : "<p>No matching course. You can still enter it manually.</p>";
          resultBox.hidden = false;
          resultBox.querySelectorAll("[data-academic-suggestion]").forEach((button) => {
            button.addEventListener("click", () => {
              codeInput.value = button.dataset.academicSuggestion;
              titleInput.value = button.dataset.academicTitle || "";
              resultBox.hidden = true;
              creditsInput.focus();
            });
          });
        } catch {
          resultBox.hidden = true;
        }
      }, 130);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const code = normalizeCode(data.get("code"));
      if (!code) {
        setMessage("Enter a course code.");
        codeInput.focus();
        return;
      }
      const entry = {
        code,
        title: String(data.get("title") || "").trim(),
        grade: String(data.get("grade") || "A"),
        credits: Number(data.get("credits")),
        term: String(data.get("term") || "").trim(),
        updatedAt: new Date().toISOString(),
      };
      try {
        const { synced } = await persist([entry, ...courses.filter((course) => course.code !== code)]);
        render();
        showToast(synced ? `${code} added and synced.` : `${code} saved to your profile.`);
      } catch (error) {
        setMessage(error.message || "The course could not be saved.");
      }
    });
    root.querySelectorAll("[data-academic-grade]").forEach((select) => {
      select.addEventListener("change", async () => {
        const code = normalizeCode(select.dataset.academicGrade);
        try {
          await persist(courses.map((course) => course.code === code ? { ...course, grade: select.value, updatedAt: new Date().toISOString() } : course));
          render();
          showToast(`${code} grade updated.`);
        } catch (error) {
          showToast(error.message || "The grade could not be saved.");
        }
      });
    });
    root.querySelectorAll("[data-academic-credits]").forEach((input) => {
      input.addEventListener("change", async () => {
        const code = normalizeCode(input.dataset.academicCredits);
        try {
          await persist(courses.map((course) => course.code === code ? { ...course, credits: Number(input.value), updatedAt: new Date().toISOString() } : course));
          render();
          showToast(`${code} credits updated.`);
        } catch (error) {
          showToast(error.message || "The credits could not be saved.");
        }
      });
    });
    root.querySelectorAll("[data-academic-remove]").forEach((button) => {
      button.addEventListener("click", async () => {
        const code = normalizeCode(button.dataset.academicRemove);
        try {
          await persist(courses.filter((course) => course.code !== code));
          render();
          showToast(`${code} removed from your academic record.`);
        } catch (error) {
          showToast(error.message || "The course could not be removed.");
        }
      });
    });
    root.querySelectorAll("[data-academic-course-open]").forEach((button) => {
      button.addEventListener("click", () => {
        location.assign(`/search/?q=${encodeURIComponent(button.dataset.academicCourseOpen)}`);
      });
    });
  }

  window.AntivergilTranscriptImport?.configure({
    catalog: () => (historyIndex?.courses || []).map((entry) => ({ code: entry[0], title: entry[1] })),
    existing: () => courses,
    save: async (next) => persist(next),
    notify: showToast,
    signedIn: () => true,
    afterSave: () => render(),
  });
  render();
  if (window.AntivergilScheduleCloud?.profile) {
    window.AntivergilScheduleCloud.profile(user)
      .then((result) => {
        if (!result?.profile) return;
        const restored = store.rememberRemote(result.profile, user.email);
        if (restored) render();
      })
      .catch(() => {});
  }
})();
