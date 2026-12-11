(() => {
  const categories = ["All", "Courses", "Lab", "Academic", "Schedule", "Calendar", "Plaza", "Map", "Interface", "Web"];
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
    { name: "set_browse_filters", signature: "set_browse_filters({ department?, level?, campus?, method?, day?, sort?, term? })", description: "Filter Browse by department, level, campus, mode, meeting day, and sort order, and show the result on the page.", category: "Courses", popular: true },
    { name: "clear_browse_filters", signature: "clear_browse_filters({})", description: "Reset every Browse filter to show the whole catalog for the current term.", category: "Courses" },
    { name: "list_terms", signature: "list_terms({})", description: "List the current term, the loaded terms, and every term the catalog covers.", category: "Courses" },
    { name: "switch_term", signature: "switch_term({ term })", description: "Switch Browse, the schedule, and the calendar to another academic term.", category: "Courses" },
    { name: "open_course_card", signature: "open_course_card({ code })", description: "Open a course's full detail card with sections, enrollment, reviews, and forecast.", category: "Courses" },
    { name: "read_course_reviews", signature: "read_course_reviews({ code, limit? })", description: "Read CULPA student reviews and the average rating for a course.", category: "Courses" },
    { name: "read_enrollment_trend", signature: "read_enrollment_trend({ department?, term?, days? })", description: "Read Lab's daily enrollment, capacity, adds, and drops for all departments or one.", category: "Lab", popular: true },
    { name: "forecast_enrollment", signature: "forecast_enrollment({ code?, department?, limit? })", description: "Projected enrollment at classes start and the drop deadline, with an 80% range and the chance a section fills.", category: "Lab", popular: true },
    { name: "find_campus_buildings", signature: "find_campus_buildings({ query })", description: "Look up Columbia campus buildings by name or nickname.", category: "Map" },
    { name: "open_campus_map", signature: "open_campus_map({ building })", description: "Open the campus map focused on a building, such as where a class meets.", category: "Map" },
    { name: "share_schedule", signature: "share_schedule({})", description: "Create a share code a friend can import to see your schedule.", category: "Schedule" },
    { name: "set_theme", signature: "set_theme({ name?, bg, surface, ink, accent, radius? })", description: "Apply a reversible site palette using six-digit hexadecimal colors.", category: "Interface" },
    { name: "reset_theme", signature: "reset_theme({})", description: "Restore the original Antivergil appearance.", category: "Interface" },
    { name: "web_research", signature: "Automatic when site data is insufficient", description: "Search the public web for current announcements, faculty homepages, policies, and external course context. Results include source links.", category: "Web" },
  ];

  // Line icons on a soft tint, one per category.
  const ICONS = {
    Courses: ["#e8efe7", "#3d6c47", '<path d="M4 5.5h5a2 2 0 0 1 2 2V16a1.6 1.6 0 0 0-1.6-1.6H4z"/><path d="M16 5.5h-5a2 2 0 0 0-2 2"/><path d="M11 7.5a2 2 0 0 1 2-2h3v8.9h-3.4A1.6 1.6 0 0 0 11 16"/>'],
    Lab: ["#fbe9de", "#c4561c", '<path d="M4 16V9M8.5 16V5M13 16v-5M17 16V7"/>'],
    Academic: ["#f3ebd9", "#7b5a1e", '<path d="M2.5 8 10 4.5 17.5 8 10 11.5z"/><path d="M5.5 9.5v3.2c1.3 1.3 2.8 1.9 4.5 1.9s3.2-.6 4.5-1.9V9.5"/>'],
    Schedule: ["#e6ebf4", "#3d5f89", '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.5 1.6"/>'],
    Calendar: ["#ece8f3", "#655185", '<rect x="3.5" y="4.5" width="13" height="12" rx="2"/><path d="M3.5 8.5h13M7 3v3M13 3v3"/>'],
    Plaza: ["#f3e6e1", "#86503d", '<path d="M4 5.5h12v8H9l-3.5 2.5v-2.5H4z"/>'],
    Map: ["#e3eef0", "#3c6872", '<path d="M10 17s5-4.6 5-8.5a5 5 0 0 0-10 0C5 12.4 10 17 10 17z"/><circle cx="10" cy="8.5" r="1.8"/>'],
    Interface: ["#ecece8", "#525650", '<circle cx="10" cy="10" r="6.5"/><path d="M10 3.5a6.5 6.5 0 0 0 0 13"/>'],
    Web: ["#e7eef0", "#3c6872", '<circle cx="10" cy="10" r="6.5"/><path d="M3.5 10h13M10 3.5c2 2.2 2 10.8 0 13M10 3.5c-2 2.2-2 10.8 0 13"/>'],
  };
  const CHECK = '<svg class="skill-verified" viewBox="0 0 20 20" aria-label="Verified site tool"><circle cx="10" cy="10" r="7"/><path d="m7 10.2 2 2 4-4.4"/></svg>';

  const popularHost = document.querySelector("#skills-popular");
  const popularSection = document.querySelector("#skills-popular-section");
  const groupsHost = document.querySelector("#skills-groups");
  const empty = document.querySelector("#skills-empty");
  const filtersHost = document.querySelector("#skills-filters");
  const search = document.querySelector("#skills-search");
  const resultCount = document.querySelector("#skills-result-count");
  const allTitle = document.querySelector("#skills-all-title");
  let category = "All";
  let query = "";
  const esc = (value) => String(value).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function row(tool) {
    const [tint, color, path] = ICONS[tool.category] || ICONS.Interface;
    return `<a class="skill-row" href="/api-docs/#tools" title="${esc(tool.signature)}">
      <span class="skill-icon" style="--skill-tint:${tint};--skill-color:${color}" aria-hidden="true"><svg viewBox="0 0 20 20">${path}</svg></span>
      <span class="skill-copy">
        <span class="skill-title-row"><span class="skill-name">${esc(tool.name.replaceAll("_", " "))}</span>${CHECK}</span>
        <span class="skill-description">${esc(tool.description)}</span>
        <span class="skill-meta"><span>${esc(tool.category)}</span><i>·</i><code>${esc(tool.signature)}</code></span>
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
  }
  filtersHost.addEventListener("click", (event) => {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    category = button.dataset.category;
    render();
  });

  function render() {
    renderFilters();
    const visible = tools.filter(matches);
    const filtered = Boolean(query || category !== "All");
    popularSection.hidden = filtered;
    if (!filtered) popularHost.innerHTML = tools.filter((tool) => tool.popular).map(row).join("");
    allTitle.textContent = filtered ? (category === "All" ? "Matching skills" : category) : "All skills";
    resultCount.textContent = `${visible.length} ${visible.length === 1 ? "skill" : "skills"}`;
    const order = categories.slice(1);
    groupsHost.innerHTML = visible.slice().sort((x, y) => order.indexOf(x.category) - order.indexOf(y.category)).map(row).join("");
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
