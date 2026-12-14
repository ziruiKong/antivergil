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
    && (new URLSearchParams(location.search).get("preview") === "plaza" || window.AntivergilScheduleCloud?.preview === true);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  function inlineMarkdown(value) {
    let html = esc(value);
    html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
    html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    html = html.replace(previewMode ? /!\[([^\]]*)\]\(((?:https:\/\/|blob:https?:\/\/)[^\s)]+)\)/g : /!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/g,
      '<a class="plaza-inline-image" href="$2" target="_blank" rel="noopener noreferrer"><img src="$2" alt="$1" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"></a>');
    html = html.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    html = html.replace(/\s+[-*]\s+/g, "<br>• ");
    html = html.replace(/\s+(\d+\.)\s+/g, "<br>$1 ");
    return html;
  }

  // A "> " block is a quote. When its first line is a link, it is a citation (a shared news
  // story or another discussion): title link, excerpt, and a "— Source" line become a card.
  function quoteMarkup(lines, context = {}) {
    const content = lines.map((line) => line.trim());
    while (content.length && !content[content.length - 1]) content.pop();
    const link = content[0]?.match(/^\*{0,2}\[([^\]]+)\]\((https:\/\/[^\s)]+)\)\*{0,2}$/);
    if (!link) {
      return `<blockquote class="plaza-quote">${content.map((line) => (line ? inlineMarkdown(line) : "")).join("<br>")}</blockquote>`;
    }
    let site = "";
    try { site = new URL(link[2]).hostname.replace(/^www\./, ""); } catch {}
    // News posts carry their image as "![](url)"; only the news card shows it.
    const rest = content.slice(1).filter((line) => line && !/^!\[[^\]]*\]\(https:\/\/[^\s)]+\)$/.test(line));
    const sourceIndex = rest.findIndex((line) => /^[—–-]{1,2}\s*\S/.test(line));
    const source = sourceIndex >= 0 ? rest.splice(sourceIndex, 1)[0].replace(/^[—–-]{1,2}\s*/, "") : "";
    // When the post's own title is the headline (news posts), don't repeat it in the card.
    const sameTitle = context.title && link[1].trim().toLowerCase() === String(context.title).trim().toLowerCase();
    const readMore = sameTitle ? `<a class="plaza-cite-open" href="${esc(link[2])}" target="_blank" rel="noopener noreferrer">Read on ${esc(site || "the source")} ↗</a>` : "";
    return `<blockquote class="plaza-cite${sameTitle ? " is-untitled" : ""}">
      ${sameTitle ? "" : `<a class="plaza-cite-title" href="${esc(link[2])}" target="_blank" rel="noopener noreferrer">${esc(link[1])}</a>`}
      ${rest.length ? `<p class="plaza-cite-excerpt">${rest.map(inlineMarkdown).join("<br>")}</p>` : ""}
      <footer class="plaza-cite-source">${source ? `<b>${esc(source)}</b>` : ""}${site && !readMore ? `<span>${esc(site)}</span>` : ""}${readMore}</footer>
    </blockquote>`;
  }

  // A line that is only an image ("![alt](https://…)" or a bare https image link) becomes a
  // picture; a link to an uploaded Plaza file ("[name](…/api/plaza-file/<id>)") becomes a file chip.
  // The local preview keeps uploads in the browser, so it also accepts blob: links.
  const mediaUrl = previewMode ? String.raw`(?:https:\/\/|blob:https?:\/\/)[^\s)]+` : String.raw`https:\/\/[^\s)]+`;
  const imageLine = new RegExp(String.raw`^!\[([^\]]*)\]\((${mediaUrl})\)$`);
  const bareImageLine = /^(https:\/\/[^\s<>"]+\.(?:png|jpe?g|gif|webp|avif)(?:\?[^\s<>"]*)?)$/i;
  const fileLine = new RegExp(String.raw`^\[([^\]]+)\]\((https:\/\/[^\s)]+\/api\/plaza-file\/[0-9a-f-]{36}${previewMode ? String.raw`|blob:https?:\/\/[^\s)]+` : ""})\)$`, "i");
  function mediaMarkup(line) {
    const text = line.trim();
    const image = text.match(imageLine) || text.match(bareImageLine);
    if (image) {
      const url = image[2] || image[1];
      const alt = image[2] ? image[1] : "";
      return `<figure class="plaza-post-figure"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('figure').classList.add('is-broken')"></a></figure>`;
    }
    const file = text.match(fileLine);
    if (file) {
      const name = file[1].replace(/^📎\s*/, "");
      const ext = (name.match(/\.([a-z0-9]{1,5})$/i)?.[1] || "file").toUpperCase();
      return `<a class="plaza-post-file" href="${esc(file[2])}" target="_blank" rel="noopener noreferrer"><span class="plaza-post-file-icon">${esc(ext)}</span><span class="plaza-post-file-name">${esc(name)}</span><span class="plaza-post-file-open" aria-hidden="true">↗</span></a>`;
    }
    return "";
  }

  function postMarkdown(value, context = {}) {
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
      if (/^\s*>/.test(line)) {
        flushParagraph();
        flushList();
        const quote = [];
        while (index < lines.length && /^\s*>/.test(lines[index])) {
          quote.push(lines[index].replace(/^\s*>\s?/, ""));
          index += 1;
        }
        index -= 1;
        output.push(quoteMarkup(quote, context));
        continue;
      }
      const media = mediaMarkup(line);
      if (media) {
        flushParagraph();
        flushList();
        output.push(media);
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
      body: "Butler gets packed after 8pm, and I am looking for a room where talking is discouraged but I can still use a laptop keyboard.",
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
  // More mock discussions for the local preview, one or more in every category.
  const hoursAgo = (hours) => new Date(Date.now() - hours * 3600000).toISOString();
  const demoPeople = {
    jixuan: { code: "DEMOFRIEND02", name: "Jixuan Liu", points: 12, major: "computer-science", institution: "columbia", avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=Jixuan&size=256" },
    ray: { code: "DEMOFRIEND03", name: "Ray", points: 8, major: "data-science", institution: "columbia", avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=Ray&size=256" },
    maya: { code: "DEMOFRIEND04", name: "Maya Chen", points: 2, major: "economics", institution: "columbia", avatarUrl: "" },
    lin: { code: "DEMOFRIEND05", name: "Lin Zhou", points: 6, major: "qmss", institution: "columbia", avatarUrl: "https://api.dicebear.com/9.x/adventurer/png?seed=LinZhou&size=256" },
    official: { code: "ANTIVERGIL", name: "Antivergil", points: 0, major: "other", institution: "columbia", avatarUrl: "", official: true },
  };
  previewPosts.push(
    {
      id: "preview-5", tags: ["Course Q&A", "exams"], title: "How is the STAT GU4001 midterm graded? Is there a curve?",
      body: "The syllabus only says the midterm is 30%. Did past sections curve it, and were the practice exams close to the real one?",
      score: 9, myVote: 0, commentCount: 0, createdAt: hoursAgo(1.5), ...demoPeople.maya,
      courses: [{ code: "STAT GU4001", title: "Introduction to Probability and Statistics" }],
    },
    {
      id: "preview-6", tags: ["Registration", "waitlist"], title: "COMS W1004 waitlist hasn't moved in a week. Worth waiting?",
      body: "I'm #14 on the waitlist. Does it usually clear during the add/drop period, or should I register for a backup section now?",
      score: 14, myVote: 0, commentCount: 0, createdAt: hoursAgo(3), ...demoPeople.jixuan,
      courses: [{ code: "COMS W1004", title: "Introduction to Computer Science" }],
    },
    {
      id: "preview-7", tags: ["Resources", "ggplot", "cheat-sheet"], title: "Sharing my ggplot cheat sheet and past project examples for QMSS GR5063",
      body: "I put together the plotting patterns we used every week, plus two final projects from last year (shared with permission). Hope it helps with the first assignment.",
      score: 26, myVote: 1, commentCount: 2, createdAt: hoursAgo(9), ...demoPeople.lin,
      courses: [{ code: "QMSS GR5063", title: "Data Visualization" }],
    },
    {
      id: "preview-8", tags: ["Course Q&A", "期末项目"], title: "QMSS GR5063 的期末项目工作量大吗？",
      body: "想了解一下期末项目大概要花多少时间，是个人完成还是小组？需要自己找数据吗？",
      score: 6, myVote: 0, commentCount: 0, createdAt: hoursAgo(14), ...demoPeople.lin,
      courses: [{ code: "QMSS GR5063", title: "Data Visualization" }],
    },
    {
      id: "preview-9", tags: ["Campus life", "study-group"], title: "Finals week study group at Butler, anyone?",
      body: "Thinking of booking a group room for evenings during finals week. Mostly stats and econ. Reply if you want in.",
      score: 11, myVote: 0, commentCount: 1, createdAt: hoursAgo(20), ...demoPeople.ray,
    },
    {
      id: "preview-10", tags: ["Resources", "LaTeX"], title: "Free LaTeX template for problem sets",
      body: "Clean template with numbered problems, a header for your name and UNI, and code blocks. Works in Overleaf.",
      score: 18, myVote: 0, commentCount: 0, createdAt: hoursAgo(30), ...demoPeople.jixuan,
    },
    {
      id: "preview-11", tags: ["Site", "announcement"], title: "Plaza update: categories, My courses and Unanswered",
      body: "Every post now has a category. Follow the courses in your plan from the sidebar, and use the Unanswered tab to find questions that still need a reply.",
      score: 5, myVote: 0, commentCount: 0, createdAt: hoursAgo(2), ...demoPeople.official,
    },
    {
      id: "preview-12", tags: ["Site", "bug-report"], title: "Bug: calendar export skips recitation sections",
      body: "When I export my plan to Google Calendar, the lectures show up but the recitations don't.",
      score: 3, myVote: 0, commentCount: 1, createdAt: hoursAgo(26), ...demoPeople.maya,
    },
  );
  previewPosts.push({
    id: "preview-13", tags: ["Resources", "survival-guide", "first-year"],
    title: "My complete guide to surviving the first semester of the QMSS MA (long read)",
    body: [
      "I finished my first semester last week and wrote down everything I wish someone had told me in August. It's long, so here is the short version first: protect your time in weeks 6 to 9, start the data visualization project early, and go to office hours before you are stuck, not after.",
      "",
      "## Choosing courses",
      "The core sequence takes more time than the credit count suggests. Plan on about 10 hours a week for each methods course, including problem sets. If you are also working as a TA or RA, take one elective, not two.",
      "",
      "- **QMSS GR5063 (Data Visualization):** the most useful course I took. The weekly assignments are short, but the final project is a real portfolio piece, so pick a dataset by week 5.",
      "- **STAT GU4001:** fast-paced if you haven't seen probability in a while. Do every practice exam; the midterm follows them closely.",
      "- **Electives:** look for ones with a final project instead of a final exam. They are easier to schedule around the core courses.",
      "",
      "## Weekly routine that worked",
      "1. Sunday evening: read every syllabus for the week and put deadlines in the calendar.",
      "2. Monday and Tuesday: start the problem sets, even if it's just the first question.",
      "3. Wednesday: office hours with whatever I couldn't solve.",
      "4. Friday: one full afternoon for the project course.",
      "",
      "## Things I would do differently",
      "I waited until November to talk to my advisor about the thesis track. Do it in October; the topic forms are due earlier than you think. I also underused the writing center. They help with methods sections, not just essays.",
      "",
      "## Resources",
      "The library runs free R and Python workshops on Thursdays, and the department Slack has a channel where second-years answer questions quickly. Butler is packed during finals, so book a group room two weeks ahead.",
      "",
      "Happy to answer questions in the comments. Good luck next semester!",
    ].join("\n"),
    score: 44, myVote: 0, commentCount: 1, createdAt: hoursAgo(5), ...demoPeople.lin,
    courses: [{ code: "QMSS GR5063", title: "Data Visualization" }, { code: "STAT GU4001", title: "Introduction to Probability and Statistics" }],
  });
  previewComments.push(
    { id: "pc-7", postId: "preview-7", ...demoPeople.ray, body: "This is great, the facet section saved me an hour.", createdAt: hoursAgo(7) },
    { id: "pc-8", postId: "preview-7", ...demoPeople.maya, body: "Thanks! Is the second project the one with the transit data?", createdAt: hoursAgo(6) },
    { id: "pc-9", postId: "preview-9", ...demoPeople.jixuan, body: "I'm in for the stats nights.", createdAt: hoursAgo(18) },
    { id: "pc-11", postId: "preview-13", ...demoPeople.jixuan, body: "Saving this. The weekly routine section is exactly what I needed.", createdAt: hoursAgo(4) },
    { id: "pc-10", postId: "preview-12", ...demoPeople.official, body: "Thanks for reporting. We can reproduce it and are working on a fix.", createdAt: hoursAgo(24) },
  );
  let user = null;
  let posts = [];
  let comments = [];
  let plazaNotifications = [];
  let plazaUnread = 0;
  let loading = false;
  let loaded = false;
  let activeTopic = "all";
  // Plaza opens on News; the other lists are a click away in the sidebar.
  let activeScope = "news";
  let composeCategory = "";
  let activeSort = "new";
  let query = "";
  // Saved posts stay on this device, newest save first.
  var savedPostsKey = "antivergil-plaza-saved";
  var savedPosts = [];
  try { savedPosts = (JSON.parse(localStorage.getItem(savedPostsKey) || "[]") || []).map(String).slice(0, 500); } catch {}
  const isSaved = (post) => savedPosts.includes(String(post?.id ?? post));
  // The Today strip (news digest and exam countdown) can be put away until tomorrow.
  var todayHiddenKey = "antivergil-plaza-today-hidden";
  // The sort and the news channel/source survive a reload; the list always starts on News.
  const plazaViewKey = "antivergil-plaza-view";
  let plazaSavedView = {};
  try { plazaSavedView = JSON.parse(localStorage.getItem(plazaViewKey) || "{}") || {}; } catch {}
  if (["new", "top", "unanswered"].includes(plazaSavedView.sort)) activeSort = plazaSavedView.sort;
  const savePlazaView = () => {
    try {
      localStorage.setItem(plazaViewKey, JSON.stringify({ scope: activeScope, sort: activeSort, channel: newsChannel, source: newsSource }));
    } catch {}
  };
  let selectedPostId = null;
  let editingPostId = null;
  const plazaNarrowLayout = window.matchMedia("(max-width: 780px)");
  let plazaSidebarPreference = null;
  try { plazaSidebarPreference = localStorage.getItem("antivergil-plaza-sidebar-collapsed"); } catch {}
  let plazaSidebarUserSet = false;
  let plazaSidebarCollapsed = plazaNarrowLayout.matches || plazaSidebarPreference === "true";
  let toastTimer;
  let backendTopicCounts = [];
  let composeCourses = [];
  let courseResults = [];
  let courseCatalogCache = null;
  let courseMenuIndex = 0;
  let composeTags = [];
  const maxTags = 5;
  const maxFreeTags = 4;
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

  // Every post sits in one fixed category, stored as its first tag. Older posts are sorted
  // into one from their tags, so nothing has to change on the server.
  const SITE_CATEGORY = "Site";
  const PLAZA_CATEGORIES = [
    { key: "Course Q&A", label: "Course Q&A", hint: "Workload, exams, professors", slug: "course", question: true },
    { key: "Registration", label: "Registration help", hint: "Waitlists, overrides, choosing courses", slug: "registration", question: true },
    { key: "Resources", label: "Resources", hint: "Notes, syllabi, study guides", slug: "resources" },
    { key: "Campus life", label: "Campus life", hint: "Events, study groups, everything else", slug: "life" },
    { key: SITE_CATEGORY, label: "Site & feedback", hint: "Updates, bugs, suggestions", slug: "site" },
  ];
  const CATEGORY_HINTS = [
    [SITE_CATEGORY, ["changelog", "更新日志", "bug-report", "bug", "bugs", "announcement", "announcements", "公告", "product", "产品", "产品反馈", "feedback", "反馈", "release", "roadmap", "devlog", "2.0", "site"]],
    ["Registration", ["选课", "registration", "register", "waitlist", "override", "选课求助", "advising", "注册"]],
    ["Resources", ["resources", "resource", "资料", "notes", "笔记", "study-guide", "syllabus", "课件"]],
    ["Campus life", ["fiction", "creative-writing", "humor", "闲聊", "chat", "random", "events", "event", "housing", "campus", "study", "活动", "生活"]],
    ["Course Q&A", ["课程咨询", "course", "courses", "课程", "课程对比", "exam", "exams", "考试", "workload", "professor"]],
  ];
  const categoryInfo = (key) => PLAZA_CATEGORIES.find((category) => category.key === key) || PLAZA_CATEGORIES[3];
  const isCategoryKey = (tag) => PLAZA_CATEGORIES.some((category) => category.key.toLowerCase() === String(tag).toLowerCase());
  const courseKey = (code) => String(code || "").trim().toUpperCase().replace(/\s+/g, " ");

  function postCategory(post) {
    const tags = postTags(post);
    for (const tag of tags) {
      const match = PLAZA_CATEGORIES.find((category) => category.key.toLowerCase() === tag.toLowerCase());
      if (match) return match.key;
    }
    for (const tag of tags) {
      const hit = CATEGORY_HINTS.find(([, words]) => words.includes(tag.toLowerCase()));
      if (hit) return hit[0];
    }
    return postCourses(post).length ? "Course Q&A" : "Campus life";
  }

  function isUnanswered(post) {
    return !Number(post?.commentCount) && Boolean(categoryInfo(postCategory(post)).question);
  }

  function myCourses() {
    const codes = (window.AntivergilMyCourses?.() || []).map(courseKey).filter(Boolean);
    if (!codes.length && previewMode) return ["COMS W1004", "QMSS GR5063", "STAT GU4001"];
    return [...new Set(codes)].sort();
  }

  function renderComposeCategory() {
    const list = host.querySelector("[data-plaza-category-list]");
    if (!list) return;
    const active = PLAZA_CATEGORIES.find((category) => category.key === composeCategory);
    list.innerHTML = `<div class="plaza-category-options">${PLAZA_CATEGORIES.map((category) =>
      `<button type="button" role="radio" aria-checked="${composeCategory === category.key}" title="${esc(category.hint)}" class="plaza-category-option is-${category.slug}${composeCategory === category.key ? " is-active" : ""}" data-plaza-category="${esc(category.key)}"><i aria-hidden="true"></i>${esc(category.label)}</button>`).join("")}</div><p class="plaza-category-hint">${active ? esc(active.hint) : "Choose a category for your post"}</p>`;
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
    if (!course?.code || typeof window.openCourse !== "function") return;
    window.openCourse(course.code, course.classId || "");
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
      input.disabled = composeTags.length >= maxFreeTags;
      input.placeholder = composeTags.length >= maxFreeTags ? "Up to 4 tags" : "Add a tag (optional)";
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
    if (isCategoryKey(tag)) return false;
    if (composeTags.length >= maxFreeTags) {
      showComposeMessage("You can add up to 4 tags.");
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
    const counts = new Map();
    for (const post of posts) counts.set(postCategory(post), (counts.get(postCategory(post)) || 0) + 1);
    // Counts are small tinted pills (hidden at zero); big counts are shortened ("500+").
    const countLabel = (count) => (Number(count) > 999 ? "999+" : Number(count) >= 500 ? "500+" : count);
    const item = (scope, label, count, extra = "", tint = "") =>
      `<button type="button" data-plaza-scope="${esc(scope)}" class="${extra}${Number(count) === 0 ? " is-zero" : ""}${activeTopic === "all" && activeScope === scope ? " is-active" : ""}"${tint ? ` style="--tint:${tint}"` : ""}><span>${label}</span>${count === "" || Number(count) === 0 ? "" : `<em>${countLabel(count)}</em>`}</button>`;
    // Each course gets a coloured department tag, so the list reads at a glance.
    const deptTint = (code) => {
      const dept = String(code).split(/\s+/)[0] || "";
      let hash = 0;
      for (const character of dept) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
      return ["#0a84ff", "#30b0c7", "#34c759", "#ff9f0a", "#ff375f", "#af52de", "#5e5ce6", "#a2845e"][hash % 8];
    };
    const courseLabel = (code) => {
      const [dept, ...rest] = String(code).split(/\s+/);
      return `<i class="plaza-course-dept" aria-hidden="true">${esc(dept)}</i><b aria-hidden="true">${esc(rest.join(" "))}</b><span class="plaza-sr-only">${esc(code)}</span>`;
    };
    const courses = myCourses();
    const courseCount = (code) => posts.filter((post) => postCourses(post).some((course) => courseKey(course.code) === code)).length;
    const postsIcon = '<svg class="plaza-news-icon plaza-posts-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 5.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2H9l-3.2 2.6V12H5.5a2 2 0 0 1-2-2z"/><path d="M14.5 7.5h.5a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2h-.3v2l-2.6-2H10"/></svg>';
    const savedIcon = '<svg class="plaza-news-icon plaza-saved-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3.5h8a1 1 0 0 1 1 1v12l-5-3.2L5 16.5v-12a1 1 0 0 1 1-1z"/></svg>';
    return `${item("all", `${postsIcon}All posts`, posts.length - (counts.get(SITE_CATEGORY) || 0))}
      ${item("saved", `${savedIcon}Saved`, posts.filter(isSaved).length, "is-saved-scope")}
      ${newsRailMarkup(item)}
      ${isNewsScope() ? newsRailListMarkup() : `<p class="plaza-rail-heading">Categories</p>
      ${PLAZA_CATEGORIES.filter((category) => category.key !== SITE_CATEGORY).map((category) =>
        item(`cat:${category.key}`, `<i class="plaza-category-dot is-${category.slug}" aria-hidden="true"></i>${esc(category.label)}`, counts.get(category.key) || 0, `is-cat is-${category.slug}`)).join("")}
      <p class="plaza-rail-heading">My courses</p>
      ${courses.length
        ? courses.map((code) => item(`course:${code}`, courseLabel(code), courseCount(code), "is-course", deptTint(code))).join("")
          + `<button type="button" class="plaza-buddy-entry" data-plaza-buddy-open><span class="plaza-buddy-dice" aria-hidden="true"><svg viewBox="0 0 20 20"><circle cx="7.5" cy="7" r="2.6"/><path d="M2.8 15.6c.6-2.6 2.5-4 4.7-4s4.1 1.4 4.7 4"/><path d="M12.6 4.8a2.5 2.5 0 0 1 0 4.6M14.6 11.8c1.3.5 2.3 1.7 2.6 3.6"/></svg></span><span>Course buddies</span></button>`
        : '<p class="plaza-rail-empty">Add courses to a plan to follow their discussions here.</p>'}
      <p class="plaza-rail-heading">Site</p>
      ${item(`cat:${SITE_CATEGORY}`, `<i class="plaza-category-dot is-site" aria-hidden="true"></i>Site &amp; feedback`, counts.get(SITE_CATEGORY) || 0, "is-cat is-site")}`}`;
  }

  // Older semesters aren't loaded with the page; the first course search fetches them in the
  // background (through the app's own loader when it's there), and the next search includes them.
  let olderCatalogsRequested = false;
  function loadOlderCatalogs() {
    if (olderCatalogsRequested) return;
    olderCatalogsRequested = true;
    for (const term of ["2026-Fall", "2026-Spring"]) {
      const name = `COURSES_${term.replace("-", "_").toUpperCase()}`;
      if (Array.isArray(window[name])) continue;
      const done = () => { courseCatalogCache = null; };
      if (typeof window.loadTermBundle === "function") {
        window.loadTermBundle(term).then(done, () => {});
        continue;
      }
      const script = document.createElement("script");
      script.src = `/data/courses-${term}.js?v=official-instructors-20261203-1`;
      script.async = true;
      script.onload = done;
      document.head.append(script);
    }
  }

  function courseCatalog() {
    loadOlderCatalogs();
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
    // The Columbia News account has its own default logo unless a picture was set for it.
    const avatarUrl = String(person?.avatarUrl || (person?.code === "COLUMBIANEWS" ? "/assets/columbia-news-avatar.svg?v=2" : ""));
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
    document.querySelectorAll("[data-community-notification-dot]").forEach((navDot) => {
      navDot.hidden = plazaUnread < 1;
    });
    if (!list) return;
    list.innerHTML = plazaNotifications.length
      ? plazaNotifications.map((notification) => `<a class="community-plaza-notification ${notification.readAt ? "" : "is-unread"}" href="/plaza/#post-${encodeURIComponent(notification.postId)}">
          ${avatar({ name: notification.actorName, avatarUrl: notification.actorAvatarUrl })}
          <span><b>${esc(notification.actorName || "Student")} ${plazaNotificationVerb(notification)}</b><strong>${esc(notification.title || "Plaza discussion")}</strong>${notification.kind === "reply" && notification.replyPreview ? `<small>${esc(notification.replyPreview)}</small>` : ""}</span>
          <time datetime="${esc(notification.createdAt)}">${esc(relativeTime(notification.createdAt))}</time>
        </a>`).join("")
      : '<div class="plaza-updates-empty"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.25 8.2a4.75 4.75 0 0 1 9.5 0v2.5l1.25 2.2H4l1.25-2.2zM8.2 15a2 2 0 0 0 3.6 0"/></svg><b>No updates yet</b><span>Replies and votes on your discussions will show up here.</span></div>';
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

  window.AntivergilPlazaUpdates = { render: () => renderPlazaNotificationCenter(), markRead: () => markPlazaNotificationsRead() };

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
    // Columbia news is posted by a news account, which has no major.
    if (post?.code === "COLUMBIANEWS") return "NEWS";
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
    const list = posts.filter((post) => {
      if (activeTopic !== "all") {
        if (!postTags(post).some((tag) => tag.toLowerCase() === activeTopic.toLowerCase())) return false;
      } else if (activeScope.startsWith("cat:")) {
        if (postCategory(post) !== activeScope.slice(4)) return false;
      } else if (activeScope.startsWith("course:")) {
        if (!postCourses(post).some((course) => courseKey(course.code) === activeScope.slice(7))) return false;
      } else if (activeScope === "saved") {
        if (!isSaved(post)) return false;
      } else if (!normalized && postCategory(post) === SITE_CATEGORY) {
        // Site updates live in their own section; search still finds them.
        return false;
      }
      if (activeSort === "unanswered" && !isUnanswered(post)) return false;
      return !normalized || `${post.title} ${post.body} ${post.name} ${postTags(post).join(" ")}`.toLowerCase().includes(normalized);
    });
    if (activeScope === "saved" && activeTopic === "all") {
      return list.sort((a, b) => savedPosts.indexOf(String(a.id)) - savedPosts.indexOf(String(b.id)));
    }
    if (activeSort === "top") list.sort((a, b) => b.score - a.score);
    else if (activeSort === "new" || activeSort === "unanswered") {
      list.sort((a, b) =>
        Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt));
    } else {
      list.sort((a, b) => {
        const ageA = Math.max(0.25, (Date.now() - Date.parse(a.createdAt)) / 3600000);
        const ageB = Math.max(0.25, (Date.now() - Date.parse(b.createdAt)) / 3600000);
        return (b.score + b.commentCount * 2) / ageB ** 0.72 - (a.score + a.commentCount * 2) / ageA ** 0.72;
      });
    }
    // The main feed is for people: collected news gets at most one slot for every few real posts.
    // A topic, a category or a search still lists every news post.
    const mainFeed = activeTopic === "all" && activeScope === "all" && !normalized;
    return mainFeed ? thinNews(list) : list;
  }

  var NEWS_EVERY = 3;
  // A post someone followed a link to always stays in the feed, news or not.
  var linkedPostId = "";
  function thinNews(list) {
    if (!list.some((post) => !isNewsPost(post))) return list;
    const out = [];
    let realSinceNews = 0;
    for (const post of list) {
      if (!isNewsPost(post)) {
        out.push(post);
        realSinceNews += 1;
      } else if (realSinceNews >= NEWS_EVERY || String(post.id) === linkedPostId) {
        out.push(post);
        realSinceNews = 0;
      }
    }
    return out;
  }

  // ---- News channels ----
  // Headlines from public feeds and APIs, gathered by the backend (/api/news). The backend
  // refreshes them hourly and deletes old ones; this view re-reads them every few minutes.
  const NEWS_POLL_MS = 5 * 60 * 1000;
  let newsData = null;
  let newsLoading = false;
  let newsError = "";
  let newsSource = typeof plazaSavedView.source === "string" && plazaSavedView.source ? plazaSavedView.source : "all";
  let newsChannel = typeof plazaSavedView.channel === "string" && plazaSavedView.channel ? plazaSavedView.channel : "all";
  let newsLoadedAt = 0;
  let newsTimer = null;

  function newsEndpoint() {
    if (["localhost", "127.0.0.1"].includes(location.hostname)) return "/api/news";
    const base = window.COLUMBIA_AUTH?.scheduleApi;
    return base ? new URL("/api/news", base).href : "";
  }

  // One "News" entry in the sidebar; the channel and source filters live on the News page.
  const isNewsScope = () => activeScope === "news";
  const newsChannels = () => Array.isArray(newsData?.channels) ? newsData.channels : [];
  // Newest first, but loosely: from the next few stories, take the one that is fresh, has a picture
  // and comes from a source not seen in the last few cards, so one outlet's burst of posts (ESPN
  // publishing ten at once) is spread out and picture stories rise a little.
  const mixNews = (sorted) => {
    const WINDOW = 14, RECENT = 4, NO_IMAGE_HOURS = 4, REPEAT_HOURS = 5;
    const now = Date.now();
    const pool = sorted.slice();
    const out = [];
    const recent = [];
    while (pool.length) {
      let best = 0, bestScore = Infinity;
      const span = Math.min(WINDOW, pool.length);
      for (let i = 0; i < span; i++) {
        const item = pool[i];
        const age = Math.max(0, now - Date.parse(newsTime(item))) / 36e5 || 0;
        const repeats = recent.filter((id) => id === item.sourceId).length;
        const score = age + (item.image ? 0 : NO_IMAGE_HOURS) + repeats * REPEAT_HOURS + i * 0.01;
        if (score < bestScore) { bestScore = score; best = i; }
      }
      const [pick] = pool.splice(best, 1);
      out.push(pick);
      recent.push(pick.sourceId);
      if (recent.length > RECENT) recent.shift();
    }
    return out;
  };

  const newsItems = (channel) => (Array.isArray(newsData?.items) ? newsData.items : [])
    .filter((item) => !channel || item.channel === channel);
  const newsTime = (item) => item.publishedAt || item.firstSeenAt;

  async function loadNews(force = false) {
    if (newsLoading) return;
    if (!force && newsData && Date.now() - newsLoadedAt < NEWS_POLL_MS) return;
    const endpoint = newsEndpoint();
    if (!endpoint) return;
    newsLoading = true;
    if (isNewsScope()) render();
    try {
      const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "News is unavailable right now.");
      newsData = result;
      newsLoadedAt = Date.now();
      newsError = "";
    } catch (error) {
      newsError = error.message || "News is unavailable right now.";
    } finally {
      newsLoading = false;
      if (host.dataset.ready === "true") render();
    }
  }

  function scheduleNewsPolling() {
    clearInterval(newsTimer);
    newsTimer = setInterval(() => {
      if (document.hidden || host.hidden) return;
      loadNews(true);
    }, NEWS_POLL_MS);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !host.hidden && host.dataset.ready === "true") loadNews();
  });

  function newsRailMarkup(item) {
    const icon = '<svg class="plaza-news-icon" viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="11" height="12" rx="1.5"/><path d="M14 7h2.2a.8.8 0 0 1 .8.8v6.7a1.5 1.5 0 0 1-3 0M6 7.5h5M6 10.5h5M6 13.5h3"/></svg>';
    // The News row stands for all news. With a channel picked, the highlight marks that channel below
    // and the News row stays semibold as the current section.
    const row = item("news", `${icon}News`, newsData ? newsItems().length : "", `is-news${isNewsScope() ? " is-current" : ""}`, "#0a84ff");
    return isNewsScope() && newsChannel !== "all" ? row.replace(" is-active\"", "\"") : row;
  }

  // While News is open the sidebar lists news channels (and the chosen channel's sources) in place
  // of post categories and courses.
  // Sources stay folded away: the chosen channel has a settings button at the end of its row that
  // shows its sources just below it. The button turns orange while a single source is picked.
  let newsSourcesOpen = false;
  function newsRailListMarkup() {
    const channels = newsChannels();
    if (!channels.length) return `<p class="plaza-rail-empty">${newsLoading || !newsData ? "Loading channels…" : "No channels yet."}</p>`;
    const key = newsChannel === "all" ? "" : newsChannel;
    const sources = key ? (newsData?.sources || []).filter((source) => source.channel === key) : [];
    const countFor = (id) => newsItems(key).filter((item) => item.sourceId === id).length;
    const gear = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 6h7M14.5 6h2M3.5 14h2M9.5 14h7"/><circle cx="12.5" cy="6" r="2"/><circle cx="7.5" cy="14" r="2"/></svg>';
    const row = (entry) => {
      const active = newsChannel === entry.key;
      const settings = active && sources.length > 1
        ? `<span class="plaza-news-sources-toggle${newsSource !== "all" ? " is-filtered" : ""}" role="button" tabindex="0" data-plaza-news-sources-toggle aria-expanded="${newsSourcesOpen}" aria-label="Choose sources" title="Choose sources">${gear}</span>`
        : "";
      return `<button type="button" data-plaza-news-channel="${esc(entry.key)}" class="is-channel${active ? " is-active" : ""}"><span>${channelIcon(entry.key)}${esc(entry.label)}</span>${settings || `<em>${newsItems(entry.key).length}</em>`}</button>`;
    };
    // No "Channels" title: a hairline is enough to set the channels apart from the scopes above.
    return `<span class="plaza-rail-sep" aria-hidden="true"></span>${channels.map(row).join("")}`;
  }

  // Sources card: floats beside the sidebar next to the chosen channel, on <body> so sidebar
  // re-renders leave it open. Closes on a click elsewhere, Escape, or a resize.
  let sourcesPop = null;
  // Line icons for the news channels (20px grid, drawn with the channel's colour).
  const CHANNEL_ICONS = {
    columbia: '<path d="M3 8l7-4 7 4M4.5 8v7M8 8v7M12 8v7M15.5 8v7M3 16h14"/>',
    nyc: '<path d="M3 16V9h3v7M6 16V5h4v11M10 16V8h4v8M14 16v-5h3v5M2.5 16h15"/>',
    world: '<circle cx="10" cy="10" r="6.5"/><path d="M3.5 10h13M10 3.5c-2 2-2.8 4.2-2.8 6.5s.8 4.5 2.8 6.5c2-2 2.8-4.2 2.8-6.5S12 5.5 10 3.5z"/>',
    chinese: '<path d="M10 3.5v2M4 5.5h12M6.5 5.5c.8 3.5 3 6.5 9 10M13.5 5.5c-.8 3.5-3 6.5-9 10"/>',
    politics: '<path d="M3 16.5h14M4.5 14.5h11M5.5 14.5V9M8.5 14.5V9M11.5 14.5V9M14.5 14.5V9M4 9h12M5 9c0-2.8 2.2-4.5 5-4.5S15 6.2 15 9M10 4.5V2.8"/>',
    tech: '<rect x="5.5" y="5.5" width="9" height="9" rx="1.5"/><path d="M8 3v2.5M12 3v2.5M8 14.5V17M12 14.5V17M3 8h2.5M3 12h2.5M14.5 8H17M14.5 12H17"/>',
    science: '<path d="M8 3h4M8.5 3v5l-4 7a1.2 1.2 0 0 0 1 1.8h9a1.2 1.2 0 0 0 1-1.8l-4-7V3M6.5 12.5h7"/>',
    health: '<path d="M10 16s-6-3.6-6-8a3.2 3.2 0 0 1 6-1.6A3.2 3.2 0 0 1 16 8c0 4.4-6 8-6 8z"/><path d="M5 9.5h2.5l1-1.8 1.6 3.3 1-1.5H15"/>',
    business: '<rect x="3" y="6.5" width="14" height="9.5" rx="1.5"/><path d="M7.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 12.5 5v1.5M3 10.5h14"/>',
    culture: '<path d="M10 3.5a6.5 6.5 0 0 0 0 13c1 0 1.5-.6 1.5-1.4 0-1.2-1-1.3-1-2.3 0-.8.6-1.3 1.4-1.3H14a2.5 2.5 0 0 0 2.5-2.5c0-3.1-2.9-5.5-6.5-5.5z"/><circle cx="6.8" cy="9.5" r=".9"/><circle cx="9.2" cy="6.6" r=".9"/><circle cx="12.6" cy="7.2" r=".9"/>',
    research: '<path d="M10 4L2.5 7.5 10 11l7.5-3.5z"/><path d="M5.5 9v3.8c1.2 1.4 2.7 2.2 4.5 2.2s3.3-.8 4.5-2.2V9M17.5 7.5v4.5"/>',
    opinion: '<path d="M4.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 2.5v-2.5h-1A1.5 1.5 0 0 1 3 12.5V6a1.5 1.5 0 0 1 1.5-1.5zM7 8h6M7 10.5h4"/>',
    space: '<path d="M11.5 3.5c2.6.6 4.4 2.4 5 5l-4.8 4.8-5-5zM6.7 8.3 4 8.6 2.8 10.4l3.1.4M11.7 13.3l-.3 2.7-1.8 1.2-.4-3.1M6.2 12.3 3.5 16.5l4.2-2.7"/><circle cx="12.6" cy="7.4" r="1.1"/>',
    climate: '<path d="M15.5 4c-6.5 0-11 3.3-11 8.4 0 2.2 1.6 3.6 3.6 3.6 5.1 0 7.4-5.1 7.4-12zM4.5 16.5c1.6-3.2 4.2-5.6 7.5-7.4"/>',
    education: '<path d="M3.5 5.5c2.3-.9 4.5-.7 6.5.7v10c-2-1.4-4.2-1.6-6.5-.7zM16.5 5.5c-2.3-.9-4.5-.7-6.5.7v10c2-1.4 4.2-1.6 6.5-.7z"/>',
    food: '<path d="M6 3v5.5a2 2 0 0 0 2 2V17M8 3v4M4 3v5.5a2 2 0 0 0 2 2M14.5 17V3c-1.8 1-2.7 3.4-2.7 6.5 0 1.3.9 2.2 2.7 2.2"/>',
    money: '<rect x="2.5" y="5.5" width="15" height="9" rx="1.8"/><circle cx="10" cy="10" r="2.2"/><path d="M5 8v4M15 8v4"/>',
    film: '<rect x="3" y="4.5" width="14" height="11" rx="1.8"/><path d="M6.5 4.5v11M13.5 4.5v11M3 8h3.5M3 12h3.5M13.5 8H17M13.5 12H17"/>',
    games: '<path d="M6.5 6.5h7a3.5 3.5 0 0 1 3.4 4.3l-.6 2.6a1.9 1.9 0 0 1-3.3.8L11.6 12.5H8.4L7 14.2a1.9 1.9 0 0 1-3.3-.8l-.6-2.6a3.5 3.5 0 0 1 3.4-4.3zM6.8 8.6v2.4M5.6 9.8H8M12.6 9.2h.01M14.1 10.6h.01"/>',
    travel: '<path d="M17 4.5 3 9.6l5.4 1.9 1.9 5.4zM8.4 11.5 12 8"/>',
    sports: '<circle cx="10" cy="10" r="6.5"/><path d="M10 7.2l2.6 1.9-1 3h-3.2l-1-3zM10 3.5v3.7M12.6 9.1l3.7-1.2M11.6 12.1l2.2 3.1M8.4 12.1l-2.2 3.1M7.4 9.1L3.7 7.9"/>',
  };
  const channelIcon = (key) => CHANNEL_ICONS[key]
    ? `<svg class="plaza-news-icon plaza-channel-icon is-${esc(key)}" viewBox="0 0 20 20" aria-hidden="true">${CHANNEL_ICONS[key]}</svg>`
    : `<i class="plaza-news-dot is-${esc(key)}" aria-hidden="true"></i>`;
  function renderSourcesPop() {
    if (!newsSourcesOpen) { if (sourcesPop) sourcesPop.hidden = true; return; }
    const key = newsChannel === "all" ? "" : newsChannel;
    const sources = key ? (newsData?.sources || []).filter((source) => source.channel === key) : [];
    const anchor = host.querySelector("[data-plaza-news-sources-toggle]");
    if (!anchor || sources.length < 2) { newsSourcesOpen = false; if (sourcesPop) sourcesPop.hidden = true; return; }
    if (!sourcesPop) {
      sourcesPop = document.createElement("div");
      sourcesPop.className = "plaza-news-pop";
      sourcesPop.setAttribute("role", "dialog");
      sourcesPop.setAttribute("aria-label", "News sources");
      document.body.append(sourcesPop);
      sourcesPop.addEventListener("click", (event) => {
        const pick = event.target.closest("[data-news-pop-source]");
        if (!pick) return;
        newsSource = pick.dataset.newsPopSource;
        render();
        host.querySelector(".plaza-feed")?.scrollTo?.({ top: 0 });
      });
      document.addEventListener("pointerdown", (event) => {
        if (!newsSourcesOpen || sourcesPop.contains(event.target) || event.target.closest?.("[data-plaza-news-sources-toggle]")) return;
        closeSourcesPop();
      }, true);
      document.addEventListener("keydown", (event) => { if (event.key === "Escape" && newsSourcesOpen) closeSourcesPop(); });
      window.addEventListener("resize", () => { if (newsSourcesOpen) closeSourcesPop(); });
    }
    const channel = newsChannels().find((entry) => entry.key === key);
    const count = (id) => (id === "all" ? newsItems(key) : newsItems(key).filter((item) => item.sourceId === id)).length;
    const check = '<svg class="plaza-news-pop-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
    sourcesPop.innerHTML = `<header><b>${esc(channel?.label || "News")} sources</b></header>
      <div class="plaza-news-pop-list" role="menu">${[{ id: "all", name: "All sources" }, ...sources].map((source) =>
        `<button type="button" role="menuitemradio" aria-checked="${newsSource === source.id}" data-news-pop-source="${esc(source.id)}" class="${newsSource === source.id ? "is-active" : ""}"><span>${esc(source.name)}</span><em>${count(source.id)}</em>${check}</button>`).join("")}</div>`;
    sourcesPop.hidden = false;
    const box = anchor.getBoundingClientRect();
    const rail = host.querySelector(".plaza-rail")?.getBoundingClientRect();
    sourcesPop.style.left = `${Math.round((rail ? rail.right : box.right) + 10)}px`;
    sourcesPop.style.top = `${Math.round(Math.max(12, Math.min(box.top - 12, window.innerHeight - sourcesPop.offsetHeight - 12)))}px`;
  }
  function closeSourcesPop() {
    newsSourcesOpen = false;
    if (sourcesPop) sourcesPop.hidden = true;
    host.querySelector("[data-plaza-news-sources-toggle]")?.setAttribute("aria-expanded", "false");
  }

  function newsCardMarkup(item) {
    const discussion = item.discussionUrl && item.discussionUrl !== item.url
      ? `<a class="plaza-news-link" href="${esc(item.discussionUrl)}" target="_blank" rel="noopener noreferrer">Comments</a>` : "";
    // Image across the top (when the story has one), then source · time, the headline, and a
    // footer with the byline and actions. The summary is kept for citations, not shown here.
    return `<article class="plaza-post plaza-news-card${item.image ? " has-image" : ""}" data-news-id="${esc(item.id)}">
      ${item.image ? `<a class="plaza-news-thumb" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true"><img src="${esc(item.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentElement.remove()"><time class="plaza-news-thumb-time" datetime="${esc(newsTime(item))}">${esc(relativeTime(newsTime(item)))}</time></a>` : ""}
      <div class="plaza-news-main">
        <header class="plaza-post-top"><span class="plaza-news-meta"><span class="plaza-news-source is-${esc(item.channel)}">${esc(item.sourceName)}</span>${item.image ? "" : `<time datetime="${esc(newsTime(item))}">${esc(relativeTime(newsTime(item)))}</time>`}${item.author ? `<span class="plaza-news-author" title="${esc(item.author)}">${esc(item.author)}</span>` : ""}</span><span class="plaza-news-tools">${discussion}<button type="button" class="plaza-news-discuss" data-plaza-news-discuss="${esc(item.id)}" aria-label="Discuss in Plaza" title="Discuss in Plaza"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4.5h12v8H9l-4 3v-3H4z"/></svg></button></span></header>
        <h2><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a></h2>
      </div>
    </article>`;
  }

  // Lead stories: a carousel across all columns. Each slide is a wide picture with the headline laid
  // over it; it advances every few seconds (paused while the pointer is on it), with arrows and dots.
  const HERO_SLIDES = 5;
  const HERO_INTERVAL_MS = 6000;
  let heroIndex = 0;
  let heroIds = "";
  let heroTimer = null;
  let heroPaused = false;
  function newsHeroMarkup(slides) {
    const ids = slides.map((item) => item.id).join("|");
    if (ids !== heroIds) {
      // Keep showing the same story when the list refreshes, if it is still there.
      const current = heroIds.split("|")[heroIndex];
      heroIndex = Math.max(0, slides.findIndex((item) => item.id === current));
      heroIds = ids;
    }
    const slide = (item, index) => {
      const when = newsTime(item);
      const off = index === heroIndex ? "" : ' tabindex="-1"';
      return `<article class="plaza-news-hero-slide${index === heroIndex ? " is-active" : ""}" data-news-id="${esc(item.id)}" aria-hidden="${index !== heroIndex}">
        <a class="plaza-news-hero-media" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true"><img src="${esc(item.image)}" alt="" referrerpolicy="no-referrer" onerror="this.closest('.plaza-news-hero-slide').classList.add('is-broken')"></a>
        <div class="plaza-news-hero-body">
          <p class="plaza-news-hero-meta"><span class="plaza-news-hero-source">${esc(item.sourceName)}</span><time datetime="${esc(when)}">${esc(relativeTime(when))}</time>${item.author ? `<span>${esc(item.author)}</span>` : ""}</p>
          <h2><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"${off}>${esc(item.title)}</a></h2>
          ${item.summary ? `<p class="plaza-news-hero-summary">${esc(item.summary)}</p>` : ""}
        </div>
        <button type="button" class="plaza-news-hero-discuss" data-plaza-news-discuss="${esc(item.id)}"${off} aria-label="Discuss in Plaza" title="Discuss in Plaza"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4.5h12v8H9l-4 3v-3H4z"/></svg></button>
      </article>`;
    };
    const controls = slides.length > 1
      ? `<button type="button" class="plaza-news-hero-arrow is-prev" data-hero-step="-1" aria-label="Previous story"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4.5L6.5 10l5.5 5.5"/></svg></button>
      <button type="button" class="plaza-news-hero-arrow is-next" data-hero-step="1" aria-label="Next story"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4.5l5.5 5.5L8 15.5"/></svg></button>
      <div class="plaza-news-hero-dots is-running" role="tablist" aria-label="Choose story">${slides.map((item, index) =>
        `<button type="button" role="tab" data-hero-go="${index}" aria-selected="${index === heroIndex}" aria-label="Story ${index + 1}" class="${index === heroIndex ? "is-active" : ""}"><i></i></button>`).join("")}</div>`
      : "";
    return `<section class="plaza-news-hero" aria-roledescription="carousel" aria-label="Top stories">${slides.map(slide).join("")}${controls}</section>`;
  }
  function showHeroSlide(index) {
    const hero = host.querySelector(".plaza-news-hero");
    const slides = hero ? [...hero.querySelectorAll(".plaza-news-hero-slide")] : [];
    if (!slides.length) return;
    heroIndex = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      const on = i === heroIndex;
      slide.classList.toggle("is-active", on);
      slide.setAttribute("aria-hidden", String(!on));
      slide.querySelectorAll(".plaza-news-hero-body a, .plaza-news-hero-discuss").forEach((el) => {
        if (on) el.removeAttribute("tabindex"); else el.setAttribute("tabindex", "-1");
      });
    });
    hero.querySelectorAll("[data-hero-go]").forEach((dot, i) => {
      dot.classList.toggle("is-active", i === heroIndex);
      dot.setAttribute("aria-selected", String(i === heroIndex));
    });
    // Restart the active dot's progress fill.
    const dots = hero.querySelector(".plaza-news-hero-dots");
    if (dots) { dots.classList.remove("is-running"); void dots.offsetWidth; dots.classList.toggle("is-running", !heroPaused); }
  }
  function startHeroTimer() {
    clearInterval(heroTimer);
    heroTimer = setInterval(() => {
      if (heroPaused || document.hidden || host.hidden || !host.querySelector(".plaza-news-hero-slide + .plaza-news-hero-slide")) return;
      showHeroSlide(heroIndex + 1);
    }, HERO_INTERVAL_MS);
  }
  startHeroTimer();
  host.addEventListener("pointerover", (event) => {
    if (heroPaused || !event.target.closest?.(".plaza-news-hero")) return;
    heroPaused = true;
    host.querySelector(".plaza-news-hero-dots")?.classList.remove("is-running");
  });
  host.addEventListener("pointerout", (event) => {
    if (!event.target.closest?.(".plaza-news-hero") || event.relatedTarget?.closest?.(".plaza-news-hero")) return;
    heroPaused = false;
    startHeroTimer();
    showHeroSlide(heroIndex);
  });
  host.addEventListener("click", (event) => {
    const step = event.target.closest("[data-hero-step]");
    const go = event.target.closest("[data-hero-go]");
    if (!step && !go) return;
    showHeroSlide(step ? heroIndex + Number(step.dataset.heroStep) : Number(go.dataset.heroGo));
    startHeroTimer();
  });

  function renderNews(topicSummary, status, list) {
    const channels = newsChannels();
    // Only drop a saved channel or source once the news has loaded and it is really gone.
    if (newsData && newsChannel !== "all" && !channels.some((entry) => entry.key === newsChannel)) newsChannel = "all";
    const key = newsChannel === "all" ? "" : newsChannel;
    const channel = channels.find((entry) => entry.key === key);
    const sources = (newsData?.sources || []).filter((source) => source.channel === key);
    if (newsData && newsSource !== "all" && !sources.some((source) => source.id === newsSource)) newsSource = "all";
    const normalized = query.toLowerCase();
    const items = newsItems(key)
      .filter((item) => newsSource === "all" || item.sourceId === newsSource)
      .filter((item) => !normalized || `${item.title} ${item.summary} ${item.sourceName}`.toLowerCase().includes(normalized))
      .sort((a, b) => Date.parse(newsTime(b)) - Date.parse(newsTime(a)));
    if (newsSource === "all") items.splice(0, items.length, ...mixNews(items));
    if (topicSummary) {
      const updated = newsData?.refreshedAt ? `Updated ${relativeTime(newsData.refreshedAt)}` : "";
      topicSummary.hidden = false;
      const stats = channel
        ? [channel.hint, `${sources.length} ${sources.length === 1 ? "source" : "sources"}`]
        : channels.length ? [`${channels.length} channels`, `${(newsData?.sources || []).length} sources`] : [];
      const hint = stats.filter(Boolean).map((stat) => `<span>${esc(stat)}</span>`).join("");
      const chip = (value, label, count, dot = "") =>
        `<button type="button" role="tab" data-plaza-news-channel="${esc(value)}" aria-selected="${newsChannel === value}" class="${newsChannel === value ? "is-active" : ""}">${dot}${esc(label)}<em>${count}</em></button>`;
      topicSummary.innerHTML = `<h1>News</h1><p class="plaza-news-stats">${hint}${updated ? `<span>${esc(updated)}</span>` : ""}</p><button type="button" class="plaza-news-refresh" data-plaza-news-refresh ${newsLoading ? "disabled" : ""} aria-label="Reload news" title="Reload news"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 9.5a5.5 5.5 0 1 1-1.7-4M14 2.8v3.4h-3.4"/></svg></button>
        ${channels.length ? `<div class="plaza-news-channels" role="tablist" aria-label="News channels">${chip("all", "All", newsItems().length)}${channels.map((entry) =>
          chip(entry.key, entry.label, newsItems(entry.key).length, `<i class="plaza-news-dot is-${esc(entry.key)}" aria-hidden="true"></i>`)).join("")}</div>` : ""}
        ${sources.length > 1 ? `<div class="plaza-news-sources" role="tablist" aria-label="News sources">${[{ id: "all", name: "All sources" }, ...sources].map((source) =>
          `<button type="button" role="tab" data-plaza-news-source="${esc(source.id)}" aria-selected="${newsSource === source.id}" class="${newsSource === source.id ? "is-active" : ""}">${esc(source.name)}</button>`).join("")}</div>` : ""}`;
    }
    if (!newsData && (newsLoading || !newsError)) {
      status.textContent = "Loading news…";
      list.innerHTML = '<div class="plaza-loading"><i></i><i></i><i></i></div>';
      return;
    }
    status.textContent = "";
    if (!newsData) {
      list.innerHTML = `<section class="plaza-empty"><b>News is unavailable right now.</b><p>${esc(newsError)}</p><button type="button" data-plaza-news-refresh>Try again</button></section>`;
      return;
    }
    // The newest stories with a picture lead in the carousel; the rest follow as cards.
    const slides = items.slice(0, 15).filter((item) => item.image).slice(0, HERO_SLIDES);
    // Cards come in pages: the first page renders at once, the next whenever the end of the list
    // scrolls near (rendering hundreds of cards at once made switching channels take seconds).
    const rest = items.filter((item) => !slides.includes(item));
    newsRest = rest;
    // Same channel, source and search as last time (a refresh): keep as many cards as were showing.
    const listKey = [newsChannel, newsSource, normalized].join("|");
    newsShown = Math.min(rest.length, listKey === newsListKey ? Math.max(newsShown, NEWS_PAGE) : NEWS_PAGE);
    newsListKey = listKey;
    newsPager?.disconnect();
    list.innerHTML = items.length
      ? (slides.length ? newsHeroMarkup(slides) : "") + rest.slice(0, newsShown).map(newsCardMarkup).join("") + (newsShown < rest.length ? NEWS_MORE : "")
      : `<section class="plaza-empty"><b>No news here right now.</b><p>${normalized ? "Nothing matches your search." : "New stories appear here as sources publish them."}</p></section>`;
    watchNewsMore(list);
  }

  const NEWS_PAGE = 36;
  const NEWS_MORE = '<div class="plaza-news-more" data-plaza-news-more aria-hidden="true"></div>';
  let newsRest = [];
  let newsShown = 0;
  let newsListKey = "";
  let newsPager = null;
  function watchNewsMore(list) {
    const sentinel = list.querySelector("[data-plaza-news-more]");
    if (!sentinel || !("IntersectionObserver" in window)) return;
    newsPager = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      const next = newsRest.slice(newsShown, newsShown + NEWS_PAGE);
      newsShown += next.length;
      sentinel.insertAdjacentHTML("beforebegin", next.map(newsCardMarkup).join(""));
      if (newsShown >= newsRest.length) { newsPager.disconnect(); sentinel.remove(); }
    }, { root: list.closest(".av-posts-scroll, .plaza-feed"), rootMargin: "0px 0px 900px 0px" });
    newsPager.observe(sentinel);
  }

  // A shared story becomes a citation block (see quoteMarkup), followed by room for the post.
  function newsCitation(item) {
    const title = item.title.replace(/[[\]\n]/g, " ").trim();
    const summary = String(item.summary || "").replace(/\s+/g, " ").trim();
    const byline = String(item.author || "").replace(/\S+@\S+/g, "").replace(/^\s*by\s+/i, "").replace(/[()[\]·]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
    return [`> [${title}](${item.url})`, summary && `> ${summary}`, `> — ${[item.sourceName, byline].filter(Boolean).join(" · ")}`]
      .filter(Boolean).join("\n") + "\n\n";
  }

  function discussNews(id) {
    const item = newsItems().find((entry) => entry.id === id);
    if (!item) return;
    openCreate();
    composeCategory = "Campus life";
    renderComposeCategory();
    if (addComposeTag("news")) renderComposeTags();
    const form = host.querySelector("[data-plaza-create-form]");
    const title = form?.querySelector('input[name="title"]');
    const body = form?.querySelector('textarea[name="body"]');
    if (title) title.value = item.title.slice(0, 140);
    if (body) {
      body.value = newsCitation(item);
      const count = form.querySelector("[data-plaza-character-count]");
      if (count) count.textContent = `${body.value.length.toLocaleString()} / 6,000`;
      body.focus();
      body.setSelectionRange(body.value.length, body.value.length);
    }
  }

  function shell() {
    if (host.dataset.ready === "true") return;
    host.innerHTML = `<div class="plaza-shell">
      <div class="plaza-layout${plazaSidebarCollapsed ? " is-sidebar-collapsed" : ""}">
        <button type="button" class="plaza-sidebar-toggle" data-plaza-sidebar-toggle aria-expanded="${!plazaSidebarCollapsed}" aria-label="${plazaSidebarCollapsed ? "Show topic sidebar" : "Hide topic sidebar"}" title="${plazaSidebarCollapsed ? "Show sidebar" : "Hide sidebar"}"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.75" y="3.75" width="14.5" height="12.5" rx="3"/><path d="M8 3.75v12.5"/><path class="plaza-toggle-pane" d="M4.6 6.6h1.6M4.6 9h1.6M4.6 11.4h1.6"/></svg></button>
        <aside class="plaza-rail">
          <div class="plaza-rail-tools">
            <div class="plaza-search-row"><label class="plaza-search"><span class="plaza-sr-only">Search discussions</span><input type="search" data-plaza-search placeholder="Search discussions"></label><button type="button" class="plaza-new-post" data-plaza-create aria-label="New post" title="New post"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg></button><button type="button" class="plaza-updates-entry" data-plaza-open-updates aria-label="Open Plaza updates" title="Plaza updates"><span class="plaza-updates-symbol" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M5.25 8.2a4.75 4.75 0 0 1 9.5 0v2.5l1.25 2.2H4l1.25-2.2zM8.2 15a2 2 0 0 0 3.6 0"/></svg></span><span class="plaza-updates-copy"><b>Plaza updates</b></span><span class="plaza-updates-count" data-plaza-updates-count hidden>0</span></button></div>
          </div>
          <nav class="plaza-topics" aria-label="Plaza topics">${topicsMarkup()}</nav>
        </aside>
        <main class="plaza-feed">
          <section class="plaza-topic-summary" data-plaza-topic-summary hidden></section>
          <div class="plaza-sortbar" role="tablist" aria-label="Sort discussions"><button type="button" role="tab" data-plaza-sort="new">Latest</button><button type="button" role="tab" data-plaza-sort="top">Popular</button><button type="button" role="tab" data-plaza-sort="unanswered">Unanswered</button></div>
          <div class="plaza-feed-status" data-plaza-status aria-live="polite"></div>
          <div class="plaza-posts" data-plaza-list></div>
        </main>
      </div>
    </div>
    <dialog class="plaza-dialog plaza-create-dialog" aria-label="Start a discussion">
      <form class="plaza-compose-form" data-plaza-create-form>
        <header class="plaza-compose-head"><button type="button" data-plaza-close aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8"/></svg></button></header>
        <div class="plaza-compose-body">
          <div class="plaza-compose-category" role="radiogroup" aria-label="Category" data-plaza-category-list></div>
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
          <div class="plaza-compose-media">
            <div class="plaza-compose-media-tools">
              <button type="button" data-plaza-image-link-toggle aria-expanded="false" title="Add an image from a link"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.5" cy="8.5" r="1.4"/><path d="m4 14.5 4-4 3 3 2-2 3 3"/></svg>Image link</button>
              <label title="Upload an image (up to 1 MB) or a PDF (up to 2 MB)"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.5 9.5 9 14a3 3 0 0 1-4.2-4.2l5.3-5.3a2 2 0 0 1 2.8 2.8l-5.2 5.2a1 1 0 0 1-1.4-1.4L11 6.4"/></svg>Upload file<input type="file" data-plaza-file-input accept="image/png,image/jpeg,image/webp,image/gif,application/pdf" hidden></label>
              <span class="plaza-compose-upload-status" data-plaza-upload-status aria-live="polite"></span>
            </div>
            <div class="plaza-compose-link-row" data-plaza-image-link-row hidden>
              <input type="url" data-plaza-image-link-input inputmode="url" autocomplete="off" placeholder="Paste an image link (https://…)">
              <button type="button" data-plaza-image-link-add>Insert</button>
            </div>
          </div>
        </div>
        <footer class="plaza-compose-foot"><div><span>Clear questions get better answers.</span><span data-plaza-character-count>0 / 6,000</span></div><button type="submit">Publish</button></footer>
      </form>
    </dialog>
    <dialog class="plaza-dialog plaza-updates-dialog" aria-label="Plaza updates">
      <section class="plaza-updates-center">
        <header><div><h2>Updates</h2><span>Replies, new posts and votes</span></div><button type="button" data-plaza-close aria-label="Close updates"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg></button></header>
        <div class="plaza-updates-list" data-plaza-updates-list></div>
        <footer><button type="button" data-plaza-updates-read>Mark all as read</button></footer>
      </section>
    </dialog>
    <dialog class="plaza-dialog plaza-buddy-dialog" aria-label="Course buddies">
      <section class="plaza-buddy-panel" data-plaza-buddy-panel></section>
    </dialog>
    <div class="plaza-toast" data-plaza-toast role="status" aria-live="polite" hidden></div>`;
    host.dataset.ready = "true";
    bind();
    render();
  }

  function syncVisibleSidebarState() {
    host.closest(".community-app")?.classList.toggle("is-sidebar-collapsed", plazaSidebarCollapsed);
  }

  function applyPlazaSidebarState() {
    const layout = host.querySelector(".plaza-layout");
    const toggle = host.querySelector("[data-plaza-sidebar-toggle]");
    layout?.classList.toggle("is-sidebar-collapsed", plazaSidebarCollapsed);
    syncVisibleSidebarState();
    if (!toggle) return;
    toggle.setAttribute("aria-expanded", String(!plazaSidebarCollapsed));
    toggle.setAttribute("aria-label", plazaSidebarCollapsed ? "Show topic sidebar" : "Hide topic sidebar");
    toggle.title = plazaSidebarCollapsed ? "Show sidebar" : "Hide sidebar";
  }

  plazaNarrowLayout.addEventListener?.("change", (event) => {
    if (plazaSidebarUserSet) return;
    plazaSidebarCollapsed = event.matches;
    applyPlazaSidebarState();
  });

  function commentMarkup(comment) {
    const menuOpen = openCommentMenuId === String(comment.id);
    const post = posts.find((item) => String(item.id) === String(comment.postId));
    const isBest = Boolean(post?.bestCommentId) && String(post.bestCommentId) === String(comment.id);
    // The person who asked picks the reply that solved it (questions only).
    const canPick = Boolean(post?.canEdit || post?.canDelete) && Boolean(categoryInfo(postCategory(post)).question);
    const bestItem = canPick
      ? `<button type="button" role="menuitem" data-plaza-comment-action="best" data-comment-id="${esc(comment.id)}">${isBest ? "Remove best answer" : "Mark as best answer"}</button>`
      : "";
    return `<article class="plaza-inline-comment${isBest ? " is-best" : ""}">
      ${avatar(comment)}
      <div class="plaza-inline-comment-body">
        <header><b>${esc(comment.name)}</b><span class="plaza-major-chip" title="${esc(majorLabel(comment))}">${esc(majorLabel(comment))}</span>${isBest ? '<span class="plaza-best-badge"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>Best answer</span>' : ""}<time>${esc(relativeTime(comment.createdAt))}</time><div class="plaza-comment-menu-wrap">
          <button type="button" data-plaza-comment-menu="${esc(comment.id)}" aria-label="Comment actions" aria-expanded="${menuOpen}"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.35"/><circle cx="10" cy="10" r="1.35"/><circle cx="16" cy="10" r="1.35"/></svg></button>
          ${menuOpen ? `<div class="plaza-mini-menu" role="menu">${bestItem}${comment.canDelete ? `<button type="button" role="menuitem" data-plaza-comment-action="delete" data-comment-id="${esc(comment.id)}">Delete</button>` : ""}<button type="button" role="menuitem" data-plaza-comment-action="copy" data-comment-id="${esc(comment.id)}">Copy</button></div>` : ""}
        </div></header>
        <div class="plaza-comment-copy">${postMarkdown(comment.body)}</div>
      </div>
    </article>`;
  }

  function inlineThreadMarkup(post) {
    const replies = postComments(post.id);
    const best = replies.find((comment) => String(comment.id) === String(post.bestCommentId || ""));
    const thread = best ? [best, ...replies.filter((comment) => comment !== best)] : replies;
    const summary = thread.length >= 3
      ? `<button type="button" class="plaza-thread-summary" data-plaza-summarize="${esc(post.id)}" title="Summarize ${thread.length} replies with AI"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5c.4 3.6 2.4 5.6 6 6-3.6.4-5.6 2.4-6 6-.4-3.6-2.4-5.6-6-6 3.6-.4 5.6-2.4 6-6z"/></svg>Summarize</button>`
      : "";
    return `<section class="plaza-inline-thread">
      ${summary}
      <div class="plaza-inline-comments">
        ${thread.length ? thread.map(commentMarkup).join("") : '<p class="plaza-inline-empty">No replies yet. Add the first one.</p>'}
      </div>
      <form class="plaza-inline-reply" data-plaza-inline-comment-form data-post-id="${esc(post.id)}">
        <textarea name="body" maxlength="2500" required placeholder="Write a reply…"></textarea>
        <button type="submit" aria-label="Send reply" title="Send reply"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg></button>
      </form>
    </section>`;
  }

  // Columbia news posts (by the Columbia News account) get their own card. Their body is a
  // citation block: "> [headline](url)", an optional "> ![](image)", the summary, "> — Source".
  const isNewsPost = (post) => post?.code === "COLUMBIANEWS";
  // Category symbols for post headers (same flat tile style as the news units below).
  const CATEGORY_ICONS = {
    course: '<path d="M3.5 4.5c1.6-.7 3.1-.7 4.5.3 1.4-1 2.9-1 4.5-.3v7.5c-1.6-.7-3.1-.7-4.5.3-1.4-1-2.9-1-4.5-.3zM8 4.8v7.5"/>',
    registration: '<path d="M3.5 4.5h9v8h-9zM3.5 7h9M6 3.5v2M10 3.5v2M6 9.8l1.3 1.2L10 8.6"/>',
    resources: '<path d="M3.5 5V12.5h9V6.5H8L6.8 5z"/>',
    life: '<path d="M8 3.5 9.2 6.8 12.5 8 9.2 9.2 8 12.5 6.8 9.2 3.5 8l3.3-1.2z"/>',
    site: '<circle cx="8" cy="8" r="2"/><path d="M8 3v1.5M8 11.5V13M3 8h1.5M11.5 8H13M4.5 4.5l1 1M10.5 10.5l1 1M11.5 4.5l-1 1M5.5 10.5l-1 1"/>',
  };
  // Each Columbia school or outlet gets its own colour, symbol and field label.
  const NEWS_UNIT_ICONS = {
    press: '<path d="M3.5 3.5h7v9h-7zM10.5 6h2v5.5a1 1 0 0 1-2 0M5.5 6h3M5.5 8.5h3M5.5 11h2"/>',
    chat: '<path d="M3 4.5h10v6H7.5L4.5 13v-2.5H3z"/>',
    leaf: '<path d="M4 12c0-5 3.5-8 9-8 0 5.5-3 9-8 9M4 12l4-4"/>',
    code: '<path d="m6 5-3 3 3 3M10 5l3 3-3 3"/>',
    health: '<path d="M6.5 3.5h3v3h3v3h-3v3h-3v-3h-3v-3h3z"/>',
    pen: '<path d="M10.5 3.5 12.5 5.5 6 12H4v-2zM9 5l2 2"/>',
    news: '<path d="M3.5 4h9v8h-9zM5.5 6.5h5M5.5 9h5"/>',
  };
  const NEWS_UNITS = {
    "Columbia Spectator": { label: "Spectator", field: "Student press", color: "#0a5fb4", icon: "press" },
    "Bwog": { label: "Bwog", field: "Campus life", color: "#e3641c", icon: "chat" },
    "Columbia Climate School": { label: "Climate School", field: "Climate & Earth", color: "#248a3d", icon: "leaf" },
    "Columbia CS": { label: "Computer Science", field: "Engineering", color: "#5e5ce6", icon: "code" },
    "Columbia Public Health": { label: "Public Health", field: "Mailman School", color: "#0b8494", icon: "health" },
    "Columbia Journalism Review": { label: "Journalism Review", field: "Journalism", color: "#d0312d", icon: "pen" },
  };
  // The header shows the outlet in its colour and its field; the article's author is the byline.
  function newsUnitMarkup(source) {
    const unit = NEWS_UNITS[source] || { label: source || "Columbia News", field: "Columbia", color: "#0a5fb4", icon: "news" };
    return `<span class="plaza-news-unit" style="--unit:${unit.color}" title="${esc(source || unit.label)}"><i aria-hidden="true"><svg viewBox="0 0 16 16">${NEWS_UNIT_ICONS[unit.icon]}</svg></i><b>${esc(unit.label)}</b></span>`;
  }
  function newsPostParts(post) {
    const lines = String(post.body || "").split("\n").map((line) => line.replace(/^\s*>\s?/, "").trim()).filter(Boolean);
    const parts = { url: "", image: "", source: "", excerpt: [] };
    for (const line of lines) {
      const link = line.match(/^\[[^\]]*\]\((https:\/\/[^\s)]+)\)$/);
      const image = line.match(/^!\[[^\]]*\]\((https:\/\/[^\s)]+)\)$/);
      if (image) parts.image = image[1];
      else if (link && !parts.url) parts.url = link[1];
      else if (/^[—–-]{1,2}\s*\S/.test(line)) {
        // "— Source · Author"
        [parts.source, parts.author = ""] = line.replace(/^[—–-]{1,2}\s*/, "").split(/\s+·\s+/);
      }
      else parts.excerpt.push(line);
    }
    try { parts.site = new URL(parts.url).hostname.replace(/^www\./, ""); } catch { parts.site = ""; }
    return parts;
  }

  function postMarkup(post) {
    const postMenuOpen = openPostMenuId === String(post.id);
    const threadExpanded = expandedPosts.has(String(post.id));
    const bodyExpanded = expandedBodies.has(String(post.id));
    const bodyText = String(post.body || "").trim();
    // Long posts show their first few lines fading out; clicking the faded text opens the rest.
    // Link and image addresses don't count toward the length; an image counts as a few lines.
    const readableBody = bodyText.replace(/!?\[([^\]]*)\]\([^)\s]+\)/g, "$1").replace(/https?:\/\/\S+/g, "");
    const mediaCount = (bodyText.match(/!\[[^\]]*\]\([^)\s]+\)/g) || []).length;
    const canExpandBody = readableBody.length > 320 || mediaCount > 1
      || readableBody.split("\n").filter((line) => line.trim()).length + mediaCount * 3 > 6;
    const points = plazaPointBreakdown(post);
    const category = categoryInfo(postCategory(post));
    // Tags that only repeat the category (or an old built-in topic) are left off the card.
    const news = isNewsPost(post) ? newsPostParts(post) : null;
    const tags = news ? [] : postTags(post).filter((tag) => !isCategoryKey(tag) && !legacyTopicLabels[tag.toLowerCase()]);
    const kicker = news
      ? newsUnitMarkup(news.source)
      : `<button type="button" class="plaza-category-chip is-${category.slug}" data-plaza-scope="cat:${esc(category.key)}" title="See all ${esc(category.label)} posts"><i aria-hidden="true"><svg viewBox="0 0 16 16">${CATEGORY_ICONS[category.slug] || CATEGORY_ICONS.life}</svg></i>${esc(category.label)}</button>${post.bestCommentId ? '<span class="plaza-solved" title="The author marked a best answer">Solved</span>' : isUnanswered(post) ? '<span class="plaza-unanswered">Unanswered</span>' : ""}`;
    return `<article class="plaza-post is-${category.slug}${news ? " is-news-post" : ""}${post.canDelete ? " is-own" : ""}" id="post-${esc(post.id)}" data-post-id="${esc(post.id)}">
      <div class="plaza-post-main">
        <header class="plaza-post-top">${kicker}<time>${esc(relativeTime(post.createdAt))}</time><div class="plaza-post-menu-wrap">
          <button type="button" class="plaza-post-menu-trigger" data-plaza-post-menu="${esc(post.id)}" aria-label="Post actions" aria-expanded="${postMenuOpen}"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.35"/><circle cx="10" cy="10" r="1.35"/><circle cx="16" cy="10" r="1.35"/></svg></button>
          ${postMenuOpen ? `<div class="plaza-mini-menu" role="menu">${(post.canEdit || post.canDelete) ? `<button type="button" role="menuitem" data-plaza-post-action="edit" data-post-id="${esc(post.id)}">Edit</button>` : ""}${post.canDelete ? `<button type="button" role="menuitem" data-plaza-post-action="delete" data-post-id="${esc(post.id)}">Delete</button>` : ""}<button type="button" role="menuitem" data-plaza-post-action="share" data-post-id="${esc(post.id)}">Share</button><button type="button" role="menuitem" data-plaza-copy-post="${esc(post.id)}">Copy</button><button type="button" role="menuitem" data-plaza-copy-post-link="${esc(post.id)}">Copy link</button><button type="button" role="menuitem" data-plaza-quote-post="${esc(post.id)}">Quote</button></div>` : ""}
        </div></header>
        <button type="button" class="plaza-post-open" data-plaza-toggle-thread="${esc(post.id)}"><h2>${esc(post.title)}</h2></button>
        ${news ? `${news.excerpt.length ? `<p class="plaza-news-post-excerpt">${esc(news.excerpt.join(" "))}</p>` : ""}${news.image ? `<a class="plaza-news-post-image" href="${esc(news.url)}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true"><img src="${esc(news.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onload="this.parentElement.classList.add('is-loaded')" onerror="this.parentElement.remove()"><span class="plaza-news-post-hint" aria-hidden="true">Enter</span></a>` : ""}` : !bodyText ? "" : canExpandBody && !bodyExpanded
          ? `<div class="plaza-post-copy is-clamped" data-plaza-expand-body="${esc(post.id)}" role="button" tabindex="0" aria-expanded="false" aria-label="Show the full post">${postMarkdown(bodyText, { title: post.title })}</div>`
          : `<div class="plaza-post-copy${bodyExpanded ? " is-expanded" : ""}">${postMarkdown(bodyText, { title: post.title })}</div>${canExpandBody ? `<button type="button" class="plaza-collapse-body" data-plaza-expand-body="${esc(post.id)}" aria-expanded="true" aria-label="Collapse post" title="Collapse"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 12 5-5 5 5"/></svg></button>` : ""}`}
        ${attachedCoursesMarkup(post)}
        ${tags.length ? `<div class="plaza-post-label-row"><div class="plaza-post-tags">${tags.map((tag) => `<button type="button" class="plaza-topic-chip" data-plaza-tag-link="${esc(tag)}" aria-label="Open ${esc(topicLabel(tag))} discussions">${esc(topicLabel(tag))}</button>`).join("")}</div></div>` : ""}
        <footer class="plaza-post-actions">
          <span class="plaza-post-byline">${avatar(post, "is-post-author")}<span class="plaza-post-author"${news?.author ? ` title="Written by ${esc(news.author)} · posted by ${esc(post.name)}"` : ""}>${esc(news?.author || post.name)}</span><span class="plaza-major-chip" title="${esc(majorLabel(post))}">${esc(majorLabel(post))}</span></span>
          <span class="plaza-post-stats"><div class="plaza-votes" aria-label="Post score">
            <button type="button" data-plaza-vote="1" class="${post.myVote === 1 ? "is-active" : ""}" aria-label="Upvote" title="Upvote"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 12 5-5 5 5"/></svg></button>
            <b>${Number(post.score) || 0}</b>
            <button type="button" data-plaza-vote="-1" class="${post.myVote === -1 ? "is-active" : ""}" aria-label="Downvote" title="Downvote"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></button>
          </div>
          <button type="button" class="plaza-save-toggle${isSaved(post) ? " is-active" : ""}" data-plaza-save="${esc(post.id)}" aria-pressed="${isSaved(post)}" aria-label="${isSaved(post) ? "Remove from Saved" : "Save post"}" title="${isSaved(post) ? "Saved" : "Save"}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3.5h8a1 1 0 0 1 1 1v12l-5-3.2L5 16.5v-12a1 1 0 0 1 1-1z"/></svg></button>
          <button type="button" class="plaza-action-pill" data-plaza-toggle-thread="${esc(post.id)}" aria-expanded="${threadExpanded}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4.5h12v8H9l-4 3v-3H4z"/></svg><span>${post.commentCount || 0}</span></button><span class="plaza-point-info" tabindex="0" aria-label="${points.total} Plaza points">i<span role="tooltip">${points.total} pt</span></span></span>
        </footer>
      </div>
      ${threadExpanded ? inlineThreadMarkup(post) : ""}
    </article>`;
  }

  function render() {
    shell();
    savePlazaView();
    if (newsSourcesOpen && !isNewsScope()) closeSourcesPop();
    // After the sidebar is rebuilt, refresh the sources card beside it (or hide it).
    if (sourcesPop) requestAnimationFrame(renderSourcesPop);
    host.querySelectorAll("[data-plaza-topic]").forEach((button) =>
      button.classList.toggle("is-active", button.dataset.plazaTopic === activeTopic));
    host.querySelectorAll("[data-plaza-sort]").forEach((button) => {
      const active = button.dataset.plazaSort === activeSort;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    const topicNav = host.querySelector(".plaza-topics");
    if (topicNav) {
      // Keep the sidebar where it was scrolled: replacing its rows would snap it back to the top.
      const railTop = topicNav.scrollTop;
      topicNav.innerHTML = topicsMarkup();
      topicNav.scrollTop = railTop;
    }
    const topicSummary = host.querySelector("[data-plaza-topic-summary]");
    const sortbar = host.querySelector(".plaza-sortbar");
    const feedList = host.querySelector("[data-plaza-list]");
    const newsView = isNewsScope() && activeTopic === "all";
    if (sortbar) sortbar.hidden = newsView;
    feedList?.classList.toggle("is-news", newsView);
    if (newsView) {
      renderNews(topicSummary, host.querySelector("[data-plaza-status]"), feedList);
      return;
    }
    const visible = visiblePosts();
    if (topicSummary) {
      const count = `${visible.length} ${visible.length === 1 ? "discussion" : "discussions"}`;
      let heading = "";
      if (activeTopic !== "all") heading = `<h1>#${esc(topicLabel(activeTopic))}</h1><p>${count}</p>`;
      else if (activeScope.startsWith("cat:")) {
        const category = categoryInfo(activeScope.slice(4));
        heading = `<h1>${esc(category.label)}</h1><p>${esc(category.hint)} · ${count}</p>`;
      } else if (activeScope === "saved") {
        heading = `<h1>Saved</h1><p>${visible.length} saved on this device</p>`;
      } else if (activeScope.startsWith("course:")) {
        const code = activeScope.slice(7);
        heading = `<h1>${esc(code)}</h1><p>${count} about this course</p><button type="button" class="plaza-ask-course" data-plaza-create>Ask about ${esc(code)}</button>`;
      }
      topicSummary.hidden = !heading;
      topicSummary.innerHTML = heading;
    }
    const status = host.querySelector("[data-plaza-status]");
    const list = host.querySelector("[data-plaza-list]");
    if (loading) {
      status.textContent = "Loading discussions…";
      list.innerHTML = `<div class="plaza-loading"><i></i><i></i><i></i></div>`;
      return;
    }
    status.textContent = "";
    const mainFeed = activeTopic === "all" && activeScope === "all" && !query;
    list.innerHTML = visible.length
      ? visible.map(postMarkup).join("")
      : activeScope === "saved"
        ? `<section class="plaza-empty"><b>Nothing saved yet.</b><p>Tap the bookmark on any post to keep it here.</p></section>`
      : activeSort === "unanswered"
        ? `<section class="plaza-empty"><b>Every question here has a reply.</b><p>New questions without an answer show up here.</p></section>`
        : `<section class="plaza-empty"><b>No discussions here yet.</b><p>Start the first conversation here.</p><button type="button" data-plaza-create>Start a discussion</button></section>`;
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
      <div class="plaza-detail-copy">${postMarkdown(post.body, { title: post.title })}</div>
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

  // Composer media: an image link or an uploaded file is inserted into the body as its own line.
  let composeUploading = false;
  function resetComposeMedia() {
    const row = host.querySelector("[data-plaza-image-link-row]");
    const toggle = host.querySelector("[data-plaza-image-link-toggle]");
    const input = host.querySelector("[data-plaza-image-link-input]");
    if (row) row.hidden = true;
    if (toggle) toggle.setAttribute("aria-expanded", "false");
    if (input) input.value = "";
    if (!composeUploading) setUploadStatus("");
  }

  function setUploadStatus(message, state = "") {
    const status = host.querySelector("[data-plaza-upload-status]");
    if (!status) return;
    status.textContent = message;
    status.className = `plaza-compose-upload-status${state ? ` is-${state}` : ""}`;
  }

  function insertIntoCompose(text) {
    const area = host.querySelector(".plaza-compose-details");
    if (!area) return;
    const start = area.selectionStart ?? area.value.length;
    const end = area.selectionEnd ?? start;
    const before = area.value.slice(0, start);
    const after = area.value.slice(end);
    const lead = before && !before.endsWith("\n") ? "\n" : "";
    const trail = after && !after.startsWith("\n") ? "\n" : "";
    const insert = `${lead}${text}${trail}`;
    if (area.value.length - (end - start) + insert.length > 6000) {
      setUploadStatus("The post is too long to add this.", "error");
      return;
    }
    area.value = `${before}${insert}${after}`;
    const caret = before.length + insert.length;
    area.focus();
    area.setSelectionRange(caret, caret);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  }

  const markdownLabel = (name) => String(name || "file").replace(/[[\]()\n\r]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "file";

  function addImageLink() {
    const input = host.querySelector("[data-plaza-image-link-input]");
    const value = String(input?.value || "").trim();
    let url = null;
    try { url = new URL(value); } catch {}
    if (!url || url.protocol !== "https:") {
      setUploadStatus("Use an https:// image link.", "error");
      input?.focus();
      return;
    }
    insertIntoCompose(`![image](${url.href.replace(/[()\s]/g, (c) => encodeURIComponent(c))})`);
    resetComposeMedia();
  }

  // Large photos are resized in the browser (longest side 1600px) so they fit the 1 MB upload limit.
  async function shrinkImage(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size <= 900_000) return file;
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    for (const quality of [0.86, 0.75, 0.62]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= 1_000_000) {
        return new File([blob], file.name.replace(/\.[a-z0-9]+$/i, "") + ".jpg", { type: "image/jpeg" });
      }
    }
    return file;
  }

  const fileToBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.readAsDataURL(file);
  });

  async function uploadComposeFile(original) {
    if (!original || composeUploading) return;
    const isImage = /^image\/(png|jpeg|webp|gif)$/.test(original.type);
    const isPdf = original.type === "application/pdf";
    if (!isImage && !isPdf) {
      setUploadStatus("Choose a PNG, JPEG, WebP, GIF or PDF file.", "error");
      return;
    }
    composeUploading = true;
    try {
      setUploadStatus(`Preparing ${original.name}…`, "busy");
      const file = isImage ? await shrinkImage(original) : original;
      const limit = isImage ? 1_150_000 : 2_097_152;
      if (file.size > limit) throw new Error(isImage ? "Images must be under 1 MB." : "PDFs must be under 2 MB.");
      let url = "";
      if (previewMode) {
        url = URL.createObjectURL(file);
      } else {
        if (!user?.sub) throw new Error("Sign in to upload files.");
        if (!window.AntivergilScheduleCloud?.plazaUpload) throw new Error("Uploads are temporarily unavailable.");
        setUploadStatus(`Checking ${file.name} against the community guidelines…`, "busy");
        const result = await window.AntivergilScheduleCloud.plazaUpload(user, {
          name: file.name, mimeType: file.type, content: await fileToBase64(file),
        });
        url = String(result?.file?.url || "");
        if (!/^https:\/\//.test(url)) throw new Error("The upload did not finish. Try again.");
      }
      const label = markdownLabel(file.name);
      insertIntoCompose(isImage ? `![${label}](${url})` : `[📎 ${label}](${url})`);
      setUploadStatus(`Added ${file.name}`, "done");
    } catch (error) {
      setUploadStatus(error?.message || "The file could not be uploaded.", "error");
    } finally {
      composeUploading = false;
    }
  }

  function openCreate(editId = "") {
    const dialog = host.querySelector(".plaza-create-dialog");
    const post = editId ? posts.find((item) => String(item.id) === String(editId)) : null;
    editingPostId = post ? String(post.id) : null;
    composeTags = post ? postTags(post).filter((tag) => !isCategoryKey(tag)).slice(0, maxFreeTags) : [];
    composeCategory = post ? postCategory(post) : activeScope.startsWith("cat:") ? activeScope.slice(4) : "";
    renderComposeCategory();
    renderComposeTags();
    showComposeMessage("");
    resetComposeMedia();
    composeCourses = post
      ? (Array.isArray(post.courses) && post.courses.length ? post.courses : post.course ? [post.course] : [])
        .map(normalizeCourse)
        .filter(Boolean)
        .slice(0, maxCourses)
      : activeScope.startsWith("course:") ? [normalizeCourse({ code: activeScope.slice(7) })].filter(Boolean) : [];
    if (!post && composeCourses.length && !composeCategory) composeCategory = "Course Q&A";
    renderComposeCategory();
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
    if (String(body?.action || "").startsWith("buddy-")) return previewBuddyCall(body);
    if (["post-create", "post-update", "comment-create", "vote", "best-answer"].includes(body?.action)) {
      return { ok: true };
    }
    // The backend posts new Columbia stories as "Columbia News" (netlify/functions/lib/plaza-news.mjs);
    // the preview does the same from the local news feed.
    await loadNews();
    const newsPosts = newsItems("columbia")
      .filter((item) => !/^daily mini\b|crossword/i.test(item.title))
      .sort((a, b) => Date.parse(newsTime(b)) - Date.parse(newsTime(a)))
      .slice(0, 6)
      .map((item) => ({
        id: `preview-news-${item.id}`, code: "COLUMBIANEWS", name: "Columbia News", points: 0,
        tags: ["Campus life", "Columbia news"], topic: "Campus life",
        title: item.title.slice(0, 140),
        body: newsCitation(item).trim().replace("\n", /^https:\/\//.test(item.image || "") ? `\n> ![](${item.image})\n` : "\n"),
        createdAt: newsTime(item), score: 0, myVote: 0, commentCount: 0, courses: [],
      }));
    return { posts: [...structuredClone(previewPosts), ...newsPosts], comments: structuredClone(previewComments) };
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
    if (match && linkedPostId !== postId) {
      linkedPostId = postId;
      needsRender = true;
    }
    if (!expandedPosts.has(postId)) {
      expandedPosts.add(postId);
      persistExpandedPosts();
      needsRender = true;
    }
    // A followed link: the News page, a topic or a category can hide the post, so show all posts.
    // (Coming back to the last post you read keeps the page you were on.)
    if (match && (isNewsScope() || !visiblePosts().some((post) => String(post.id) === postId))) {
      if (activeTopic !== "all" || activeScope !== "all") needsRender = true;
      activeTopic = "all";
      activeScope = "all";
    } else if (!match && !visiblePosts().some((post) => String(post.id) === postId) && activeTopic !== "all") {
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

  window.addEventListener("hashchange", () => {
    if (!host.hidden && loaded && /^#post-/.test(location.hash)) focusSharedPost();
  });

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
      // Quote the post as a citation: its title (linked back to the post), an excerpt, and the author.
      const title = String(post.title || "").replace(/[[\]\n]/g, " ").trim();
      const link = `${location.origin}/plaza/#post-${post.id}`;
      const excerpt = String(post.body || "").replace(/^\s*>.*$/gm, "").replace(/\s+/g, " ").trim();
      textarea.value = [
        link.startsWith("https://") ? `> [${title}](${link})` : `> **${title}**`,
        excerpt && `> ${excerpt.length > 180 ? `${excerpt.slice(0, 179).trimEnd()}…` : excerpt}`,
        `> — ${String(post.name || "Plaza").trim()}`,
      ].filter(Boolean).join("\n") + "\n\n";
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

  // Course buddies: a sign-up list per course. Put your name down for your courses, then see
  // everyone else on the list for them and add anyone as a friend. Nothing is random.
  var buddy = { loaded: false, loading: false, inPool: false, courses: [], note: "", people: [], course: "", busy: false, error: "", editing: false, requested: new Set() };
  var previewBuddyState = { inPool: false, courses: [], note: "" };

  function previewBuddyCall(body) {
    const people = () => {
      const list = previewBuddyState.courses;
      if (!list.length) return [];
      const notes = ["Looking for someone to do practice problems with before the final.", "Down to study at Butler most evenings.", "", "Want to compare notes after lecture?"];
      return [demoPeople.jixuan, demoPeople.ray, demoPeople.maya, demoPeople.lin].map(({ points, ...person }, index) => ({
        ...person,
        note: notes[index],
        isFriend: index === 1,
        sharedCourses: index === 0 ? list.slice(0, 2) : [list[index % list.length]],
      }));
    };
    if (body.action === "buddy-status") return { ...previewBuddyState, people: previewBuddyState.inPool ? people() : [] };
    if (body.action === "buddy-leave") { previewBuddyState = { inPool: false, courses: [], note: "" }; return { ok: true, inPool: false, people: [] }; }
    if (body.action === "buddy-join") {
      previewBuddyState = { inPool: true, courses: (body.courses || []).slice(0, 12), note: String(body.note || "").slice(0, 140) };
      return { ok: true, ...previewBuddyState, people: people() };
    }
    return { error: "Unknown action." };
  }

  function applyBuddy(result) {
    buddy.inPool = Boolean(result.inPool);
    buddy.courses = Array.isArray(result.courses) ? result.courses : [];
    buddy.note = result.note || "";
    buddy.people = Array.isArray(result.people) ? result.people : [];
    if (buddy.course && !buddy.courses.includes(buddy.course)) buddy.course = "";
    buddy.loaded = true;
  }

  function openBuddy() {
    const dialog = host.querySelector(".plaza-buddy-dialog");
    if (!dialog) return;
    buddy.error = "";
    renderBuddy();
    dialog.showModal?.() || (dialog.open = true);
    // Always refresh: the list changes as classmates join.
    loadBuddy();
  }

  async function loadBuddy() {
    buddy.loading = !buddy.loaded;
    renderBuddy();
    try {
      applyBuddy(await call({ action: "buddy-status" }));
    } catch (error) {
      buddy.error = error.message || "Course buddies are unavailable right now.";
    } finally {
      buddy.loading = false;
      renderBuddy();
    }
  }

  async function joinBuddy(form) {
    const courses = [...form.querySelectorAll('input[name="course"]:checked')].map((input) => input.value);
    if (!courses.length) {
      buddy.error = "Pick at least one course.";
      renderBuddy();
      return;
    }
    const note = String(form.elements.note?.value || "").trim().slice(0, 140);
    const wasEditing = buddy.editing;
    buddy.busy = true;
    buddy.error = "";
    renderBuddy();
    try {
      applyBuddy(await call({ action: "buddy-join", courses, note }));
      buddy.editing = false;
      if (!wasEditing) showToast("You're on the list.");
    } catch (error) {
      buddy.error = error.message || "Could not join right now.";
    } finally {
      buddy.busy = false;
      renderBuddy();
    }
  }

  async function addBuddyFriend(code) {
    try {
      if (!previewMode) {
        if (!user?.sub || !window.AntivergilScheduleCloud?.social) throw new Error("Sign in to add friends.");
        await window.AntivergilScheduleCloud.social(user, { action: "invite", code });
      }
      buddy.requested.add(code);
      renderBuddy();
      showToast("Friend request sent.");
    } catch (error) {
      showToast(error.message || "Could not send the friend request.", true);
    }
  }

  async function leaveBuddy() {
    try {
      await call({ action: "buddy-leave" });
      Object.assign(buddy, { inPool: false, courses: [], note: "", people: [], course: "", editing: false });
      renderBuddy();
      showToast("You're off the list. Nobody can see you there now.");
    } catch (error) {
      showToast(error.message || "Could not leave right now.", true);
    }
  }

  function renderBuddy() {
    const panel = host.querySelector("[data-plaza-buddy-panel]");
    if (!panel) return;
    const head = `<header><div><h2>Course buddies</h2><span>A list of classmates who want to study together</span></div><button type="button" data-plaza-close aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg></button></header>`;
    const error = buddy.error ? `<p class="plaza-buddy-error" role="alert">${esc(buddy.error)}</p>` : "";
    if (buddy.loading) {
      panel.innerHTML = `${head}<div class="plaza-buddy-body"><div class="plaza-loading"><i></i><i></i><i></i></div></div>`;
      return;
    }
    if (!buddy.inPool || buddy.editing) {
      const mine = [...new Set([...myCourses(), ...buddy.courses])];
      const chosen = buddy.editing ? new Set(buddy.courses) : new Set(mine);
      panel.innerHTML = `${head}<form class="plaza-buddy-body plaza-buddy-join" data-plaza-buddy-form>
        <p class="plaza-buddy-lede">${buddy.editing ? "Choose the courses you're on the list for." : "Put your name on the list for your courses. You'll see everyone else on the list for them, and they'll see you, so you can add each other as friends."}</p>
        ${mine.length ? `<fieldset class="plaza-buddy-courses"><legend>List me for</legend>${mine.map((code) => `<label><input type="checkbox" name="course" value="${esc(code)}"${chosen.has(code) ? " checked" : ""}><span>${esc(code)}</span></label>`).join("")}</fieldset>`
          : '<p class="plaza-buddy-empty">Add courses to a plan first, then come back to join the list.</p>'}
        <label class="plaza-buddy-note"><span>A line about you (optional)</span><input name="note" maxlength="140" value="${esc(buddy.note)}" placeholder="e.g. Looking for a study partner for the final"></label>
        ${error}
        <footer>${buddy.editing ? '<button type="button" class="is-quiet" data-plaza-buddy-leave>Leave the list</button>' : '<span>Only people on the list see it. Leave any time.</span>'}<button type="submit"${mine.length && !buddy.busy ? "" : " disabled"}>${buddy.busy ? "Saving…" : buddy.editing ? "Save" : "Join the list"}</button></footer>
      </form>`;
      return;
    }
    const count = (value) => (value ? buddy.people.filter((person) => (person.sharedCourses || []).includes(value)).length : buddy.people.length);
    const chips = [["", "All my courses"], ...buddy.courses.map((code) => [code, code])]
      .map(([value, label]) => `<button type="button" class="${buddy.course === value ? "is-active" : ""}" data-plaza-buddy-course="${esc(value)}" aria-pressed="${buddy.course === value}">${esc(label)}<em>${count(value)}</em></button>`).join("");
    const shown = buddy.people.filter((person) => !buddy.course || (person.sharedCourses || []).includes(buddy.course));
    const rows = shown.map((person) => {
      const requested = buddy.requested.has(person.code);
      const action = person.isFriend
        ? '<span class="plaza-buddy-state">Friends</span>'
        : `<button type="button" class="is-primary" data-plaza-buddy-add="${esc(person.code)}"${requested ? " disabled" : ""}>${requested ? "Request sent" : "Add friend"}</button>`;
      return `<li class="plaza-buddy-row">
        ${avatar(person, "is-buddy")}
        <div class="plaza-buddy-who">
          <div><b>${esc(person.name)}</b><span class="plaza-major-chip">${esc(majorLabel(person))}</span></div>
          <div class="plaza-buddy-shared">${(person.sharedCourses || []).map((code) => `<span>${esc(code)}</span>`).join("")}</div>
          ${person.note ? `<p class="plaza-buddy-quote">${esc(person.note)}</p>` : ""}
        </div>
        ${action}
      </li>`;
    }).join("");
    const empty = `<div class="plaza-buddy-result is-empty"><b>You're the first one here.</b><p>Nobody else is on the list for ${esc(buddy.course || "your courses")} yet. Tell your classmates, and they'll show up here when they join.</p></div>`;
    panel.innerHTML = `${head}<div class="plaza-buddy-body">
      <div class="plaza-buddy-chips" role="group" aria-label="Course">${chips}</div>
      ${shown.length ? `<ul class="plaza-buddy-list">${rows}</ul>` : empty}
      ${error}
      <footer><button type="button" class="is-quiet" data-plaza-buddy-edit>Edit my courses</button><button type="button" class="is-quiet" data-plaza-buddy-leave>Leave the list</button></footer>
    </div>`;
  }

  function toggleSaved(postId) {
    const id = String(postId);
    const saved = savedPosts.includes(id);
    savedPosts = saved ? savedPosts.filter((item) => item !== id) : [id, ...savedPosts].slice(0, 500);
    try { localStorage.setItem(savedPostsKey, JSON.stringify(savedPosts)); } catch {}
    render();
    showToast(saved ? "Removed from Saved." : "Saved. Find it under Saved in the sidebar.");
  }

  async function setBestAnswer(comment) {
    const post = posts.find((item) => String(item.id) === String(comment.postId));
    if (!post) return;
    const previous = post.bestCommentId || null;
    const next = String(previous || "") === String(comment.id) ? null : String(comment.id);
    post.bestCommentId = next;
    render();
    try {
      await call({ action: "best-answer", postId: post.id, commentId: next });
      showToast(next ? "Marked as the best answer." : "Best answer removed.");
    } catch (error) {
      post.bestCommentId = previous;
      render();
      showToast(error.message || "Could not update the best answer.", true);
    }
  }

  // Asks the AI for a short summary; it reads the thread itself with its read_plaza_post tool,
  // so the chat shows one short line instead of the whole discussion.
  function summarizeThread(postId) {
    const post = posts.find((item) => String(item.id) === String(postId));
    if (!post) return;
    if (!window.AntivergilAI?.ask) {
      showToast("The AI isn't available on this page.", true);
      return;
    }
    const title = String(post.title || "").replace(/\s+/g, " ").trim().slice(0, 140);
    const prompt = `Summarize the Plaza discussion "${title}" (#post-${post.id}) in a few short bullet points: the question, the main answers, where people agree or disagree, and anything still open.`;
    const replies = postComments(post.id).length;
    const card = { kind: "note", source: replies ? `Plaza · ${replies} ${replies === 1 ? "reply" : "replies"}` : "Plaza", title };
    const message = `Summarize this discussion <av-card>${JSON.stringify(card).replace(/</g, "\\u003c")}</av-card> <av-ask>${prompt.replace(/</g, "‹")}</av-ask>`;
    window.AntivergilAI.open?.();
    setTimeout(() => window.AntivergilAI.ask(message), 120);
  }

  // Today strip on top of All posts: five headlines, and what's next on your calendar.
  // Exams come first (up to 60 days out); the other dates of the next month fill the rest.
  // Weekly class meetings are left out: they'd crowd the card every day.
  function upcomingExams() {
    let events = [];
    try { events = window.AntivergilCalendarAI?.listEvents?.({})?.events || []; } catch { return []; }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const seen = new Set();
    const isExam = (event) => /\b(exams?|midterms?|finals?|quiz(?:zes)?|tests?|examinations)\b|考试|期中|期末|测验/i.test(event.title || "");
    const dated = events
      .map((event) => {
        const [year, month, day] = String(event.date).split("-").map(Number);
        const days = Math.round((new Date(year, month - 1, day) - today) / 864e5);
        return { ...event, days, exam: isExam(event) };
      })
      .filter((event) => event.days >= 0 && (event.exam ? event.days <= 60 : event.days <= 30 && event.kind !== "course"))
      .filter((event) => {
        const key = `${event.title}|${event.date}`.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    const byDate = (a, b) => a.days - b.days || (a.start ?? 0) - (b.start ?? 0);
    const exams = dated.filter((event) => event.exam).sort(byDate).slice(0, 3);
    const others = dated.filter((event) => !event.exam).sort(byDate).slice(0, Math.max(0, 4 - exams.length));
    return [...exams, ...others].sort(byDate);
  }

  // "Guardian Money" -> "Guardian": the section name is noise next to a headline.
  function shortSource(name) {
    const text = String(name || "").trim();
    if (/^(the )?guardian\b/i.test(text)) return "Guardian";
    if (/^bbc\b/i.test(text)) return "BBC";
    if (/^(the )?new york times\b|^nyt\b/i.test(text)) return "NYT";
    return text;
  }

  function todayMarkup() {
    let hidden = "";
    try { hidden = localStorage.getItem(todayHiddenKey) || ""; } catch {}
    if (hidden === new Date().toDateString()) return "";
    if (!newsData && !newsLoading && !newsError) setTimeout(() => loadNews(), 0);
    const dayAgo = Date.now() - 36 * 36e5;
    const headlines = mixNews(newsItems()
      .filter((item) => item.url && !/^daily mini\b|crossword/i.test(item.title || "") && Date.parse(newsTime(item)) > dayAgo)
      .sort((a, b) => Date.parse(newsTime(b)) - Date.parse(newsTime(a))))
      .slice(0, 5);
    const exams = upcomingExams();
    if (!headlines.length && !exams.length) return "";
    const when = (days) => (days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`);
    const digest = headlines.length ? `<section class="plaza-today-card plaza-digest">
        <header><b>Today's headlines</b><button type="button" data-plaza-scope="news">All news</button></header>
        <ol>${headlines.map((item) => `<li><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer"><span>${esc(item.title)}</span><em>${esc(shortSource(item.source || item.sourceName))}</em></a></li>`).join("")}</ol>
      </section>` : "";
    const countdown = exams.length ? `<section class="plaza-today-card plaza-countdown">
        <header><b>Coming up</b></header>
        <ul>${exams.map((event) => `<li class="${[event.days <= 3 && event.exam ? "is-soon" : "", event.exam ? "is-exam" : ""].join(" ").trim()}"><strong>${esc(when(event.days))}</strong><span>${esc(event.title)}</span><time>${esc(new Date(`${event.date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }))}</time></li>`).join("")}</ul>
        <button type="button" class="plaza-today-more" data-plaza-open-calendar>Open Calendar</button>
      </section>` : "";
    return `<div class="plaza-today${digest && countdown ? "" : " is-single"}">${digest}${countdown}<button type="button" class="plaza-today-hide" data-plaza-today-hide aria-label="Hide until tomorrow" title="Hide until tomorrow"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 4.5 7 7m0-7-7 7"/></svg></button></div>`;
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
    // News photos: the "Enter" label follows the pointer.
    host.addEventListener("pointermove", (event) => {
      const link = event.target.closest?.(".plaza-news-post-image");
      if (!link) return;
      const box = link.getBoundingClientRect();
      link.style.setProperty("--hint-x", `${event.clientX - box.left}px`);
      link.style.setProperty("--hint-y", `${event.clientY - box.top}px`);
    });
    host.addEventListener("change", (event) => {
      if (!event.target.matches("[data-plaza-file-input]")) return;
      const [file] = event.target.files || [];
      event.target.value = "";
      uploadComposeFile(file);
    });
    host.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-plaza-news-sources-toggle]")) {
        event.preventDefault();
        event.stopPropagation();
        newsSourcesOpen = !newsSourcesOpen;
        render();
        requestAnimationFrame(renderSourcesPop);
        host.querySelector("[data-plaza-news-sources-toggle]")?.focus();
      }
    });
    host.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || !event.target.matches("[data-plaza-image-link-input]")) return;
      event.preventDefault();
      addImageLink();
    });
    host.addEventListener("submit", (event) => {
      const form = event.target.closest("[data-plaza-buddy-form]");
      if (!form) return;
      event.preventDefault();
      joinBuddy(form);
    });
    host.addEventListener("click", (event) => {
      const saveToggle = event.target.closest("[data-plaza-save]");
      if (saveToggle) {
        toggleSaved(saveToggle.dataset.plazaSave);
        return;
      }
      if (event.target.closest("[data-plaza-buddy-open]")) {
        openBuddy();
        return;
      }
      const buddyCourse = event.target.closest("[data-plaza-buddy-course]");
      if (buddyCourse) {
        buddy.course = buddyCourse.dataset.plazaBuddyCourse;
        renderBuddy();
        return;
      }
      const buddyAdd = event.target.closest("[data-plaza-buddy-add]");
      if (buddyAdd) {
        addBuddyFriend(buddyAdd.dataset.plazaBuddyAdd);
        return;
      }
      if (event.target.closest("[data-plaza-buddy-edit]")) {
        buddy.editing = true;
        renderBuddy();
        return;
      }
      if (event.target.closest("[data-plaza-buddy-leave]")) {
        leaveBuddy();
        return;
      }
      const summarize = event.target.closest("[data-plaza-summarize]");
      if (summarize) {
        summarizeThread(summarize.dataset.plazaSummarize);
        return;
      }
      if (event.target.closest("[data-plaza-open-calendar]")) {
        document.querySelector('button[data-view="calendar"]')?.click();
        return;
      }
      if (event.target.closest("[data-plaza-today-hide]")) {
        try { localStorage.setItem(todayHiddenKey, new Date().toDateString()); } catch {}
        render();
        return;
      }
      const imageToggle = event.target.closest("[data-plaza-image-link-toggle]");
      if (imageToggle) {
        const row = host.querySelector("[data-plaza-image-link-row]");
        const opening = row.hidden;
        row.hidden = !opening;
        imageToggle.setAttribute("aria-expanded", String(opening));
        if (opening) row.querySelector("input")?.focus();
        return;
      }
      if (event.target.closest("[data-plaza-image-link-add]")) {
        addImageLink();
        return;
      }
      if (event.target.closest("[data-plaza-sidebar-toggle]")) {
        plazaSidebarCollapsed = !plazaSidebarCollapsed;
        plazaSidebarUserSet = true;
        try { localStorage.setItem("antivergil-plaza-sidebar-collapsed", String(plazaSidebarCollapsed)); } catch {}
        applyPlazaSidebarState();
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
        // After folding a long post back up, bring its top into view if it scrolled away.
        if (!expandedBodies.has(id)) {
          const card = host.querySelector(`[data-post-id="${CSS.escape(id)}"]`);
          if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: "start", behavior: "smooth" });
          card?.querySelector(".plaza-post-copy.is-clamped")?.focus({ preventScroll: true });
        }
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
      const newsRefresh = event.target.closest("[data-plaza-news-refresh]");
      if (newsRefresh) {
        loadNews(true);
        return;
      }
      if (event.target.closest("[data-plaza-news-sources-toggle]")) {
        newsSourcesOpen = !newsSourcesOpen;
        render();
        requestAnimationFrame(renderSourcesPop);
        return;
      }
      const newsChannelButton = event.target.closest("[data-plaza-news-channel]");
      if (newsChannelButton) {
        const nextChannel = newsChannelButton.dataset.plazaNewsChannel || "all";
        if (nextChannel !== newsChannel) newsSourcesOpen = false;
        newsChannel = nextChannel;
        newsSource = "all";
        render();
        host.querySelector(".plaza-feed")?.scrollTo?.({ top: 0 });
        return;
      }
      const newsSourceButton = event.target.closest("[data-plaza-news-source]");
      if (newsSourceButton) {
        newsSource = newsSourceButton.dataset.plazaNewsSource || "all";
        render();
        return;
      }
      const newsDiscuss = event.target.closest("[data-plaza-news-discuss]");
      if (newsDiscuss) {
        discussNews(newsDiscuss.dataset.plazaNewsDiscuss);
        return;
      }
      const scope = event.target.closest("[data-plaza-scope]");
      if (scope) {
        // Clicking News while in News goes back to all news.
        if (scope.dataset.plazaScope === "news" && isNewsScope()) newsChannel = "all";
        activeScope = scope.dataset.plazaScope || "all";
        newsSource = "all";
        if (isNewsScope()) loadNews();
        if (activeTopic !== "all") openTopic("all");
        render();
        host.querySelector(".plaza-feed")?.scrollTo?.({ top: 0 });
        return;
      }
      const categoryOption = event.target.closest("[data-plaza-category]");
      if (categoryOption) {
        composeCategory = categoryOption.dataset.plazaCategory;
        renderComposeCategory();
        showComposeMessage("");
        return;
      }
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
        if (action === "best" && comment) setBestAnswer(comment);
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
    host.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const fade = event.target.closest?.(".plaza-post-copy.is-clamped[data-plaza-expand-body]");
      if (!fade || event.target !== fade) return;
      event.preventDefault();
      fade.click();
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
          if (!composeCategory) throw new Error("Choose a category.");
          const finalTags = [composeCategory, ...composeTags.filter((tag) => !isCategoryKey(tag))].slice(0, maxTags);
          const data = new FormData(createForm);
          const wasEditing = Boolean(editingPostId);
          const result = await call({
            action: wasEditing ? "post-update" : "post-create",
            ...(wasEditing ? { postId: editingPostId } : {}),
            tags: [...finalTags],
            title: data.get("title"),
            body: data.get("body"),
            course: composeCourses[0] || null,
            courses: composeCourses,
          });
          if (previewMode) {
            if (wasEditing) {
              const existing = previewPosts.find((post) => String(post.id) === String(editingPostId));
              if (existing) Object.assign(existing, {
                tags: [...finalTags],
                topic: finalTags[0],
                title: String(data.get("title")).trim(),
                body: String(data.get("body")).trim(),
                course: composeCourses[0] || null,
                courses: [...composeCourses],
                updatedAt: new Date().toISOString(),
              });
            } else {
              previewPosts.unshift({
                id: `preview-${Date.now()}`, tags: [...finalTags], topic: finalTags[0], title: String(data.get("title")).trim(),
                body: String(data.get("body")).trim(), score: 1, myVote: 1, commentCount: 0,
                createdAt: new Date().toISOString(), code: "preview", name: user?.name || "Preview Student",
                points: 0, avatarUrl: String(user?.avatarUrl || ""), course: composeCourses[0] || null,
                courses: [...composeCourses], canDelete: true, canEdit: true,
              });
            }
          }
          editingPostId = null;
          composeCategory = "";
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
      loadNews();
      scheduleNewsPolling();
      loadPlazaNotifications();
      if (location.hash === "#create") requestAnimationFrame(openCreate);
    },
    setTopic(topic) {
      activeTopic = cleanTag(topic) || "all";
      if (host.dataset.ready === "true") render();
    },
    async focusPost(id) {
      const key = String(id || "").match(/(?:preview-)?\d{1,19}/)?.[0] || "";
      if (!key) return false;
      if (location.hash !== `#post-${key}`) history.replaceState(history.state, "", `${location.pathname}${location.search}#post-${key}`);
      // Still loading: load() focuses the post from the hash when it finishes.
      if (!loaded) return true;
      if (!posts.some((post) => String(post.id) === key)) await load(true);
      if (!posts.some((post) => String(post.id) === key)) {
        showToast("That discussion is no longer on Plaza.", true);
        return false;
      }
      focusSharedPost();
      return true;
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

  // The orb's tantrum on News (pull it until it's angry and let go): the stories glitch and stay
  // glitched while it sulks. Headlines, summaries and source lines churn into random glyphs, the
  // photos flip to negative and the cards jitter. Soothing the orb (resting the pointer on it), leaving
  // News, or a minute and a half passing decodes every line back, left to right, and returns the photos.
  // Returns false when News isn't on screen, so the orb can fall back to its ordinary grumble.
  const GLITCH_GLYPHS = "▓▒░█#%&@$*!?<>/\|=+~^01ΣΔΞΨЖЯ§¤¥ß∑∂≠≈";
  const GLITCH_SELECTOR = ".plaza-news-card h2 a, .plaza-news-meta, .plaza-news-hero-slide :is(h2 a, .plaza-news-hero-summary, .plaza-news-hero-meta)";
  const glitch = { on: false, list: null, timer: 0, safety: 0, texts: new Map() };
  const glitchJunk = (ch) => (/\s/.test(ch) ? ch : GLITCH_GLYPHS[Math.floor(Math.random() * GLITCH_GLYPHS.length)]);
  const glitchList = () => document.querySelector("#community-plaza-root:not([hidden]) .plaza-posts.is-news");
  const glitchChurn = () => {
    const list = glitchList();
    // News was left (or re-rendered away): end the tantrum quietly.
    if (!list) { window.AntivergilNewsRestore(); return; }
    if (list !== glitch.list) { glitch.list = list; glitch.texts.clear(); list.classList.add("is-orb-glitch"); }
    // Cards rendered since (scrolling, a refresh) glitch too.
    for (const el of list.querySelectorAll(GLITCH_SELECTOR)) {
      if (!glitch.texts.has(el)) glitch.texts.set(el, el.textContent);
    }
    for (const [el, text] of glitch.texts) {
      if (!el.isConnected) { glitch.texts.delete(el); continue; }
      el.textContent = [...text].map(glitchJunk).join("");
    }
    glitch.timer = setTimeout(glitchChurn, matchMedia("(prefers-reduced-motion: reduce)").matches ? 500 : 90);
  };
  window.AntivergilNewsGlitch = () => {
    const list = glitchList();
    if (!list || glitch.on || !list.querySelector(GLITCH_SELECTOR)) return false;
    glitch.on = true;
    glitch.list = null;
    glitchChurn();
    glitch.safety = setTimeout(() => window.AntivergilNewsRestore(), 90000);
    return true;
  };
  window.AntivergilNewsRestore = () => {
    if (!glitch.on) return false;
    glitch.on = false;
    clearTimeout(glitch.timer);
    clearTimeout(glitch.safety);
    const entries = [...glitch.texts].filter(([el]) => el.isConnected);
    const list = glitch.list;
    glitch.texts = new Map();
    glitch.list = null;
    list?.classList.remove("is-orb-glitch");
    const DECODE = 1100;
    const started = performance.now();
    const decode = () => {
      const t = Math.min(1, (performance.now() - started) / DECODE);
      for (const [el, text] of entries) {
        const keep = Math.floor(t * text.length);
        el.textContent = t >= 1 ? text : text.slice(0, keep) + [...text.slice(keep)].map(glitchJunk).join("");
      }
      if (t < 1) setTimeout(decode, 50);
    };
    decode();
    document.dispatchEvent(new CustomEvent("antivergil-board-restored"));
    return true;
  };
})();
