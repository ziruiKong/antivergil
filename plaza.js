(function () {
  const host = document.querySelector("#community-plaza-root");
  if (!host) return;
  const legacyTopicLabels = {
    campus: "Campus life",
    courses: "Courses",
    advising: "Advising",
    events: "Events",
    study: "Study groups",
    housing: "Housing",
    random: "Random",
  };
  const previewMode = ["localhost", "127.0.0.1"].includes(location.hostname)
    && new URLSearchParams(location.search).get("preview") === "plaza";
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  function inlineMarkdown(value) {
    let html = esc(value);
    html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
    html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    html = html.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    html = html.replace(/\s+[-*]\s+/g, "<br>• ");
    html = html.replace(/\s+(\d+\.)\s+/g, "<br>$1 ");
    return html;
  }

  function postMarkdown(value) {
    const lines = String(value || "").replace(/\r\n?/g, "\n").split("\n");
    const output = [];
    let paragraph = [];
    let list = null;
    const flushParagraph = () => {
      if (!paragraph.length) return;
      output.push(`<p>${paragraph.map(inlineMarkdown).join("<br>")}</p>`);
      paragraph = [];
    };
    const flushList = () => {
      if (!list) return;
      output.push(`<${list.type}>${list.items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join("")}</${list.type}>`);
      list = null;
    };
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      if (!line.trim()) {
        flushParagraph();
        flushList();
        continue;
      }
      if (/^```/.test(line.trim())) {
        flushParagraph();
        flushList();
        const code = [];
        index += 1;
        while (index < lines.length && !/^```/.test(lines[index].trim())) {
          code.push(lines[index]);
          index += 1;
        }
        output.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
        continue;
      }
      const heading = line.match(/^(#{1,3})\s+(.+)$/);
      if (heading) {
        flushParagraph();
        flushList();
        output.push(`<h${heading[1].length + 2}>${inlineMarkdown(heading[2])}</h${heading[1].length + 2}>`);
        continue;
      }
      const bullet = line.match(/^\s*[-*+]\s+(.+)$/);
      const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
      if (bullet || numbered) {
        flushParagraph();
        const type = bullet ? "ul" : "ol";
        if (list?.type !== type) {
          flushList();
          list = { type, items: [] };
        }
        list.items.push((bullet || numbered)[1]);
        continue;
      }
      if (/^\s*(?:---|\*\*\*+)\s*$/.test(line)) {
        flushParagraph();
        flushList();
        output.push("<hr>");
        continue;
      }
      flushList();
      paragraph.push(line);
    }
    flushParagraph();
    flushList();
    return output.join("");
  }
  const previewPosts = [
    {
      id: "preview-1", topic: "courses", title: "Which intro CS sequence is less brutal with a heavy humanities load?",
      body: "I am deciding between the standard intro sequence and the accelerated one. I want to keep time for a seminar and a language class. Has anyone compared the weekly workload?",
      score: 38, myVote: 0, commentCount: 3, createdAt: new Date(Date.now() - 22 * 60000).toISOString(),
      code: "DEMOFRIEND02", name: "Jixuan Liu", points: 12,
      major: "computer-science", institution: "columbia",
      avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=Jixuan&size=256",
    },
    {
      id: "preview-2", topic: "events", title: "Anything worth going to this Friday on campus?",
      body: "Preferably something low-key with food, music, or a student showcase. Drop recommendations and approximate times.",
      score: 21, myVote: 1, commentCount: 2, createdAt: new Date(Date.now() - 2.2 * 3600000).toISOString(),
      code: "DEMOFRIEND03", name: "Ray", points: 8,
      major: "data-science", institution: "columbia",
      avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=Ray&size=256",
    },
    {
      id: "preview-3", topic: "advising", title: "Has anyone successfully petitioned a prerequisite override?",
      body: "The department page says instructor permission, but the registration system still blocks enrollment. Looking for the actual workflow and who to email.",
      score: 17, myVote: 0, commentCount: 1, createdAt: new Date(Date.now() - 5 * 3600000).toISOString(),
      code: "DEMOFRIEND01", name: "Preview Student", points: 4,
      major: "statistics", institution: "columbia",
      canDelete: true,
      avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=PreviewMe&size=256",
    },
    {
      id: "preview-4", topic: "study", title: "Quiet study room recommendations near Butler that are open late",
      body: "Butler gets packed after 8. I am looking for a room where talking is discouraged but I can still use a laptop keyboard.",
      score: 12, myVote: 0, commentCount: 0, createdAt: new Date(Date.now() - 8 * 3600000).toISOString(),
      code: "DEMOFRIEND04", name: "Maya Chen", points: 2,
      major: "economics", institution: "columbia",
      avatarUrl: "",
    },
  ];
  const previewComments = [
    { id: "pc-1", postId: "preview-1", code: "DEMOFRIEND03", name: "Ray", points: 8, avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=Ray&size=256", body: "The accelerated section moves faster, but the weekly problem sets are more consistent. If your seminar has a heavy reading load, the standard sequence is usually easier to schedule.", createdAt: new Date(Date.now() - 15 * 60000).toISOString() },
    { id: "pc-2", postId: "preview-1", code: "DEMOFRIEND04", name: "Maya Chen", points: 2, avatarUrl: "", body: "I would check whether recitation times overlap before deciding. That was the deciding factor for me.", createdAt: new Date(Date.now() - 9 * 60000).toISOString() },
    { id: "pc-3", postId: "preview-1", code: "DEMOFRIEND01", name: "Preview Student", points: 4, avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=PreviewMe&size=256", body: "This is helpful — keep them coming.", createdAt: new Date(Date.now() - 4 * 60000).toISOString(), canDelete: true },
    { id: "pc-4", postId: "preview-2", code: "DEMOFRIEND02", name: "Jixuan Liu", points: 12, avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=Jixuan&size=256", body: "There is usually a student showcase in Lerner around 7. I can post the exact listing when I find it.", createdAt: new Date(Date.now() - 45 * 60000).toISOString() },
    { id: "pc-5", postId: "preview-2", code: "DEMOFRIEND04", name: "Maya Chen", points: 2, avatarUrl: "", body: "The film society also has a free screening on Friday.", createdAt: new Date(Date.now() - 30 * 60000).toISOString() },
    { id: "pc-6", postId: "preview-3", code: "DEMOFRIEND03", name: "Ray", points: 8, avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=Ray&size=256", body: "Email the director of undergraduate studies, then forward their approval to the registration help desk. It took two days for me.", createdAt: new Date(Date.now() - 3 * 3600000).toISOString() },
  ];
  const previewCourses = [
    { code: "COMS W1004", title: "Introduction to Computer Science", instructor: "Staff", classId: "preview-coms-w1004" },
    { code: "STAT GU4001", title: "Introduction to Probability and Statistics", instructor: "Staff", classId: "preview-stat-gu4001" },
    { code: "ECON UN1105", title: "Principles of Economics", instructor: "Staff", classId: "preview-econ-un1105" },
    { code: "PSYC UN1001", title: "The Science of Psychology", instructor: "Staff", classId: "preview-psyc-un1001" },
  ];
  let user = null;
  let posts = [];
  let comments = [];
  let plazaNotifications = [];
  let plazaUnread = 0;
  let loading = false;
  let loaded = false;
  let activeTopic = "all";
  let activeSort = "new";
  let query = "";
  let selectedPostId = null;
  let editingPostId = null;
  let plazaSidebarCollapsed = false;
  try { plazaSidebarCollapsed = localStorage.getItem("antivergil-plaza-sidebar-collapsed") === "true"; } catch {}
  let toastTimer;
  let backendTopicCounts = [];
  let composeCourses = [];
  let courseResults = [];
  let courseCatalogCache = null;
  let courseMenuIndex = 0;
  let composeTags = [];
  const maxTags = 5;
  const maxCourses = 2;
  const expandedPostsKey = "antivergil-plaza-expanded-posts";
  const expandedBodiesKey = "antivergil-plaza-expanded-bodies";
  const lastPostKey = "antivergil-plaza-last-post";
  const expandedPosts = new Set((() => {
    try {
      const stored = JSON.parse(localStorage.getItem(expandedPostsKey) || "[]");
      return Array.isArray(stored) ? stored.map(String) : [];
    } catch {
      return [];
    }
  })());
  const expandedBodies = new Set((() => {
    try {
      const stored = JSON.parse(localStorage.getItem(expandedBodiesKey) || "[]");
      return Array.isArray(stored) ? stored.map(String) : [];
    } catch {
      return [];
    }
  })());
  let openPostMenuId = null;
  let openCommentMenuId = null;

  function topicLabel(topic) {
    return legacyTopicLabels[topic] || String(topic || "Discussion");
  }

  function cleanTag(value) {
    return String(value || "").replace(/^#+/, "").trim().slice(0, 40);
  }

  function postTags(post) {
    const values = Array.isArray(post?.tags) && post.tags.length ? post.tags : [post?.topic];
    const unique = new Set();
    return values
      .map(cleanTag)
      .filter((tag) => {
        const key = tag.toLowerCase();
        if (!tag || unique.has(key)) return false;
        unique.add(key);
        return true;
      })
      .slice(0, maxTags);
  }

  function normalizeCourse(course) {
    if (!course || typeof course !== "object" || Array.isArray(course)) return null;
    const code = String(course.code || "").trim().slice(0, 24);
    if (!code) return null;
    return {
      code,
      title: String(course.title || "").trim().slice(0, 180),
      instructor: String(course.instructor || "").trim().slice(0, 120),
      classId: String(course.classId || "").trim().slice(0, 80),
      termLabel: String(course.termLabel || "").trim().slice(0, 40),
    };
  }

  function postCourses(post) {
    const values = Array.isArray(post?.courses) && post.courses.length
      ? post.courses
      : Array.isArray(post?.course)
        ? post.course
        : post?.course
          ? [post.course]
          : [];
    const seen = new Set();
    return values.map(normalizeCourse).filter((course) => {
      if (!course) return false;
      const key = course.code.toUpperCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, maxCourses);
  }

  function attachedCoursesMarkup(post, detail = false) {
    const courses = Array.isArray(post) ? post.map(normalizeCourse).filter(Boolean).slice(0, maxCourses) : postCourses(post);
    if (!courses.length) return "";
    return `<div class="plaza-attached-courses${detail ? " is-detail" : ""}">${courses.map((course) =>
      `<button type="button" class="plaza-attached-course" data-plaza-course-preview data-course-code="${esc(course.code)}" data-course-title="${esc(course.title || "")}" data-course-instructor="${esc(course.instructor || "")}" data-course-term="${esc(course.termLabel || "")}" data-course-section="${esc(course.classId || "")}"><b>${esc(course.code)}</b><em>${esc(course.title || "")}</em></button>`).join("")}</div>`;
  }

  function openCoursePreview(course) {
    const dialog = host.querySelector(".plaza-course-preview-dialog");
    if (!dialog || !course?.code) return;
    const detail = courseCatalog().find((item) =>
      String(item.code || "").toUpperCase() === String(course.code || "").toUpperCase()
      && (!course.instructor || String(item.instructor || "") === course.instructor)
      && (!course.termLabel || String(item.termLabel || "") === course.termLabel)
      && (!course.classId || String(item.classId || "") === course.classId)) || course;
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const meeting = [
      Array.isArray(detail.days) ? detail.days.map((day) => days[Number(day)]).filter(Boolean).join("/") : "",
      [detail.startLabel, detail.endLabel].filter(Boolean).join("–"),
    ].filter(Boolean).join(" · ");
    const enrollment = Number.isFinite(Number(detail.enrolled)) && Number.isFinite(Number(detail.capacity))
      ? `${Number(detail.enrolled)} / ${Number(detail.capacity)} enrolled`
      : "";
    const meta = [
      detail.instructor || course.instructor,
      detail.termLabel || course.termLabel,
      detail.pointsLabel ? `${detail.pointsLabel} credits` : "",
      meeting,
      detail.location || "",
      enrollment,
    ].filter(Boolean);
    dialog.querySelector("[data-course-preview-code]").textContent = String(detail.code || course.code);
    dialog.querySelector("[data-course-preview-title]").textContent = String(detail.title || course.title || "");
    dialog.querySelector("[data-course-preview-meta]").innerHTML = meta.map((item) => `<span>${esc(item)}</span>`).join("");
    dialog.querySelector("[data-course-preview-description]").textContent =
      String(detail.desc || "").trim() || "No course description is available in the verified catalog.";
    const details = [
      detail.classId ? `Section ${detail.classId}` : "",
      Array.isArray(detail.prereqs) && detail.prereqs.length ? `Prerequisites: ${detail.prereqs.map((group) => Array.isArray(group) ? group.join(" / ") : group).join(" · ")}` : "",
      Array.isArray(detail.openTo) && detail.openTo.length ? `Open to: ${detail.openTo.join(", ")}` : "",
    ].filter(Boolean);
    const detailsHost = dialog.querySelector("[data-course-preview-details]");
    detailsHost.innerHTML = details.map((item) => `<p>${esc(item)}</p>`).join("");
    detailsHost.hidden = !details.length;
    dialog.showModal?.() || (dialog.open = true);
  }

  function renderComposeTags() {
    const list = host.querySelector("[data-plaza-tag-list]");
    const input = host.querySelector("[data-plaza-tag-input]");
    if (!list) return;
    list.innerHTML = composeTags.map((tag) =>
      `<span class="plaza-compose-tag-chip">#${esc(tag)}<button type="button" data-plaza-remove-tag="${esc(tag)}" aria-label="Remove ${esc(tag)} tag">×</button></span>`).join("");
    list.querySelectorAll("[data-plaza-remove-tag]").forEach((button) => {
      button.addEventListener("click", () => {
        composeTags = composeTags.filter((tag) => tag !== button.dataset.plazaRemoveTag);
        renderComposeTags();
        host.querySelector("[data-plaza-tag-input]")?.focus();
      });
    });
    if (input) {
      input.disabled = composeTags.length >= maxTags;
      input.placeholder = composeTags.length >= maxTags ? "Up to 5 tags" : "Add a tag";
    }
    if (composeTags.length) showComposeMessage("");
  }

  function showComposeMessage(message) {
    const status = host.querySelector("[data-plaza-compose-message]");
    if (!status) return;
    status.textContent = message || "";
    status.hidden = !message;
  }

  function addComposeTag(value) {
    const tag = cleanTag(value);
    if (!tag) return false;
    if (composeTags.length >= maxTags) {
      showComposeMessage("You can add up to 5 tags.");
      return false;
    }
    if (composeTags.some((item) => item.toLowerCase() === tag.toLowerCase())) return false;
    composeTags.push(tag);
    renderComposeTags();
    return true;
  }

  function commitComposeTag() {
    const input = host.querySelector("[data-plaza-tag-input]");
    if (!input) return;
    if (addComposeTag(input.value)) input.value = "";
  }

  function topicCounts() {
    if (backendTopicCounts.length) return backendTopicCounts;
    const counts = new Map();
    for (const post of posts) {
      for (const tag of postTags(post)) {
        const key = tag.toLowerCase();
        const current = counts.get(key);
        counts.set(key, { topic: current?.topic || tag, count: (current?.count || 0) + 1 });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || topicLabel(a.topic).localeCompare(topicLabel(b.topic)));
  }

  function topicsMarkup() {
    return `<button type="button" data-plaza-topic="all" class="${activeTopic === "all" ? "is-active" : ""}"><span>All posts</span><em>${posts.length}</em></button>${topicCounts().map(({ topic, count }) =>
      `<button type="button" data-plaza-topic="${esc(topic)}" class="${activeTopic === topic ? "is-active" : ""}"><span>#${esc(topicLabel(topic))}</span><em>${count}</em></button>`).join("")}`;
  }

  function courseCatalog() {
    if (courseCatalogCache) return courseCatalogCache;
    const sources = [
      { rows: window.COURSES_2027_SPRING, term: "Spring 2027" },
      { rows: window.COURSES_2026_FALL, term: "Fall 2026" },
      { rows: window.COURSES_2026_SPRING, term: "Spring 2026" },
      { rows: previewCourses, term: "Course catalog" },
    ];
    const unique = new Map();
    for (const source of sources) {
      for (const course of Array.isArray(source.rows) ? source.rows : []) {
        if (!course?.code) continue;
        const key = [
          String(course.code || "").trim().toUpperCase(),
          String(course.title || "").trim().toUpperCase(),
          String(course.instructor || "").trim().toUpperCase(),
          source.term,
        ].join(":");
        if (!unique.has(key)) unique.set(key, { ...course, termLabel: source.term });
      }
    }
    courseCatalogCache = [...unique.values()];
    return courseCatalogCache;
  }

  function normalizedCourseText(value) {
    return String(value || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");
  }

  function fuzzyScore(value, query) {
    const source = normalizedCourseText(value);
    const needle = normalizedCourseText(query);
    if (!source || !needle) return 0;
    let cursor = 0;
    for (const character of source) {
      if (character === needle[cursor]) cursor += 1;
      if (cursor === needle.length) return 120 - Math.max(0, source.length - needle.length);
    }
    return 0;
  }

  function searchCourses(value) {
    const query = String(value || "").trim();
    if (!query) return [];
    const queryKey = normalizedCourseText(query);
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    return courseCatalog().map((course) => {
      const code = String(course.code || "");
      const codeKey = normalizedCourseText(code);
      const title = String(course.title || "");
      const instructor = String(course.instructor || "");
      const titleWords = title.toLowerCase().match(/[a-z0-9]+/g) || [];
      const titleInitials = titleWords.map((word) => word[0]).join("");
      const adjacentInitials = titleWords.slice(0, -1).map((word, index) => `${word[0]}${titleWords[index + 1][0]}`);
      const titleTokenMatches = (token) =>
        titleWords.some((word) => word.startsWith(token))
        || (token.length >= 3 && titleWords.some((word) => word.includes(token)))
        || (token.length >= 2 && (titleInitials.includes(token) || adjacentInitials.some((initials) => initials.includes(token))));
      const tokenMatches = (token) =>
        code.toLowerCase().includes(token)
        || instructor.toLowerCase().includes(token)
        || titleTokenMatches(token);
      let score = 0;
      if (codeKey === queryKey) score += 1200;
      else if (codeKey.startsWith(queryKey)) score += 800;
      else if (codeKey.includes(queryKey)) score += 600;
      if (title.toLowerCase().startsWith(query.toLowerCase())) score += 420;
      else if (title.toLowerCase().includes(query.toLowerCase())) score += 280;
      if (instructor.toLowerCase().includes(query.toLowerCase())) score += 220;
      const matchedTokens = tokens.filter(tokenMatches).length;
      score += matchedTokens * 130;
      score += tokens.filter(titleTokenMatches).length * 60;
      if (tokens.length && matchedTokens !== tokens.length) score -= 180;
      score += Math.max(fuzzyScore(code, query), fuzzyScore(title, query));
      return { course, score };
    }).filter(({ score }) => score > 100)
      .sort((a, b) => b.score - a.score || String(a.course.code).localeCompare(String(b.course.code)))
      .slice(0, 10)
      .map(({ course }) => course);
  }

  function renderCoursePicker(value = "") {
    const menu = host.querySelector("[data-plaza-course-results]");
    const selected = host.querySelector("[data-plaza-course-selected]");
    const input = host.querySelector("[data-plaza-course-search]");
    if (!menu || !selected) return;
    const atLimit = composeCourses.length >= maxCourses;
    const queryText = String(value || "").trim();
    courseResults = searchCourses(value);
    courseMenuIndex = Math.min(courseMenuIndex, Math.max(0, courseResults.length - 1));
    menu.hidden = atLimit || !queryText;
    if (input) {
      input.disabled = atLimit;
      input.placeholder = atLimit
        ? "Two courses attached"
        : "Search by code, course, or professor (up to 2)";
      input.setAttribute("aria-expanded", String(Boolean(courseResults.length)));
      input.setAttribute("aria-activedescendant", courseResults.length ? `plaza-course-option-${courseMenuIndex}` : "");
    }
    menu.innerHTML = courseResults.length
      ? courseResults.map((course, index) =>
        `<button type="button" id="plaza-course-option-${index}" role="option" aria-selected="${index === courseMenuIndex}" class="${index === courseMenuIndex ? "is-active" : ""}" data-plaza-course-index="${index}"><b>${esc(course.code)}</b><span>${esc(course.title || "")}</span><small>${esc([course.instructor, course.termLabel].filter(Boolean).join(" · "))}</small></button>`).join("")
      : `<p class="plaza-course-empty">No matching courses. Try a course code, title, or professor.</p>`;
    selected.hidden = !composeCourses.length;
    selected.innerHTML = composeCourses.map((course, index) =>
      `<span class="plaza-compose-course-chip"><span>${maxCourses > 1 ? `Course ${index + 1}` : "Course"}</span><b>${esc(course.code)}</b><em>${esc(course.title || "")}</em><button type="button" data-plaza-remove-course="${index}" aria-label="Remove ${esc(course.code)}">×</button></span>`).join("");
    menu.querySelectorAll("[data-plaza-course-index]").forEach((button) => {
      button.addEventListener("click", () => {
        const candidate = courseResults[Number(button.dataset.plazaCourseIndex)] || null;
        if (!candidate) return;
        if (composeCourses.some((course) => course.code.toUpperCase() === String(candidate.code || "").toUpperCase())) {
          showComposeMessage(`${candidate.code} is already attached.`);
          renderCoursePicker("");
          return;
        }
        if (composeCourses.length >= maxCourses) {
          showComposeMessage("You can attach up to two courses.");
          renderCoursePicker("");
          return;
        }
        const normalized = normalizeCourse(candidate);
        if (normalized) composeCourses.push(normalized);
        showComposeMessage("");
        const input = host.querySelector("[data-plaza-course-search]");
        if (input) input.value = "";
        renderCoursePicker("");
      });
    });
    selected.querySelectorAll("[data-plaza-remove-course]").forEach((button) => {
      button.addEventListener("click", () => {
        composeCourses.splice(Number(button.dataset.plazaRemoveCourse), 1);
        showComposeMessage("");
        renderCoursePicker("");
      });
    });
  }

  function moveCourseSelection(delta) {
    if (!courseResults.length) return;
    courseMenuIndex = (courseMenuIndex + delta + courseResults.length) % courseResults.length;
    const menu = host.querySelector("[data-plaza-course-results]");
    const input = host.querySelector("[data-plaza-course-search]");
    menu.querySelectorAll("[data-plaza-course-index]").forEach((button, index) => {
      const active = index === courseMenuIndex;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    input?.setAttribute("aria-activedescendant", `plaza-course-option-${courseMenuIndex}`);
    menu.querySelectorAll("[data-plaza-course-index]")[courseMenuIndex]?.scrollIntoView({ block: "nearest" });
  }

  function closeCourseResults() {
    const menu = host.querySelector("[data-plaza-course-results]");
    const input = host.querySelector("[data-plaza-course-search]");
    if (menu) menu.hidden = true;
    if (input) {
      input.setAttribute("aria-expanded", "false");
      input.setAttribute("aria-activedescendant", "");
    }
  }

  function selectCourse(index = courseMenuIndex) {
    const candidate = courseResults[index] || null;
    if (!candidate) return;
    if (composeCourses.some((course) => course.code.toUpperCase() === String(candidate.code || "").toUpperCase())) {
      showComposeMessage(`${candidate.code} is already attached.`);
      return;
    }
    if (composeCourses.length >= maxCourses) {
      showComposeMessage("You can attach up to two courses.");
      return;
    }
    const normalized = normalizeCourse(candidate);
    if (normalized) composeCourses.push(normalized);
    showComposeMessage("");
    const input = host.querySelector("[data-plaza-course-search]");
    if (input) input.value = "";
    courseMenuIndex = 0;
    renderCoursePicker("");
  }

  function initials(name = "") {
    const parts = String(name).replace(/@.*/, "").trim().split(/[\s._-]+/).filter(Boolean);
    return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : String(name).slice(0, 2)).toUpperCase() || "U";
  }

  function avatar(person, extra = "") {
    const avatarUrl = String(person?.avatarUrl || "");
    let frameStyle = "";
    try {
      const parsed = new URL(avatarUrl);
      const frame = new URLSearchParams(parsed.hash.slice(1));
      const clamp = (value) => Math.min(30, Math.max(-30, Math.round(Number(value) || 0)));
      const background = parsed.searchParams.get("backgroundColor");
      frameStyle = [
        `--avatar-x:${clamp(frame.get("ax"))}%`,
        `--avatar-y:${clamp(frame.get("ay"))}%`,
        /^[0-9a-f]{6}$/i.test(background || "") ? `--avatar-background:#${background}` : "",
      ].filter(Boolean).join(";");
    } catch {}
    return `<span class="plaza-avatar${extra ? ` ${extra}` : ""}"${frameStyle ? ` style="${frameStyle}"` : ""}>${avatarUrl
      ? `<img src="${esc(avatarUrl)}" alt="">`
      : esc(initials(person?.name))}</span>`;
  }

  function relativeTime(value) {
    const time = Date.parse(value || 0);
    const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
    if (seconds < 60) return "just now";
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    return `${days}d ago`;
  }

  function plazaNotificationVerb(notification) {
    if (notification.kind === "reply") return "replied to";
    if (notification.kind === "vote") return Number(notification.vote) > 0 ? "upvoted" : "downvoted";
    return "posted";
  }

  function renderPlazaNotificationCenter() {
    const entry = host.querySelector("[data-plaza-open-updates]");
    const count = host.querySelector("[data-plaza-updates-count]");
    const list = host.querySelector("[data-plaza-updates-list]");
    if (count) {
      count.textContent = plazaUnread > 99 ? "99+" : String(plazaUnread);
      count.hidden = plazaUnread < 1;
    }
    if (entry) {
      entry.classList.toggle("has-unread", plazaUnread > 0);
      entry.setAttribute("aria-label", plazaUnread > 0
        ? `Open Plaza updates, ${plazaUnread} unread`
        : "Open Plaza updates");
    }
    const navDot = document.querySelector("[data-community-notification-dot]");
    if (navDot) navDot.hidden = plazaUnread < 1;
    if (!list) return;
    list.innerHTML = plazaNotifications.length
      ? plazaNotifications.map((notification) => `<a class="community-plaza-notification ${notification.readAt ? "" : "is-unread"}" href="/plaza/#post-${encodeURIComponent(notification.postId)}">
          ${avatar({ name: notification.actorName, avatarUrl: notification.actorAvatarUrl })}
          <span><b>${esc(notification.actorName || "Student")} ${plazaNotificationVerb(notification)}</b><strong>${esc(notification.title || "Plaza discussion")}</strong>${notification.kind === "reply" && notification.replyPreview ? `<small>${esc(notification.replyPreview)}</small>` : ""}</span>
          <time datetime="${esc(notification.createdAt)}">${esc(relativeTime(notification.createdAt))}</time>
        </a>`).join("")
      : '<p class="plaza-updates-empty">No Plaza updates yet.</p>';
  }

  async function loadPlazaNotifications() {
    if (previewMode || !user?.sub || !window.AntivergilScheduleCloud?.social) return;
    try {
      const result = await window.AntivergilScheduleCloud.social(user);
      plazaNotifications = Array.isArray(result?.plazaNotifications) ? result.plazaNotifications : [];
      plazaUnread = Math.max(0, Number(result?.plazaUnread)
        || plazaNotifications.filter((notification) => !notification.readAt).length);
      renderPlazaNotificationCenter();
    } catch {
      renderPlazaNotificationCenter();
    }
  }

  function markPlazaNotificationsRead() {
    if (!plazaNotifications.some((notification) => !notification.readAt)) return;
    const readAt = new Date().toISOString();
    for (const notification of plazaNotifications) {
      if (!notification.readAt) notification.readAt = readAt;
    }
    plazaUnread = 0;
    renderPlazaNotificationCenter();
    window.AntivergilScheduleCloud?.social(user, { action: "plaza-notifications-read" }).catch(() => {});
  }

  function openPlazaNotifications() {
    const dialog = host.querySelector(".plaza-updates-dialog");
    if (!dialog) return;
    renderPlazaNotificationCenter();
    dialog.showModal?.() || (dialog.open = true);
    markPlazaNotificationsRead();
  }

  function majorLabel(post) {
    const abbreviations = {
      "computer-science": "CS",
      "data-science": "DS",
      economics: "ECON",
      "financial-engineering": "FE",
      "operations-research": "OR",
      mathematics: "MATH",
      statistics: "STAT",
      "ma-statistics": "MA STAT",
      "statistics-phd": "PHD STAT",
      business: "BUS",
      finance: "FIN",
      analytics: "BA",
      qmss: "QMSS",
      "political-science": "POLS",
      "public-policy": "PP",
      sociology: "SOCI",
      psychology: "PSYC",
      history: "HIST",
      english: "ENGL",
      "art-history": "AHIS",
      "east-asian-studies": "EAS",
      biology: "BIO",
      chemistry: "CHEM",
      physics: "PHYS",
      "public-health": "PUBH",
      journalism: "JOUR",
      law: "LAW",
      education: "EDUC",
      other: "INTERDISC",
      "miami-computer-science": "CS",
      "miami-data-science": "DS",
      "miami-cybersecurity": "CYB",
      "miami-electrical-engineering": "ECE",
      "miami-mechanical-engineering": "MME",
      "miami-chemical-engineering": "CPB",
      "miami-architecture": "ARC",
      "miami-emerging-technology": "IMS",
      "miami-accountancy": "ACC",
      "miami-finance": "FIN",
      "miami-marketing": "MKT",
      "miami-management": "MGT",
      "miami-business-analytics": "BAIS",
      "miami-economics": "ECO",
    };
    const profilePost = post?.major
      ? post
      : posts.find((item) => item.code && item.code === post?.code) || post;
    const majorKey = String(profilePost?.major || "").toLowerCase();
    if (abbreviations[majorKey]) return abbreviations[majorKey];
    const label = window.AntivergilProfile?.majorLabel?.({
      major: profilePost?.major,
      institution: profilePost?.institution || "columbia",
    }) || String(profilePost?.major || "Undecided").replace(/[-_]/g, " ");
    if (label.length <= 10) return label;
    return label.split(/[\s/&]+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 5).toUpperCase() || "UNDECIDED";
  }

  function postComments(postId) {
    return comments.filter((comment) => String(comment.postId) === String(postId));
  }

  function plazaPointBreakdown(post) {
    const base = 2;
    const quality = Math.min(40, Math.floor(Math.max(0, Number(post?.score) || 0) / 5));
    const heat = Math.min(20, Math.max(0, Number(post?.commentCount) || 0));
    return { base, quality, heat, total: base + quality + heat };
  }

  function visiblePosts() {
    const normalized = query.toLowerCase();
    const list = posts.filter((post) =>
      (activeTopic === "all" || postTags(post).some((tag) => tag.toLowerCase() === activeTopic.toLowerCase()))
      && (!normalized || `${post.title} ${post.body} ${post.name} ${postTags(post).join(" ")}`.toLowerCase().includes(normalized)));
    if (activeSort === "top") return list.sort((a, b) => b.score - a.score);
    if (activeSort === "new") {
      return list.sort((a, b) =>
        Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));
    }
    return list.sort((a, b) => {
      const ageA = Math.max(0.25, (Date.now() - Date.parse(a.createdAt)) / 3600000);
      const ageB = Math.max(0.25, (Date.now() - Date.parse(b.createdAt)) / 3600000);
      return (b.score + b.commentCount * 2) / ageB ** 0.72 - (a.score + a.commentCount * 2) / ageA ** 0.72;
    });
  }

  function shell() {
    if (host.dataset.ready === "true") return;
    host.innerHTML = `<div class="plaza-shell">
      <div class="plaza-layout${plazaSidebarCollapsed ? " is-sidebar-collapsed" : ""}">
        <button type="button" class="plaza-sidebar-toggle" data-plaza-sidebar-toggle aria-expanded="${!plazaSidebarCollapsed}" aria-label="${plazaSidebarCollapsed ? "Show topic sidebar" : "Hide topic sidebar"}" title="${plazaSidebarCollapsed ? "Show sidebar" : "Hide sidebar"}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${plazaSidebarCollapsed ? "m6 3 5 5-5 5" : "m10 3-5 5 5 5"}"/></svg></button>
        <aside class="plaza-rail">
          <div class="plaza-rail-tools">
            <div class="plaza-search-row"><label class="plaza-search"><span class="plaza-sr-only">Search discussions</span><input type="search" data-plaza-search placeholder="Search discussions"></label><button type="button" class="plaza-new-post" data-plaza-create aria-label="New post" title="New post"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg></button></div>
            <button type="button" class="plaza-updates-entry" data-plaza-open-updates aria-label="Open Plaza updates"><span class="plaza-updates-symbol" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M5.25 8.2a4.75 4.75 0 0 1 9.5 0v2.5l1.25 2.2H4l1.25-2.2zM8.2 15a2 2 0 0 0 3.6 0"/></svg></span><span class="plaza-updates-copy"><b>Plaza updates</b></span><span class="plaza-updates-count" data-plaza-updates-count hidden>0</span></button>
          </div>
          <nav class="plaza-topics" aria-label="Plaza topics">${topicsMarkup()}</nav>
        </aside>
        <main class="plaza-feed">
          <section class="plaza-topic-summary" data-plaza-topic-summary hidden></section>
          <div class="plaza-feed-status" data-plaza-status aria-live="polite"></div>
          <div class="plaza-posts" data-plaza-list></div>
        </main>
      </div>
    </div>
    <dialog class="plaza-dialog plaza-create-dialog" aria-label="Start a discussion">
      <form class="plaza-compose-form" data-plaza-create-form>
        <header class="plaza-compose-head"><button type="button" data-plaza-close aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8"/></svg></button></header>
        <div class="plaza-compose-body">
          <div class="plaza-compose-tags">
            <div class="plaza-compose-tag-list" data-plaza-tag-list></div>
            <label class="plaza-compose-tag"><span>#</span><input data-plaza-tag-input maxlength="40" autocomplete="off" placeholder="Add a tag"></label>
          </div>
          <p class="plaza-compose-message" data-plaza-compose-message role="alert" hidden></p>
          <div class="plaza-course-picker">
            <label><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5.5 10 3l6 2.5v9L10 17l-6-2.5zM4 5.5 10 8m0 0 6-2.5M10 8v9"/></svg><input data-plaza-course-search type="search" role="combobox" aria-autocomplete="list" aria-controls="plaza-course-results" aria-expanded="false" autocomplete="off" placeholder="Search by code, course, or professor (up to 2)"></label>
            <div class="plaza-course-results" id="plaza-course-results" data-plaza-course-results role="listbox" aria-label="Course suggestions" hidden></div>
            <div class="plaza-course-selected" data-plaza-course-selected hidden></div>
          </div>
          <input class="plaza-compose-title" name="title" maxlength="140" required placeholder="Write a clear title">
          <textarea class="plaza-compose-details" name="body" maxlength="6000" required placeholder="Add the context, options, and details people need to respond well."></textarea>
        </div>
        <footer class="plaza-compose-foot"><div><span>Clear questions get better answers.</span><span data-plaza-character-count>0 / 6,000</span></div><button type="submit">Publish</button></footer>
      </form>
    </dialog>
    <dialog class="plaza-dialog plaza-course-preview-dialog" aria-labelledby="plaza-course-preview-title">
      <section class="plaza-course-preview">
        <header><span>Course details</span><button type="button" data-plaza-close aria-label="Close course details">×</button></header>
        <div class="plaza-course-preview-copy">
          <b data-course-preview-code></b>
          <h2 id="plaza-course-preview-title" data-course-preview-title></h2>
          <div class="plaza-course-preview-meta" data-course-preview-meta></div>
          <p class="plaza-course-preview-description" data-course-preview-description></p>
          <div class="plaza-course-preview-details" data-course-preview-details></div>
        </div>
      </section>
    </dialog>
    <dialog class="plaza-dialog plaza-updates-dialog" aria-label="Plaza updates">
      <section class="plaza-updates-center">
        <header><span>Replies, new posts, and votes</span><button type="button" data-plaza-close aria-label="Close updates">×</button></header>
        <div class="plaza-updates-list" data-plaza-updates-list></div>
        <footer><button type="button" data-plaza-updates-read>Mark all as read</button></footer>
      </section>
    </dialog>
    <div class="plaza-toast" data-plaza-toast role="status" aria-live="polite" hidden></div>`;
    host.dataset.ready = "true";
    bind();
    render();
  }

  function syncVisibleSidebarState() {
    host.closest(".community-app")?.classList.toggle("is-sidebar-collapsed", plazaSidebarCollapsed);
  }

  function commentMarkup(comment) {
    const menuOpen = openCommentMenuId === String(comment.id);
    return `<article class="plaza-inline-comment">
      ${avatar(comment)}
      <div class="plaza-inline-comment-body">
        <header><b>${esc(comment.name)}</b><span class="plaza-major-chip" title="${esc(majorLabel(comment))}">${esc(majorLabel(comment))}</span><time>${esc(relativeTime(comment.createdAt))}</time><div class="plaza-comment-menu-wrap">
          <button type="button" data-plaza-comment-menu="${esc(comment.id)}" aria-label="Comment actions" aria-expanded="${menuOpen}"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.35"/><circle cx="10" cy="10" r="1.35"/><circle cx="16" cy="10" r="1.35"/></svg></button>
          ${menuOpen ? `<div class="plaza-mini-menu" role="menu">${comment.canDelete ? `<button type="button" role="menuitem" data-plaza-comment-action="delete" data-comment-id="${esc(comment.id)}">Delete</button>` : ""}<button type="button" role="menuitem" data-plaza-comment-action="copy" data-comment-id="${esc(comment.id)}">Copy</button></div>` : ""}
        </div></header>
        <div class="plaza-comment-copy">${postMarkdown(comment.body)}</div>
      </div>
    </article>`;
  }

  function inlineThreadMarkup(post) {
    const thread = postComments(post.id);
    return `<section class="plaza-inline-thread">
      <div class="plaza-inline-comments">
        ${thread.length ? thread.map(commentMarkup).join("") : '<p class="plaza-inline-empty">No replies yet. Add the first one.</p>'}
      </div>
      <form class="plaza-inline-reply" data-plaza-inline-comment-form data-post-id="${esc(post.id)}">
        <textarea name="body" maxlength="2500" required placeholder="Write a reply…"></textarea>
        <button type="submit" aria-label="Send reply" title="Send reply"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>
      </form>
    </section>`;
  }

  function postMarkup(post) {
    const points = plazaPointBreakdown(post);
    const postMenuOpen = openPostMenuId === String(post.id);
    const threadExpanded = expandedPosts.has(String(post.id));
    const bodyExpanded = expandedBodies.has(String(post.id));
    const bodyText = String(post.body || "");
    const bodyPreviewLimit = 220;
    const canExpandBody = bodyText.length > 140;
    return `<article class="plaza-post${post.canDelete ? " is-own" : ""}" id="post-${esc(post.id)}" data-post-id="${esc(post.id)}">
      <div class="plaza-post-main">
        <div class="plaza-post-meta">${avatar(post, "is-post-author")}<span class="plaza-post-author">${esc(post.name)}</span><span class="plaza-major-chip" title="${esc(majorLabel(post))}">${esc(majorLabel(post))}</span><div class="plaza-post-menu-wrap">
          <button type="button" class="plaza-post-menu-trigger" data-plaza-post-menu="${esc(post.id)}" aria-label="Post actions" aria-expanded="${postMenuOpen}"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.35"/><circle cx="10" cy="10" r="1.35"/><circle cx="16" cy="10" r="1.35"/></svg></button>
          ${postMenuOpen ? `<div class="plaza-mini-menu" role="menu">${(post.canEdit || post.canDelete) ? `<button type="button" role="menuitem" data-plaza-post-action="edit" data-post-id="${esc(post.id)}">Edit</button>` : ""}${post.canDelete ? `<button type="button" role="menuitem" data-plaza-post-action="delete" data-post-id="${esc(post.id)}">Delete</button>` : ""}<button type="button" role="menuitem" data-plaza-post-action="share" data-post-id="${esc(post.id)}">Share</button><button type="button" role="menuitem" data-plaza-copy-post="${esc(post.id)}">Copy</button><button type="button" role="menuitem" data-plaza-copy-post-link="${esc(post.id)}">Copy link</button><button type="button" role="menuitem" data-plaza-quote-post="${esc(post.id)}">Quote</button></div>` : ""}
        </div></div>
        <button type="button" class="plaza-post-open" data-plaza-toggle-thread="${esc(post.id)}"><h2>${esc(post.title)}</h2></button>
        <div class="plaza-post-copy${bodyExpanded ? " is-expanded" : ""}">${postMarkdown(bodyExpanded ? bodyText : bodyText.slice(0, bodyPreviewLimit))}${!bodyExpanded && canExpandBody ? "<p>…</p>" : ""}</div>
        ${attachedCoursesMarkup(post)}
        <div class="plaza-post-label-row"><div class="plaza-post-tags">${postTags(post).map((tag) => `<button type="button" class="plaza-topic-chip" data-plaza-tag-link="${esc(tag)}" aria-label="Open ${esc(topicLabel(tag))} discussions">${esc(topicLabel(tag))}</button>`).join("")}</div>${canExpandBody ? `<button type="button" class="plaza-expand-body${bodyExpanded ? " is-expanded" : ""}" data-plaza-expand-body="${esc(post.id)}" aria-expanded="${bodyExpanded}" aria-label="${bodyExpanded ? "Show less" : "Read full post"}" title="${bodyExpanded ? "Show less" : "Read full post"}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></button>` : ""}</div>
        <footer class="plaza-post-actions">
          <div class="plaza-votes" aria-label="Post score">
            <button type="button" data-plaza-vote="1" class="${post.myVote === 1 ? "is-active" : ""}" aria-label="Upvote" title="Upvote"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 12 5-5 5 5"/></svg></button>
            <b>${Number(post.score) || 0}</b>
            <button type="button" data-plaza-vote="-1" class="${post.myVote === -1 ? "is-active" : ""}" aria-label="Downvote" title="Downvote"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></button>
          </div>
          <button type="button" class="plaza-action-pill" data-plaza-toggle-thread="${esc(post.id)}" aria-expanded="${threadExpanded}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4.5h12v8H9l-4 3v-3H4z"/></svg><span>${post.commentCount || 0}</span></button>
          <span class="plaza-post-tail"><time>${esc(relativeTime(post.createdAt))}</time><span class="plaza-point-info" tabindex="0" aria-label="${points.total} Plaza points">i<span role="tooltip">${points.total} pt</span></span></span>
        </footer>
      </div>
      ${threadExpanded ? inlineThreadMarkup(post) : ""}
    </article>`;
  }

  function render() {
    shell();
    host.querySelectorAll("[data-plaza-topic]").forEach((button) =>
      button.classList.toggle("is-active", button.dataset.plazaTopic === activeTopic));
    host.querySelectorAll("[data-plaza-sort]").forEach((button) => {
      const active = button.dataset.plazaSort === activeSort;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    const topicNav = host.querySelector(".plaza-topics");
    if (topicNav) topicNav.innerHTML = topicsMarkup();
    const topicSummary = host.querySelector("[data-plaza-topic-summary]");
    const visible = visiblePosts();
    if (topicSummary) {
      topicSummary.hidden = activeTopic === "all";
      topicSummary.innerHTML = activeTopic === "all"
        ? ""
        : `<h1>#${esc(topicLabel(activeTopic))}</h1><p>${visible.length} ${visible.length === 1 ? "discussion" : "discussions"}</p>`;
    }
    const status = host.querySelector("[data-plaza-status]");
    const list = host.querySelector("[data-plaza-list]");
    if (loading) {
      status.textContent = "Loading discussions…";
      list.innerHTML = `<div class="plaza-loading"><i></i><i></i><i></i></div>`;
      return;
    }
    status.textContent = "";
    list.innerHTML = visible.length
      ? visible.map(postMarkup).join("")
      : `<section class="plaza-empty"><b>No discussions here yet.</b><p>Start the first conversation in this topic.</p><button type="button" data-plaza-create>Start a discussion</button></section>`;
  }

  function renderPostDialog() {
    const post = posts.find((item) => String(item.id) === String(selectedPostId));
    if (!post) return;
    const thread = postComments(post.id);
    const target = host.querySelector("[data-plaza-post-body]");
    target.innerHTML = `<article class="plaza-detail">
      <header class="plaza-detail-head"><button type="button" data-plaza-close aria-label="Close">←</button><span>${esc(postTags(post).map(topicLabel).join(" · "))}</span>${post.canDelete ? `<button type="button" class="plaza-delete-post" data-plaza-delete-post="${esc(post.id)}" aria-label="Delete this discussion" title="Delete discussion"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2m2 0-.7 10H6.7L6 6m3 3v4m2-4v4"/></svg></button>` : ""}</header>
      <div class="plaza-detail-author">${avatar(post, "is-large")}<div><b>${esc(post.name)}</b><span>${esc(relativeTime(post.createdAt))}</span></div></div>
      <h2 id="plaza-post-title">${esc(post.title)}</h2>
      <div class="plaza-detail-copy">${postMarkdown(post.body)}</div>
      ${attachedCoursesMarkup(post, true)}
      <div class="plaza-detail-votes"><button type="button" data-plaza-vote="1" data-detail-vote class="${post.myVote === 1 ? "is-active" : ""}">↑ Upvote</button><b>${post.score}</b><button type="button" data-plaza-vote="-1" data-detail-vote class="${post.myVote === -1 ? "is-active" : ""}">↓</button></div>
      <section class="plaza-comments"><h3>${thread.length} ${thread.length === 1 ? "comment" : "comments"}</h3>
        ${thread.length ? thread.map((comment) => `<article class="plaza-comment">${avatar(comment)}<div><header><b>${esc(comment.name)}</b><time>${esc(relativeTime(comment.createdAt))}</time></header><div class="plaza-comment-copy">${postMarkdown(comment.body)}</div></div></article>`).join("") : '<p class="plaza-comment-empty">No comments yet. Add the first useful answer.</p>'}
      </section>
      <form class="plaza-comment-form" data-plaza-comment-form><textarea name="body" maxlength="2500" required placeholder="Add a helpful reply…"></textarea><button type="submit">Reply</button></form>
    </article>`;
    const dialog = host.querySelector(".plaza-post-dialog");
    if (!dialog.open) dialog.showModal?.() || (dialog.open = true);
  }

  function openCreate(editId = "") {
    const dialog = host.querySelector(".plaza-create-dialog");
    const post = editId ? posts.find((item) => String(item.id) === String(editId)) : null;
    editingPostId = post ? String(post.id) : null;
    composeTags = post ? [...postTags(post)] : [];
    renderComposeTags();
    showComposeMessage("");
    composeCourses = post
      ? (Array.isArray(post.courses) && post.courses.length ? post.courses : post.course ? [post.course] : [])
        .map(normalizeCourse)
        .filter(Boolean)
        .slice(0, maxCourses)
      : [];
    courseResults = [];
    renderCoursePicker("");
    const form = dialog.querySelector("[data-plaza-create-form]");
    const title = form?.querySelector('input[name="title"]');
    const body = form?.querySelector('textarea[name="body"]');
    const tagInput = form?.querySelector("[data-plaza-tag-input]");
    if (title) title.value = post?.title || "";
    if (body) body.value = post?.body || "";
    if (tagInput) tagInput.value = "";
    const count = form?.querySelector("[data-plaza-character-count]");
    if (count) count.textContent = `${String(post?.body || "").length.toLocaleString()} / 6,000`;
    const submit = form?.querySelector('[type="submit"]');
    if (submit) submit.textContent = editingPostId ? "Save changes" : "Publish";
    dialog.setAttribute("aria-label", editingPostId ? "Edit discussion" : "Start a discussion");
    const search = dialog.querySelector("[data-plaza-course-search]");
    if (search) search.value = "";
    dialog.showModal?.() || (dialog.open = true);
    title?.focus();
  }

  function openPost(id) {
    selectedPostId = String(id);
    renderPostDialog();
  }

  function showToast(message, error = false) {
    const toast = host.querySelector("[data-plaza-toast]");
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.toggle("is-error", error);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
      setTimeout(() => { toast.hidden = true; }, 180);
    }, 2800);
  }

  async function call(body) {
    if (previewMode) return previewCall(body);
    if (!user?.sub) throw new Error("Sign in to use Plaza.");
    if (!window.AntivergilScheduleCloud?.plaza) throw new Error("Plaza is temporarily unavailable.");
    return window.AntivergilScheduleCloud.plaza(user, body);
  }

  async function previewCall(body) {
    if (["post-create", "post-update", "comment-create", "vote"].includes(body?.action)) {
      return { ok: true };
    }
    return { posts: structuredClone(previewPosts), comments: structuredClone(previewComments) };
  }

  async function load(force = false) {
    if (loading || (loaded && !force)) return;
    loading = true;
    render();
    try {
      const result = await call();
      posts = Array.isArray(result.posts) ? result.posts : [];
      comments = Array.isArray(result.comments) ? result.comments : [];
      backendTopicCounts = Array.isArray(result.topics) ? result.topics : [];
      loaded = true;
      if (!previewMode) loadPlazaNotifications();
    } catch (error) {
      posts = [];
      comments = [];
      loaded = false;
      showToast(error.message || "Could not load Plaza.", true);
    } finally {
      loading = false;
      render();
      focusSharedPost();
    }
  }

  function focusSharedPost() {
    const match = location.hash.match(/^#post-(.+)$/);
    const postId = match?.[1] || localStorage.getItem(lastPostKey) || "";
    if (!postId) return;
    if (!posts.some((post) => String(post.id) === postId)) return;
    let needsRender = false;
    if (!expandedPosts.has(postId)) {
      expandedPosts.add(postId);
      persistExpandedPosts();
      needsRender = true;
    }
    if (!visiblePosts().some((post) => String(post.id) === postId) && activeTopic !== "all") {
      activeTopic = "all";
      needsRender = true;
    }
    if (needsRender) render();
    requestAnimationFrame(() => {
      const card = document.getElementById(`post-${postId}`);
      if (!card) return;
      card.scrollIntoView({ block: "center", behavior: "smooth" });
      card.classList.add("is-shared-target");
      setTimeout(() => card.classList.remove("is-shared-target"), 2200);
    });
  }

  function persistExpandedPosts() {
    try {
      localStorage.setItem(expandedPostsKey, JSON.stringify([...expandedPosts]));
    } catch {
      // Local storage can be unavailable in restricted browsing contexts.
    }
  }

  async function vote(postId, value) {
    if (previewMode) {
      const post = posts.find((item) => String(item.id) === String(postId));
      if (!post) return;
      const next = post.myVote === value ? 0 : value;
      post.score += next - post.myVote;
      post.myVote = next;
      render();
      return;
    }
    const post = posts.find((item) => String(item.id) === String(postId));
    if (!post) return;
    const previous = { score: post.score, myVote: post.myVote };
    const next = post.myVote === value ? 0 : value;
    post.score += next - post.myVote;
    post.myVote = next;
    render();
    try {
      await call({ action: "vote", postId, value: next });
    } catch (error) {
      Object.assign(post, previous);
      render();
      showToast(error.message || "Could not save vote.", true);
    }
  }

  async function deletePost(postId) {
    if (!window.confirm("Delete this discussion? This cannot be undone.")) return;
    const button = host.querySelector(`[data-plaza-delete-post="${CSS.escape(String(postId))}"]`);
    if (button) button.disabled = true;
    try {
      if (previewMode) {
        const index = previewPosts.findIndex((post) => String(post.id) === String(postId));
        if (index >= 0) previewPosts.splice(index, 1);
        for (let item = previewComments.length - 1; item >= 0; item -= 1) {
          if (String(previewComments[item].postId) === String(postId)) previewComments.splice(item, 1);
        }
      } else {
        await call({ action: "post-delete", postId });
      }
      posts = posts.filter((post) => String(post.id) !== String(postId));
      comments = comments.filter((comment) => String(comment.postId) !== String(postId));
      backendTopicCounts = [];
      expandedPosts.delete(String(postId));
      openPostMenuId = null;
      render();
      if (!previewMode) await load(true);
      showToast("Discussion deleted.");
    } catch (error) {
      if (button) button.disabled = false;
      showToast(error.message || "Could not delete discussion.", true);
    }
  }

  function toggleThread(postId) {
    const key = String(postId);
    const opening = !expandedPosts.has(key);
    if (opening) expandedPosts.add(key);
    else expandedPosts.delete(key);
    persistExpandedPosts();
    try {
      if (opening) {
        localStorage.setItem(lastPostKey, key);
        history.replaceState(history.state, "", `#post-${key}`);
      } else {
        if (localStorage.getItem(lastPostKey) === key) localStorage.removeItem(lastPostKey);
        if (location.hash === `#post-${key}`) history.replaceState(history.state, "", `${location.pathname}${location.search}`);
      }
    } catch {
      // Keep the visual state even if browser history storage is unavailable.
    }
    openPostMenuId = null;
    openCommentMenuId = null;
    render();
    if (expandedPosts.has(key)) {
      requestAnimationFrame(() => {
        host.querySelector(`[data-post-id="${CSS.escape(key)}"] .plaza-inline-thread`)?.scrollIntoView({ block: "nearest" });
      });
    }
  }

  async function copyText(value, message = "Copied.") {
    try {
      await navigator.clipboard.writeText(value);
      showToast(message);
    } catch {
      showToast("Could not copy.", true);
    }
  }

  function quotePost(postId) {
    const post = posts.find((item) => String(item.id) === String(postId));
    if (!post) return;
    expandedPosts.add(String(post.id));
    persistExpandedPosts();
    render();
    requestAnimationFrame(() => {
      const form = host.querySelector(`[data-plaza-inline-comment-form][data-post-id="${CSS.escape(String(post.id))}"]`);
      const textarea = form?.querySelector("textarea");
      if (!textarea) return;
      textarea.value = `> ${String(post.title || "").trim()}\n\n`;
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      form.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  async function sharePost(post) {
    if (!post) return;
    const url = `${location.href.split("#")[0]}#post-${post.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: post.title, url });
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    await copyText(url, "Discussion link copied.");
  }

  async function deleteComment(commentId) {
    const comment = comments.find((item) => String(item.id) === String(commentId));
    if (!comment || !window.confirm("Delete this reply? This cannot be undone.")) return;
    try {
      if (previewMode) {
        const index = previewComments.findIndex((item) => String(item.id) === String(commentId));
        if (index >= 0) previewComments.splice(index, 1);
      } else {
        await call({ action: "comment-delete", commentId });
      }
      comments = comments.filter((item) => String(item.id) !== String(commentId));
      const post = posts.find((item) => String(item.id) === String(comment.postId));
      if (post) post.commentCount = Math.max(0, Number(post.commentCount || 0) - 1);
      openCommentMenuId = null;
      render();
      if (!previewMode) await load(true);
      showToast("Reply deleted.");
    } catch (error) {
      showToast(error.message || "Could not delete reply.", true);
    }
  }

  function bind() {
    host.addEventListener("click", (event) => {
      if (event.target.closest("[data-plaza-sidebar-toggle]")) {
        plazaSidebarCollapsed = !plazaSidebarCollapsed;
        try { localStorage.setItem("antivergil-plaza-sidebar-collapsed", String(plazaSidebarCollapsed)); } catch {}
        const layout = host.querySelector(".plaza-layout");
        const toggle = host.querySelector("[data-plaza-sidebar-toggle]");
        layout?.classList.toggle("is-sidebar-collapsed", plazaSidebarCollapsed);
        syncVisibleSidebarState();
        if (toggle) {
          toggle.setAttribute("aria-expanded", String(!plazaSidebarCollapsed));
          toggle.setAttribute("aria-label", plazaSidebarCollapsed ? "Show topic sidebar" : "Hide topic sidebar");
          toggle.title = plazaSidebarCollapsed ? "Show sidebar" : "Hide sidebar";
          const path = toggle.querySelector("path");
          if (path) path.setAttribute("d", plazaSidebarCollapsed ? "m6 3 5 5-5 5" : "m10 3-5 5 5 5");
        }
        return;
      }
      if (event.target.closest("[data-plaza-open-updates]")) {
        openPlazaNotifications();
        return;
      }
      if (event.target.closest("[data-plaza-updates-read]")) {
        markPlazaNotificationsRead();
        return;
      }
      const create = event.target.closest("[data-plaza-create]");
      if (create) return openCreate();
      const coursePreview = event.target.closest("[data-plaza-course-preview]");
      if (coursePreview) {
        openCoursePreview({
          code: coursePreview.dataset.courseCode,
          title: coursePreview.dataset.courseTitle,
          instructor: coursePreview.dataset.courseInstructor,
          termLabel: coursePreview.dataset.courseTerm,
          classId: coursePreview.dataset.courseSection,
        });
        return;
      }
      const expandBody = event.target.closest("[data-plaza-expand-body]");
      if (expandBody) {
        const id = String(expandBody.dataset.plazaExpandBody || "");
        if (expandedBodies.has(id)) expandedBodies.delete(id);
        else expandedBodies.add(id);
        try { localStorage.setItem(expandedBodiesKey, JSON.stringify([...expandedBodies])); } catch {}
        render();
        return;
      }
      const copyPost = event.target.closest("[data-plaza-copy-post]");
      if (copyPost) {
        const post = posts.find((item) => String(item.id) === String(copyPost.dataset.plazaCopyPost));
        if (!post) return;
        copyText(`${post.title}\n\n${post.body}\n\n${location.origin}/plaza/#post-${post.id}`, "Post copied.");
        openPostMenuId = null;
        render();
        return;
      }
      const copyPostLink = event.target.closest("[data-plaza-copy-post-link]");
      if (copyPostLink) {
        const postId = copyPostLink.dataset.plazaCopyPostLink;
        if (!posts.some((item) => String(item.id) === String(postId))) return;
        copyText(`${location.origin}/plaza/#post-${postId}`, "Post link copied.");
        openPostMenuId = null;
        render();
        return;
      }
      const quote = event.target.closest("[data-plaza-quote-post]");
      if (quote) {
        openPostMenuId = null;
        quotePost(quote.dataset.plazaQuotePost);
        return;
      }
      const close = event.target.closest("[data-plaza-close]");
      if (close) {
        close.closest("dialog")?.close();
        return;
      }
      const removeTag = event.target.closest("[data-plaza-remove-tag]");
      if (removeTag) return;
      const topic = event.target.closest("[data-plaza-topic]");
      if (topic) {
        openTopic(topic.dataset.plazaTopic);
        return;
      }
      const topicLink = event.target.closest("[data-plaza-tag-link]");
      if (topicLink) {
        openTopic(topicLink.dataset.plazaTagLink);
        return;
      }
      const sort = event.target.closest("[data-plaza-sort]");
      if (sort) {
        activeSort = sort.dataset.plazaSort;
        render();
        return;
      }
      const postMenuButton = event.target.closest("[data-plaza-post-menu]");
      if (postMenuButton) {
        const id = String(postMenuButton.dataset.plazaPostMenu);
        openPostMenuId = openPostMenuId === id ? null : id;
        openCommentMenuId = null;
        render();
        return;
      }
      const commentMenuButton = event.target.closest("[data-plaza-comment-menu]");
      if (commentMenuButton) {
        const id = String(commentMenuButton.dataset.plazaCommentMenu);
        openCommentMenuId = openCommentMenuId === id ? null : id;
        openPostMenuId = null;
        render();
        return;
      }
      const postAction = event.target.closest("[data-plaza-post-action]");
      if (postAction) {
        const post = posts.find((item) => String(item.id) === String(postAction.dataset.postId));
        const action = postAction.dataset.plazaPostAction;
        openPostMenuId = null;
        render();
        if (action === "edit") openCreate(postAction.dataset.postId);
        if (action === "delete") deletePost(postAction.dataset.postId);
        if (action === "share") sharePost(post);
        if (action === "copy") copyText(`${location.href.split("#")[0]}#post-${postAction.dataset.postId}`, "Discussion link copied.");
        return;
      }
      const commentAction = event.target.closest("[data-plaza-comment-action]");
      if (commentAction) {
        const comment = comments.find((item) => String(item.id) === String(commentAction.dataset.commentId));
        const action = commentAction.dataset.plazaCommentAction;
        openCommentMenuId = null;
        render();
        if (action === "delete") deleteComment(commentAction.dataset.commentId);
        if (action === "copy" && comment) copyText(`${comment.name}: ${comment.body}\n${location.href.split("#")[0]}#post-${comment.postId}`, "Reply copied.");
        return;
      }
      const threadToggle = event.target.closest("[data-plaza-toggle-thread]");
      if (threadToggle) {
        toggleThread(threadToggle.dataset.plazaToggleThread);
        return;
      }
      const voteButton = event.target.closest("[data-plaza-vote]");
      if (voteButton) {
        const article = voteButton.closest("[data-post-id]");
        const postId = article?.dataset.postId || selectedPostId;
        if (postId) vote(postId, Number(voteButton.dataset.plazaVote));
        return;
      }
      if (!event.target.closest(".plaza-post-menu-wrap, .plaza-comment-menu-wrap")
        && (openPostMenuId || openCommentMenuId)) {
        openPostMenuId = null;
        openCommentMenuId = null;
        render();
      }
    });
    host.addEventListener("input", (event) => {
      if (event.target.matches("[data-plaza-tag-input]") && event.target.value.includes(",")) {
        const values = event.target.value.split(",");
        event.target.value = "";
        values.forEach(addComposeTag);
        return;
      }
      if (event.target.matches("[data-plaza-course-search]")) {
        courseMenuIndex = 0;
        renderCoursePicker(event.target.value);
        return;
      }
      if (event.target.matches("[data-plaza-search]")) {
        query = event.target.value.trim();
        render();
      }
    });
    host.addEventListener("keydown", (event) => {
      if (event.target.matches("[data-plaza-tag-input]") && !event.isComposing) {
        if (event.key === "Enter" || event.key === ",") {
          event.preventDefault();
          commitComposeTag();
          return;
        }
        if (event.key === "Backspace" && !event.target.value && composeTags.length) {
          composeTags.pop();
          renderComposeTags();
          host.querySelector("[data-plaza-tag-input]")?.focus();
          return;
        }
      }
      if (!event.target.matches("[data-plaza-course-search]") || event.isComposing) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!courseResults.length) renderCoursePicker(event.target.value);
        const menu = host.querySelector("[data-plaza-course-results]");
        if (menu && courseResults.length) {
          menu.hidden = false;
          event.target.setAttribute("aria-expanded", "true");
        }
        moveCourseSelection(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (event.key === "Enter" && courseResults.length) {
        event.preventDefault();
        event.stopPropagation();
        selectCourse();
        return;
      }
      if (event.key === "Escape" && courseResults.length) {
        event.preventDefault();
        event.stopPropagation();
        closeCourseResults();
      }
    });
    host.addEventListener("input", (event) => {
      if (!event.target.matches('.plaza-compose-details')) return;
      const count = host.querySelector("[data-plaza-character-count]");
      if (count) count.textContent = `${event.target.value.length.toLocaleString()} / 6,000`;
    });
    host.addEventListener("submit", async (event) => {
      const createForm = event.target.closest("[data-plaza-create-form]");
      const commentForm = event.target.closest("[data-plaza-inline-comment-form]");
      if (!createForm && !commentForm) return;
      event.preventDefault();
      const button = event.target.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        if (createForm) {
          commitComposeTag();
          if (!composeTags.length) throw new Error("Add at least one tag.");
          const data = new FormData(createForm);
          const wasEditing = Boolean(editingPostId);
          const result = await call({
            action: wasEditing ? "post-update" : "post-create",
            ...(wasEditing ? { postId: editingPostId } : {}),
            tags: [...composeTags],
            title: data.get("title"),
            body: data.get("body"),
            course: composeCourses[0] || null,
            courses: composeCourses,
          });
          if (previewMode) {
            if (wasEditing) {
              const existing = previewPosts.find((post) => String(post.id) === String(editingPostId));
              if (existing) Object.assign(existing, {
                tags: [...composeTags],
                topic: composeTags[0],
                title: String(data.get("title")).trim(),
                body: String(data.get("body")).trim(),
                course: composeCourses[0] || null,
                courses: [...composeCourses],
                updatedAt: new Date().toISOString(),
              });
            } else {
              previewPosts.unshift({
                id: `preview-${Date.now()}`, tags: [...composeTags], topic: composeTags[0], title: String(data.get("title")).trim(),
                body: String(data.get("body")).trim(), score: 1, myVote: 1, commentCount: 0,
                createdAt: new Date().toISOString(), code: "preview", name: user?.name || "Preview Student",
                points: 0, avatarUrl: String(user?.avatarUrl || ""), course: composeCourses[0] || null,
                courses: [...composeCourses], canDelete: true, canEdit: true,
              });
            }
          }
          editingPostId = null;
          composeTags = [];
          renderComposeTags();
          composeCourses = [];
          renderCoursePicker("");
          createForm.closest("dialog").close();
          createForm.reset();
          const submit = createForm.querySelector('[type="submit"]');
          if (submit) submit.textContent = "Publish";
          const count = host.querySelector("[data-plaza-character-count]");
          if (count) count.textContent = "0 / 6,000";
          await load(true);
          if (result?.post && !wasEditing) {
            showToast(result?.awarded ? "Discussion published. +1 point." : "Discussion published.");
            if (Number.isFinite(Number(result?.points))) {
              window.dispatchEvent(new CustomEvent("antivergil-points-updated", { detail: { points: Number(result.points) } }));
            }
          } else if (wasEditing) {
            showToast("Discussion updated.");
          }
        } else {
          const postId = commentForm.dataset.postId;
          const data = new FormData(commentForm);
          const result = await call({
            action: "comment-create",
            postId,
            body: data.get("body"),
          });
          if (previewMode) {
            previewComments.push({
              id: `preview-comment-${Date.now()}`, postId,
              code: "preview", name: user?.name || "Preview Student", points: 0,
              avatarUrl: String(user?.avatarUrl || ""), body: String(data.get("body")).trim(),
              createdAt: new Date().toISOString(), canDelete: true,
            });
            const post = previewPosts.find((item) => String(item.id) === String(postId));
            if (post) post.commentCount += 1;
          }
          commentForm.reset();
          await load(true);
          if (result?.comment) {
            showToast(result?.awarded ? "Reply posted. +1 point." : "Reply posted.");
            if (Number.isFinite(Number(result?.points))) {
              window.dispatchEvent(new CustomEvent("antivergil-points-updated", { detail: { points: Number(result.points) } }));
            }
          }
        }
      } catch (error) {
        if (createForm) showComposeMessage(error.message || "Could not publish.");
        else showToast(error.message || "Could not publish.", true);
      } finally {
        button.disabled = false;
      }
    });
  }

  window.AntivergilPlaza = {
    setAccount(account) {
      user = account || null;
      if (!host.hidden) {
        shell();
        load();
      }
    },
    async refresh(account = user) {
      user = account || user;
      loaded = false;
      if (!host.hidden) {
        shell();
        await load(true);
      }
    },
    async publishPost({ title = "", body = "", tags = [], course = null, courses = [] } = {}) {
      const cleanTitle = String(title || "").trim().slice(0, 140);
      const cleanBody = String(body || "").trim().slice(0, 6000);
      const cleanTags = [...new Set((Array.isArray(tags) ? tags : [])
        .map(cleanTag)
        .filter(Boolean))]
        .slice(0, maxTags);
      const seenCourses = new Set();
      const cleanCourses = (Array.isArray(courses) ? [...courses, course] : [course])
        .map(normalizeCourse)
        .filter((entry) => {
          if (!entry) return false;
          const key = entry.code.toUpperCase();
          if (seenCourses.has(key)) return false;
          seenCourses.add(key);
          return true;
        })
        .slice(0, maxCourses);
      if (cleanTitle.length < 3) throw new Error("A Plaza title with at least 3 characters is required.");
      if (!cleanBody) throw new Error("A Plaza post body is required.");
      if (!cleanTags.length) throw new Error("Add at least one Plaza tag.");
      const result = await call({
        action: "post-create",
        tags: cleanTags,
        title: cleanTitle,
        body: cleanBody,
        course: cleanCourses[0] || null,
        courses: cleanCourses,
      });
      let post = result?.post || null;
      if (previewMode) {
        post = {
          id: `preview-${Date.now()}`,
          tags: cleanTags,
          topic: cleanTags[0],
          title: cleanTitle,
          body: cleanBody,
          score: 1,
          myVote: 1,
          commentCount: 0,
          createdAt: new Date().toISOString(),
          code: "preview",
          name: user?.name || "Preview Student",
          points: 0,
          avatarUrl: String(user?.avatarUrl || ""),
          course: cleanCourses[0] || null,
          courses: cleanCourses,
          canDelete: true,
        };
        previewPosts.unshift(post);
      }
      if (post?.id) {
        const postKey = String(post.id);
        expandedPosts.add(postKey);
        persistExpandedPosts();
        try {
          localStorage.setItem(lastPostKey, postKey);
          if (!host.hidden) history.replaceState(history.state, "", `#post-${postKey}`);
        } catch {
          // The post still exists even if local navigation state is unavailable.
        }
      }
      loaded = false;
      if (!host.hidden && host.dataset.ready === "true") await load(true);
      return {
        post,
        url: post?.id ? `${location.origin}/plaza/#post-${post.id}` : `${location.origin}/plaza/`,
      };
    },
    async replyToPost({ postId = "", body = "" } = {}) {
      const targetId = String(postId || "");
      const cleanBody = String(body || "").trim().slice(0, 2500);
      if (!/^\d{1,19}$/.test(targetId)) throw new Error("The Plaza post ID is missing or invalid.");
      if (!cleanBody) throw new Error("A Plaza reply body is required.");
      const result = await call({
        action: "comment-create",
        postId: targetId,
        body: cleanBody,
      });
      let comment = result?.comment || null;
      if (previewMode) {
        comment = {
          id: `preview-comment-${Date.now()}`,
          postId: targetId,
          code: "preview",
          name: user?.name || "Preview Student",
          points: 0,
          avatarUrl: String(user?.avatarUrl || ""),
          body: cleanBody,
          createdAt: new Date().toISOString(),
          canDelete: true,
        };
        previewComments.push(comment);
        const post = previewPosts.find((item) => String(item.id) === targetId);
        if (post) post.commentCount = Number(post.commentCount || 0) + 1;
      }
      loaded = false;
      if (!host.hidden && host.dataset.ready === "true") await load(true);
      return {
        comment,
        postId: targetId,
        url: `${location.origin}/plaza/#post-${targetId}`,
      };
    },
    show() {
      shell();
      syncVisibleSidebarState();
      load();
      loadPlazaNotifications();
      if (location.hash === "#create") requestAnimationFrame(openCreate);
    },
    setTopic(topic) {
      activeTopic = cleanTag(topic) || "all";
      if (host.dataset.ready === "true") render();
    },
  };

  function openTopic(topic) {
    const next = cleanTag(topic);
    if (window.AntivergilCommunity?.openPlazaTopic) {
      window.AntivergilCommunity.openPlazaTopic(next);
      return;
    }
    activeTopic = next || "all";
    render();
  }
})();
