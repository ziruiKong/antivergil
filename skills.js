(() => {
  const categories = ["All", "Courses", "Academic", "Schedule", "Calendar", "Plaza", "Interface", "Web"];
  const tools = [
    { name: "query_courses", signature: "query_courses({ query, limit, term? })", description: "Search all historical terms by course code, title, department, or instructor and return the terms where each course appears.", category: "Courses", popular: true },
    { name: "get_course_details", signature: "get_course_details({ code, classId, term? })", description: "Read exact sections, meeting times, instructors, enrollment, prerequisites, restrictions, and descriptions.", category: "Courses", popular: true },
    { name: "read_academic_record", signature: "read_academic_record({})", description: "Read every saved completed course, grade, credit value, term, and the calculated cumulative GPA.", category: "Academic", popular: true },
    { name: "add_courses_to_schedule", signature: "add_courses_to_schedule({ courses })", description: "Add multiple courses in one confirmed operation and automatically render every weekly meeting in the calendar.", category: "Schedule", popular: true },
    { name: "search_plaza_history", signature: "search_plaza_history({ query?, course?, limit? })", description: "Search all Plaza posts and replies for course reputation, student feedback, workload, instructors, and prior discussions.", category: "Plaza", popular: true },
    { name: "read_calendar_events", signature: "read_calendar_events({ startDate?, endDate? })", description: "Read personal events, tasks, study blocks, courses, holidays, and academic dates from the calendar.", category: "Calendar", popular: true },
    { name: "navigate", signature: "navigate({ page })", description: "Open a top-level Antivergil page such as Browse, Calendar, Plaza, Profile, or Academic record.", category: "Interface" },
    { name: "search_courses", signature: "search_courses({ query })", description: "Search course data inside the conversation for a course, topic, department, or instructor.", category: "Courses" },
    { name: "list_catalog_departments", signature: "list_catalog_departments({ term? })", description: "List departments across all available history or one specified semester, including course counts and covered terms.", category: "Courses" },
    { name: "browse_catalog_department", signature: "browse_catalog_department({ department, term?, offset, limit })", description: "Page through a department without requiring keyword search, across all history or one exact term.", category: "Courses" },
    { name: "open_browse_department", signature: "open_browse_department({ department, term? })", description: "Open Browse with a department and optional academic term filter already applied.", category: "Courses" },
    { name: "open_instructor_page", signature: "open_instructor_page({ name })", description: "Open an instructor’s Antivergil teaching profile by full name.", category: "Courses" },
    { name: "read_schedule", signature: "read_schedule({})", description: "Read the current course schedule and deterministic meeting-time conflicts.", category: "Schedule" },
    { name: "add_course_to_schedule", signature: "add_course_to_schedule({ code, classId? })", description: "Add one section to the schedule and automatically render its weekly calendar meetings.", category: "Schedule" },
    { name: "remove_course_from_schedule", signature: "remove_course_from_schedule({ code, classId? })", description: "Remove one scheduled course section and its generated course calendar entries after confirmation.", category: "Schedule" },
    { name: "create_calendar_event", signature: "create_calendar_event({ title, date, source, ... })", description: "Create a non-course personal event, task, appointment, or study block.", category: "Calendar" },
    { name: "update_calendar_event", signature: "update_calendar_event({ id, ...fields })", description: "Update an existing personal or study calendar entry by its exact event ID.", category: "Calendar" },
    { name: "delete_calendar_event", signature: "delete_calendar_event({ id })", description: "Delete an existing calendar entry after explicit confirmation.", category: "Calendar" },
    { name: "publish_plaza_post", signature: "publish_plaza_post({ title, body, tags, courses? })", description: "Publish a public discussion with one to five tags and up to two related courses after confirmation.", category: "Plaza" },
    { name: "reply_to_plaza_post", signature: "reply_to_plaza_post({ postId, body })", description: "Add a public reply under an existing Plaza discussion.", category: "Plaza" },
    { name: "read_plaza_post", signature: "read_plaza_post({ postId?, postTitle? })", description: "Read one discussion and its replies, including exact reply IDs.", category: "Plaza" },
    { name: "read_latest_plaza_posts", signature: "read_latest_plaza_posts({ query?, limit?, sort? })", description: "Read recent or trending Plaza posts with links, scores, tags, and reply counts.", category: "Plaza" },
    { name: "delete_plaza_post", signature: "delete_plaza_post({ postId?, postTitle? })", description: "Delete an owned discussion after explicit confirmation.", category: "Plaza" },
    { name: "delete_plaza_reply", signature: "delete_plaza_reply({ commentId })", description: "Delete an owned Plaza reply after explicit confirmation.", category: "Plaza" },
    { name: "vote_plaza_post", signature: "vote_plaza_post({ postId?, postTitle?, value })", description: "Upvote, downvote, or clear a vote on an existing discussion.", category: "Plaza" },
    { name: "set_theme", signature: "set_theme({ name?, bg, surface, ink, accent, radius? })", description: "Apply a reversible site palette using six-digit hexadecimal colors.", category: "Interface" },
    { name: "reset_theme", signature: "reset_theme({})", description: "Restore the original Antivergil appearance.", category: "Interface" },
    { name: "web_research", signature: "Automatic when site data is insufficient", description: "Search the public web for current announcements, faculty homepages, policies, and external course context. Results include source links.", category: "Web" },
  ];

  const colors = {
    Courses: ["#e5eee5", "#3d6c47"],
    Academic: ["#f1e9d8", "#7b5a1e"],
    Schedule: ["#e5eaf3", "#3d5f89"],
    Calendar: ["#ebe7f2", "#655185"],
    Plaza: ["#f2e4df", "#86503d"],
    Interface: ["#ecece8", "#525650"],
    Web: ["#e7eef0", "#3c6872"],
  };
  const icons = {
    Courses: "CRS",
    Academic: "GPA",
    Schedule: "SCH",
    Calendar: "CAL",
    Plaza: "PLZ",
    Interface: "UI",
    Web: "WEB",
  };

  const popularHost = document.querySelector("#skills-popular");
  const popularSection = document.querySelector("#skills-popular-section");
  const groupsHost = document.querySelector("#skills-groups");
  const empty = document.querySelector("#skills-empty");
  const filtersHost = document.querySelector("#skills-filters");
  const search = document.querySelector("#skills-search");
  const resultCount = document.querySelector("#skills-result-count");
  const allTitle = document.querySelector("#skills-all-title");
  const skillCount = document.querySelector("[data-skill-count]");
  let category = "All";
  let query = "";

  if (skillCount) skillCount.textContent = `${tools.length} skills`;

  function card(tool) {
    const [tint, color] = colors[tool.category] || colors.Interface;
    return `<a class="skill-card" href="/api-docs/#tools">
      <span class="skill-icon" style="--skill-tint:${tint};--skill-color:${color}" aria-hidden="true">${icons[tool.category] || "AI"}</span>
      <span class="skill-copy">
        <span class="skill-title-row"><span class="skill-name">${tool.name.replaceAll("_", " ")}</span><span class="skill-verified" title="Verified site tool">✓</span></span>
        <span class="skill-description">${tool.description}</span>
        <span class="skill-meta"><span class="skill-category">${tool.category}</span><code class="skill-signature">${tool.signature}</code></span>
      </span>
    </a>`;
  }

  function matches(tool) {
    const categoryMatch = category === "All" || tool.category === category;
    const haystack = `${tool.name} ${tool.description} ${tool.signature} ${tool.category}`.toLowerCase();
    return categoryMatch && (!query || haystack.includes(query.toLowerCase()));
  }

  function renderFilters() {
    filtersHost.innerHTML = categories.map((item) =>
      `<button type="button" role="tab" class="${item === category ? "is-active" : ""}" aria-selected="${item === category}" data-category="${item}">${item}</button>`).join("");
    filtersHost.querySelectorAll("[data-category]").forEach((button) => {
      button.addEventListener("click", () => {
        category = button.dataset.category;
        render();
      });
    });
  }

  function render() {
    renderFilters();
    const visible = tools.filter(matches);
    const filtered = Boolean(query || category !== "All");
    popularSection.hidden = filtered;
    if (!filtered) popularHost.innerHTML = tools.filter((tool) => tool.popular).map(card).join("");
    allTitle.textContent = filtered ? `${category === "All" ? "Matching" : category} skills` : "All site tools";
    resultCount.textContent = `${visible.length} ${visible.length === 1 ? "skill" : "skills"}`;
    const groups = [...new Set(visible.map((tool) => tool.category))];
    groupsHost.innerHTML = groups.map((group) =>
      `<section class="skills-group"><header><h3>${group}</h3><span>${visible.filter((tool) => tool.category === group).length}</span></header><div class="skills-grid">${visible.filter((tool) => tool.category === group).map(card).join("")}</div></section>`).join("");
    empty.hidden = visible.length > 0;
  }

  search.addEventListener("input", () => {
    query = search.value.trim();
    render();
  });
  document.querySelector("[data-skills-show-all]")?.addEventListener("click", () => {
    category = "All";
    query = "";
    search.value = "";
    render();
    document.querySelector("#skills-all-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  render();
})();
