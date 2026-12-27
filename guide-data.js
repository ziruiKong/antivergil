/* Content for the Antivergil Guide (/guide/). Rendered by guide.js.
   Inline markup: **bold**, `code`, [[Key]], [text](/url). Block types: string, {h3}, {steps}, {list}, {tip}, {note}, {table}, {faq}. */
window.ANTIVERGIL_GUIDE = {
  title: "Guide",
  subtitle: "Every Antivergil feature, explained in detail: what it does, how to use it, and the small things worth knowing.",
  footer: "Antivergil · Columbia course planner · Spring 2027",
  updated: "Dec 2026",
  categories: ["Basics", "Discover", "Analyze", "Plan & schedule", "Community", "AI", "Research", "Account & points", "Outside the app"],
  items: [
    // ───────────────────────── Basics
    {
      slug: "getting-started", title: "Getting started", mark: "Go", cats: ["Basics"], route: "/", access: "Free", featured: false,
      open: "/browse/", openLabel: "Antivergil",
      summary: "How the site is laid out, where the data comes from, and what needs an account.",
      lede: "Antivergil reads Columbia's Directory of Classes every hour and turns it into course tickets you can search, file, chart, plan and walk between. This page is the map of the whole thing.",
      sections: [
        { h: "The top bar", body: [
          "Every page shares one liquid-glass top bar. From left to right:",
          { list: [
            "**Back / Forward** arrows that follow your history inside the app.",
            "The **term pill** (“Switch term”). Every page reads the term you pick here.",
            "The **points chip** (“— pts”). It shows your balance and opens [Add points](/guide/?r=points-atm). While the AI panel is open it turns into a usage ring.",
            "The navigation: **Plaza, Board, Community, Lab, Calendar, Scholar**. Plaza always comes first.",
            "The **search bar**. It searches courses on most pages and the page itself on Plaza, Lab, Scholar and Calendar ([details](/guide/?r=search)).",
            "The **Inbox bell** and the **account icon**."
          ] },
          "Scrolling down tucks the navigation row away so the page gets more room; scrolling up brings it back."
        ] },
        { h: "Where the data comes from", body: [
          "Course data comes from Columbia's public Directory of Classes and is refreshed every hour for the current term. The history goes back to Fall 2015.",
          { table: [
            ["Figure", "Value"],
            ["Section records", "107,630 since Fall 2015"],
            ["Terms of history", "24"],
            ["Sections open for Spring 2027", "3,179"],
            ["Subjects synced every hour", "66"],
            ["Enrollment curves", "From Fall 2020 on"]
          ] },
          "A small chip in the bottom-right corner tells you how fresh the data is: **Synced** with a date, **Checking now…**, **Sync pending**, or **As of** a date for past terms. When a newer sync lands while you are on the page, it offers **New data — refresh**.",
          { note: "Catalog exports can lag behind Vergil. For registration itself, Vergil is always the source of truth." }
        ] },
        { h: "What needs an account", body: [
          { table: [
            ["Open to everyone", "Needs sign-in"],
            ["Board, Search, Calendar, Map, Scholar reading, Plan", "Plaza, Messages, the Lab, Rankings, History, instructor and department pages, Profile, Points"],
            ["Course tickets", "Full course details (signed out, a lock asks you to “Sign in to unlock course details”)"]
          ] },
          "Signed in, the site opens on Plaza. Signed out, it opens on the Board. Any course you opened while signed out reopens after you log in.",
          "To create an account, see [Sign in and onboarding](/guide/?r=sign-in)."
        ] },
        { h: "Screens and devices", body: [
          "Antivergil is built for a computer screen. Phones see a page asking them to come back on a computer. Tablets whose short side is 600px or more get the full site.",
          { tip: "Press [[Ctrl]] + [[K]] (or [[⌘]] + [[K]]) anywhere to open the AI assistant. It can navigate the site for you." }
        ] }
      ],
      related: ["search", "sign-in", "keyboard-shortcuts"]
    },
    {
      slug: "keyboard-shortcuts", title: "Keyboard shortcuts", mark: "⌘K", cats: ["Basics"], route: "Everywhere", access: "Free",
      summary: "Every shortcut on the site, page by page.",
      lede: "Most of Antivergil works from the keyboard. Here is every shortcut in one place.",
      sections: [
        { h: "Anywhere", body: [ { table: [
          ["Keys", "What it does"],
          ["[[Ctrl]]/[[⌘]] + [[K]]", "Open the AI assistant"],
          ["[[Esc]]", "Close the AI panel, a dialog, the inbox or a drawer"],
          ["[[↑]] [[↓]] [[Enter]]", "Move through search suggestions and pick one"],
          ["[[/]] in the AI composer", "Open the orb's command menu"]
        ] } ] },
        { h: "Lab and course detail", body: [ { table: [
          ["Keys", "What it does"],
          ["[[/]]", "Focus the Lab search box"],
          ["[[Esc]]", "Clear the Lab search, or close the details sheet on narrow screens"],
          ["[[←]] [[→]]", "Switch folder tabs in a course detail"]
        ] } ] },
        { h: "Calendar", body: [ { table: [
          ["Keys", "What it does"],
          ["[[N]]", "Create an event"],
          ["[[T]]", "Jump to today"],
          ["[[←]] [[→]]", "Previous or next day, week or month"]
        ] } ] },
        { h: "Plan whiteboard", body: [ { table: [
          ["Keys", "What it does"],
          ["[[/]]", "Open the add-block palette"],
          ["[[S]] / [[T]]", "Add a sticky / add text"],
          ["[[Ctrl]] + [[C]] [[X]] [[V]] [[D]]", "Copy, cut, paste, duplicate"],
          ["[[Ctrl]] + [[A]]", "Select everything"],
          ["[[Ctrl]] + [[Z]]", "Undo ([[Shift]] + [[Z]] or [[Y]] to redo)"],
          ["[[Ctrl]] + [[G]]", "Group the selection into a section"],
          ["[[Ctrl]] + [[Shift]] + [[L]]", "Lock or unlock"],
          ["[[Delete]] / [[Backspace]]", "Delete the selection"],
          ["[[Enter]]", "Edit a bare block"],
          ["[[F]]", "Fit the board to the screen"],
          ["[[+]] / [[−]]", "Zoom in and out"],
          ["Hold [[Alt]] while dragging", "Move without snapping"]
        ] } ] },
        { h: "Year in review", body: [ { table: [
          ["Keys", "What it does"],
          ["[[←]] [[→]] [[Space]]", "Previous / next slide"],
          ["[[Esc]]", "Close the slides"]
        ] } ] }
      ],
      related: ["getting-started", "plan-whiteboard", "calendar"]
    },

    // ───────────────────────── Discover
    {
      slug: "board-tickets", title: "Reading a course ticket", cats: ["Discover"], route: "/board/", access: "Free", featured: true,
      img: "assets/features/browse-board.jpg?v=3", open: "/board/", openLabel: "the Board",
      summary: "Every section is a paper ticket pinned to the Board. Here is what each part tells you.",
      lede: "The Board shows one paper ticket per section: seats, days, instructor and credits at a glance. Learn to read one and you can scan a whole department in seconds.",
      sections: [
        { h: "Anatomy of a ticket", body: [
          { table: [
            ["Part", "What it shows"],
            ["Title and code", "Course title, then the code and a **Section NNN** chip"],
            ["Instructor pill", "Opens the instructor's dossier. **+N** means more instructors. **†** means the section is listed as Staff/TBA and the previous instructor is shown instead."],
            ["Chips", "CULPA rating, term, section type (LEC, SEM, LAB, REC…) and credits"],
            ["Day strip", "M T W R F S S, with the meeting days lit"],
            ["Time chip", "Meeting time. Click it to add the section to your schedule."],
            ["Seats bar", "Seats filled, colored low (under 40%), mid (under 80%) or high"],
            ["Counter", "Enrolled / capacity"],
            ["Drop chip", "**↓N%** or **↑N%**: the change from the opening peak to the drop deadline. **Ended** for finished terms."],
            ["+ menu", "**Add to schedule**"]
          ] },
          "Click anywhere else on the ticket to open the full [course detail](/guide/?r=course-detail)."
        ] },
        { h: "Shortcuts on the ticket", body: [
          { list: [
            "Click a lit day to filter the Board to that day. A toast confirms it, for example “Filtered by Monday”.",
            "Click the time chip to add the section to your calendar without opening anything.",
            "Press and hold a ticket, then drag it into the [course validator](/guide/?r=course-validator).",
            "Drag a ticket onto the AI orb to have the assistant analyze the course."
          ] },
          { tip: "Tickets sway a little when your pointer brushes past them. They are just paper on pins." }
        ] },
        { h: "Paging", body: [
          "The Board shows 24 tickets per page. The numbered pager has a **…** box: type a page number and press [[Enter]] to jump straight there."
        ] },
        { h: "First-visit tour", body: [
          "The first time you open the Board, a short tour walks through a ticket: **One section, one ticket**, **Course & section**, **Who and what**, **When it meets**, **Seats & saving** and **Or feed the validator**. Use **Skip intro** to leave it, or **Replay** to see it again.",
          "To bring every page tour back, go to Profile → Settings → **Show page tips again**."
        ] }
      ],
      related: ["board-filters", "course-validator", "course-detail"]
    },
    {
      slug: "board-filters", title: "Filtering and sorting the Board", mark: "Fi", cats: ["Discover"], route: "/board/", access: "Free",
      open: "/board/", openLabel: "the Board",
      summary: "Narrow 3,000+ sections down by department, level, day, mode and campus.",
      sections: [
        { h: "Open the Filters panel", body: [
          { steps: [
            "Click **Filters** in the top bar. A badge shows how many filters are on.",
            "The panel shows a live count: **N sections · N open seats**.",
            "Pick a department from the list, or type in **Find a department**. The top 8 departments by size are listed first.",
            "Choose chips for Sort, Level, Day, Mode and Campus. The Board updates as you click.",
            "Click **Clear filters** to start over, or **×** to close the panel."
          ] },
          "From any other page, the Filters button takes you to the Board first."
        ] },
        { h: "Every option", body: [
          { table: [
            ["Group", "Options"],
            ["Sort", "Default (**For you** once you have a profile), Course title, Credits (high → low), CULPA (high → low)"],
            ["Level", "All levels, 1000 level (intro) … 5000+ level (graduate)"],
            ["Day", "Any day, Monday … Sunday"],
            ["Mode", "In-Person, Hybrid, Online"],
            ["Campus", "The campuses in the current term"]
          ] }
        ] },
        { h: "Your stage filters the Board too", body: [
          "If your profile says Undergraduate or Graduate, the Board only shows courses in that range. Opening one outside it shows “This course is outside your current undergraduate/graduate course range.” Change your stage in [Profile](/guide/?r=profile-settings).",
          { note: "When nothing matches you'll see “No matching courses — Try removing a filter or two.” with a **Clear filters** button." }
        ] }
      ],
      related: ["board-tickets", "search"]
    },
    {
      slug: "search", title: "Search and the top bar", mark: "⌕", cats: ["Discover", "Basics"], route: "/search/?q=", access: "Free",
      open: "/search/?q=machine%20learning", openLabel: "Search",
      summary: "Three suggestion columns, natural-language queries, and a search bar that adapts to each page.",
      lede: "Start typing and matches arrive in three columns: courses, departments and instructors. Longer questions are parsed into filters, and on some pages the bar searches the page itself.",
      sections: [
        { h: "Suggestions as you type", body: [
          { table: [
            ["Column", "Shows", "Picking one"],
            ["Courses", "Up to 8", "Opens the course detail"],
            ["Departments", "Up to 6", "Searches within that department"],
            ["Instructors", "Up to 8", "Opens the instructor's dossier"]
          ] },
          "The last row, **View combined results for “…”**, runs a full search when you press [[Enter]]. If nothing matches locally, you can **Use Antivergil AI to interpret** the query instead.",
          "Use [[↑]] [[↓]] to move, [[Enter]] to pick, [[Esc]] to close. Chinese input (IME) works as expected."
        ] },
        { h: "Ask in plain words", body: [
          "Queries of three or more words, Chinese text, or words like *recommend*, *easy*, *best*, *morning* or *online* are parsed into filters. Antivergil understands:",
          { list: [
            "Days: “Tuesday Thursday”, “MW”.",
            "Times: start before or after a time; morning, noon, afternoon, evening.",
            "Mode: online or in-person.",
            "“No prerequisite” and “open seats”.",
            "Best or lowest-rated instructor."
          ] },
          "Results are diversified so one course does not crowd out the rest, up to 18.",
          { tip: "Try “easy 3-credit online electives in the morning”." }
        ] },
        { h: "The results page", body: [
          "Results open at `/search/?q=…`, with the count and any department or instructor filter in the heading, and a **Load more** button. A three- or four-digit course number that is not offered this term shows matches from past catalogs."
        ] },
        { h: "Page search modes", body: [
          "On four pages the bar searches the page instead of the catalog. The placeholder tells you which mode you are in:",
          { table: [
            ["Page", "Placeholder", "Searches"],
            ["Plaza", "Search posts", "Discussions"],
            ["Lab", "Search courses or instructors", "The current Lab table"],
            ["Scholar", "Search Scholar", "Fields, tools and papers"],
            ["Calendar", "Search events", "Your events"]
          ] },
          "In these modes course suggestions and the Filters button step aside, and [[Enter]] / [[Esc]] act on the page."
        ] }
      ],
      related: ["board-filters", "course-detail", "ai-assistant"]
    },
    {
      slug: "course-detail", title: "The course detail", mark: "Cd", cats: ["Discover"], route: "/course/<code>/", access: "Sign-in",
      summary: "Overview, enrollment history, requirements, every section, reviews and shared materials, in one folder.",
      lede: "Click any ticket and the course opens as a folder with tabs. Each course also has a permanent link, `/course/<code>/?term=&section=`, that you can share.",
      sections: [
        { h: "The folder tabs", body: [
          { table: [
            ["Tab", "Inside"],
            ["Overview", "Description, facts, enrollment, requirements, all sections"],
            ["Materials", "Shared PDFs from other students"],
            ["Reviews", "Anonymous reviews with optional stars, plus CULPA and RateMyProfessors"],
            ["Resources", "Curated study material, for courses that have it"]
          ] },
          "Switch tabs with [[←]] and [[→]]. The header always shows **CODE · Section N**, the title, a department link and **Add to schedule**."
        ] },
        { h: "Overview, top to bottom", body: [
          { list: [
            "**About**: the catalog description.",
            "**Facts**: Academic term, Credits, Format, Meets, Location, Instructor. The location opens the [campus map](/guide/?r=campus-map).",
            "**Open Vergil ↗** to register, and **Follow by email**: you get an email the moment seats reopen. It reads **Email alerts on** while active.",
            "**Enrollment**: enrolled, capacity, open seats, a % full meter, the enrollment curve and a comparison with past terms.",
            "**Requirements**: Prerequisites, School access (Open To), Major / program restrictions (limited to, excluded, priority, enrollment level) and Approvals required.",
            "**Leads into research**: links into related [Scholar](/guide/?r=scholar-explore) fields.",
            "**All sections**: a table of every section with instructor, days, time, location and enrollment, each with its own Vergil link."
          ] },
          { note: "Requirements come from catalog exports, which can lag behind Vergil." }
        ] },
        { h: "Signed out", body: [
          "The ticket still opens, but the folder is locked with **Sign in to unlock course details** and **Continue with Google**. After you sign in, the same course reopens."
        ] },
        { h: "Course tour", body: [
          "The first time, a 14-step tour walks through every part of the folder, from **Everything about one course** to **Make it yours**."
        ] }
      ],
      related: ["course-reviews-materials", "board-tickets", "instructors-rankings"]
    },
    {
      slug: "course-reviews-materials", title: "Reviews and shared materials", mark: "Rv", cats: ["Discover", "Community"], route: "Course detail", access: "Sign-in",
      summary: "Write anonymous reviews, share course PDFs and earn the point that unlocks downloads.",
      sections: [
        { h: "Write a review", body: [
          { steps: [
            "Open a course and go to the **Reviews** tab.",
            "Click **Write a review**.",
            "Optionally pick 1–5 stars, or **None**.",
            "Write up to 1,000 characters and click **Post comment**."
          ] },
          "Reviews are anonymous. You can take yours down at any time with **Remove review**. Under **Elsewhere** you'll find CULPA reviews and a **Search RateMyProfessors** link."
        ] },
        { h: "Share a PDF", body: [
          { steps: [
            "Open the **Materials** tab.",
            "Enter a **Display title** and **Choose PDF** (syllabi up to 3 MB, other files up to 1 MB).",
            "Click **Upload**. The file is checked against the [community guidelines](/guidelines/) before it goes up."
          ] },
          "Each upload earns **+1 point**. Deleting the file on the same day reverses that point."
        ] },
        { h: "Downloading", body: [
          "Downloads need at least 1 usable point. If you have none, you'll see “Earn at least 1 point by uploading a course PDF to unlock downloads.” Posting on [Plaza](/guide/?r=plaza-posts) also earns points.",
          { faq: [
            ["Can people see who wrote a review?", "No. Reviews are shown without your name."],
            ["What files can I share?", "PDFs only: a syllabus can be up to 3 MB, other course files up to 1 MB. Everything must follow the community guidelines. (Files you attach in the AI chat are different: up to 10 MB, read once and never stored.)"]
          ] }
        ] }
      ],
      related: ["course-detail", "points-atm", "plaza-posts"]
    },
    {
      slug: "instructors-rankings", title: "Instructors, departments and rankings", mark: "Ix", cats: ["Discover", "Analyze"], route: "/instructor/ · /rankings/", access: "Sign-in",
      open: "/rankings/", openLabel: "Rankings",
      summary: "Teaching dossiers with a six-axis radar, department dossiers, and leaderboards.",
      sections: [
        { h: "Instructor dossier", body: [
          "Click any instructor pill to open `/instructor/?name=…`. The dossier shows a radar chart with six axes and the courses they teach most often.",
          { table: [
            ["Axis", "Read it as"],
            ["Demand", "How quickly their sections fill"],
            ["Retention", "How few students drop after the start"],
            ["Experience", "How many terms they have taught"],
            ["Breadth", "How many different courses"],
            ["Class size", "Typical enrollment"],
            ["Reviews", "Rating from student reviews"]
          ] }
        ] },
        { h: "Department dossier", body: [
          "The department link in a course header opens `/department/?code=…`: a summary of the department and its course tickets."
        ] },
        { h: "Rankings", body: [
          "`/rankings/` has three boards: **Course leaderboard**, **Instructor leaderboard** and **Faculty index**. Switch between Score, Drop (lowest drop) and Reviews, or sort by most enrolled.",
          { note: "Ranked using reported enrollment and post-start drop history. A high rank is a signal, not a verdict." }
        ] }
      ],
      related: ["course-detail", "lab-deep-dives"]
    },
    {
      slug: "history", title: "Historical terms and archives", mark: "15", cats: ["Discover", "Analyze"], route: "/history/", access: "Sign-in",
      open: "/history/", openLabel: "History",
      summary: "Load any term back to 2015, with raw JSON and CSV for your own analysis.",
      sections: [
        { h: "Load a past term", body: [
          { steps: [
            "Open `/history/` (Historical terms & materials).",
            "Pick a term and click **Load term**. Big terms take a moment (about 10 MB).",
            "Click **Load enrollment** for its enrollment snapshots.",
            "Use the raw **JSON** or **CSV** links to download the data."
          ] },
          "The archive includes GSAS, IEOR and Business School material from 2015 to 2027. To fetch a term that is not listed yet, type it in **Add a term**, for example `2028-Fall`, and click **Add & load**."
        ] },
        { h: "Past terms everywhere else", body: [
          "The term pill in the top bar switches the Board, Lab and Calendar to any past term. Their freshness chip then reads **As of** a date instead of **Synced**."
        ] }
      ],
      related: ["lab-overview", "getting-started"]
    },

    // ───────────────────────── Analyze
    {
      slug: "lab-overview", title: "The Lab at a glance", cats: ["Analyze"], route: "/lab/", access: "Sign-in · free", featured: true,
      img: "assets/features/lab.jpg?v=3", open: "/lab/", openLabel: "the Lab",
      summary: "Registration read like a market: seats taken, adds and drops, and what is about to fill.",
      lede: "The Lab is built from hourly enrollment snapshots. Its overview answers three questions at once: how full is the term, what moved today, and what is about to fill. Every view is free; you only need to be signed in.",
      sections: [
        { h: "The overview tiles", body: [
          { table: [
            ["Tile", "Meaning"],
            ["Enrolled", "Students enrolled, out of all seats"],
            ["Seats filled", "Share of seats taken, and how many are open"],
            ["Full sections", "Sections at capacity"],
            ["Nearly full", "Sections at 90% or more"]
          ] }
        ] },
        { h: "Adds vs drops", body: [
          "The main chart shows **Added** and **Dropped** bars for each day, with a line for total **Enrolled**. Beside it, **Biggest moves today** and **Closest to full** list the sections to watch, and link through to [Fill speed](/guide/?r=fill-speed-forecast)."
        ] },
        { h: "The toolbar", body: [
          { list: [
            "**Tabs**: Overview, Courses, Fill speed, Heatmap, Times & buildings, Drop-off factors, Instructors, Trends, Distributions, Bottlenecks. Each has its own link, such as `/lab/fill-speed/`.",
            "**Department filter**: narrows every tab to one department.",
            "**Rank by**: the Drop-off or Enrollment presets.",
            "**Search** (press [[/]]): filters the current table. [[Esc]] clears it.",
            "**Export**: downloads the current table as CSV."
          ] }
        ] },
        { h: "Every view", body: [
          { table: [
            ["Tab", "Answers", "Guide"],
            ["Courses", "How is each section's enrollment moving?", "[Courses](/guide/?r=lab-courses)"],
            ["Fill speed", "What will fill, and when?", "[Fill speed & forecast](/guide/?r=fill-speed-forecast)"],
            ["Heatmap", "Which days do adds and drops land on?", "[Heatmap](/guide/?r=heatmap-times)"],
            ["Times & buildings", "When and where is campus busiest?", "[Heatmap](/guide/?r=heatmap-times)"],
            ["Drop-off factors", "What goes with students dropping?", "[Deep dives](/guide/?r=lab-deep-dives)"],
            ["Instructors", "How do instructors' sections fill and hold?", "[Deep dives](/guide/?r=lab-deep-dives)"],
            ["Trends", "Which departments are growing?", "[Deep dives](/guide/?r=lab-deep-dives)"],
            ["Distributions", "How are fill and class size spread?", "[Deep dives](/guide/?r=lab-deep-dives)"],
            ["Bottlenecks", "Which prerequisites block the most?", "[Deep dives](/guide/?r=lab-deep-dives)"]
          ] }
        ] }
      ],
      related: ["lab-courses", "fill-speed-forecast", "heatmap-times"]
    },
    {
      slug: "lab-courses", title: "Lab: Courses and drop-off", mark: "↓%", cats: ["Analyze"], route: "/lab/courses/", access: "Sign-in · free",
      open: "/lab/courses/", openLabel: "Lab Courses",
      summary: "Each section's trend, peak and drop-off, sortable and exportable.",
      sections: [
        { h: "The table", body: [
          "Columns: **Course §section**, a **Trend** sparkline, **Latest**, **Peak** and **Change**. Click a header to sort; click again to flip the direction.",
          "Drop-off is grouped into bands: **≥25% drop**, **12–24%**, **4–11%**, **Stable / increasing** and **Ended / module**."
        ] },
        { h: "The detail panel", body: [
          "Select a row to see its enrollment trend, a seats meter and a drop-off breakdown:",
          { table: [
            ["Checkpoint", "Meaning"],
            ["First day", "Enrollment when classes started"],
            ["Week 1 / Week 2", "Enrollment a week and two weeks in"],
            ["Peak", "Highest enrollment"],
            ["Latest", "Most recent snapshot"],
            ["Net", "Change from peak to latest"]
          ] },
          "It also shows the latest snapshot time and the drop deadline, and links to **Open course page**."
        ] },
        { h: "Export to CSV", body: [
          "**Export** downloads the table with these columns: Course, Section, Department, Title, Instructor, Enrolled, Capacity, Peak, Latest, Drop-off %, Latest snapshot."
        ] }
      ],
      related: ["lab-overview", "fill-speed-forecast"]
    },
    {
      slug: "fill-speed-forecast", title: "Fill speed and the enrollment forecast", cats: ["Analyze"], route: "/lab/fill-speed/", access: "Sign-in · free", featured: true,
      img: "assets/features/lab-fill.jpg?v=3", open: "/lab/fill-speed/", openLabel: "Fill speed",
      summary: "A machine-learning forecast of where each section will land, with honest ranges and a backtest.",
      lede: "Fill speed tells you how fast sections fill and where they are likely to end up. The forecast is trained on past terms' daily enrollment curves, and it shows how well it did on terms it never saw.",
      sections: [
        { h: "The forecast chart", body: [
          "At the top, **Enrollment forecast** shows the whole term, or one department if you filter. The key reads **So far** (what has happened), **Forecast** with **50%** and **80%** ranges, and last term for comparison.",
          "Below it, **Forecast vs. what happened** is a backtest: forecasts for past terms plotted against the real outcome on a log scale, with the R²."
        ] },
        { h: "The table", body: [
          { table: [
            ["Column", "Meaning"],
            ["Filled now", "Seats taken today"],
            ["Usually fills", "When this course has filled in past terms"],
            ["Pace", "How fast it is filling compared with that"],
            ["Forecast", "Where it is likely to end up"]
          ] },
          "Status labels: **Full**, **Did not fill**, **No history**, **Rarely fills**, **Stalled**, **Unlikely to fill**, and **No seat limit** (capacity under 5)."
        ] },
        { h: "A section's forecast", body: [
          "Select a section to see its **Model forecast**: 80% ranges for enrollment when **Classes start** and at the **Drop deadline**, and the chance (N%) that it is full at the drop deadline."
        ] },
        { h: "How the model works", body: [
          { list: [
            "Gradient-boosted trees learn from every past term's day-by-day curve: capacity, how full the section is now, days to the start and past fill patterns.",
            "Split-conformal ranges: the 80% band is wide enough to contain the real outcome about 80% of the time on held-out terms.",
            "Fill chances are calibrated, so “70%” means it happened about 7 times in 10 historically."
          ] },
          { note: "A forecast, not a guarantee. Waitlists, new sections and policy changes can move things the model cannot see." },
          { tip: "Ask the AI “Explain the enrollment forecast” for a walk-through of any section." }
        ] }
      ],
      related: ["lab-overview", "lab-courses", "ai-assistant"]
    },
    {
      slug: "heatmap-times", title: "Heatmap, times and buildings", cats: ["Analyze"], route: "/lab/heatmap/ · /lab/time-slots/", access: "Sign-in · free",
      img: "assets/features/lab-heatmap.jpg?v=3", open: "/lab/heatmap/", openLabel: "the Heatmap",
      summary: "Which days adds and drops land on, and when and where campus is busiest, down to the building.",
      sections: [
        { h: "Heatmap", body: [
          "A grid of days against departments. Choose what to measure and how to scale it:",
          { table: [
            ["Control", "Options"],
            ["Measure", "Adds, Drops, Net"],
            ["Scale", "Count, or Per 100 enrolled (fair between big and small departments)"]
          ] }
        ] },
        { h: "Times & buildings", body: [
          "A grid of weekdays against start hours. Measure **Seats filled**, **Sections full**, **Drop-off** or **Sections** to see which time slots are crowded.",
          "Below it is a model of campus:",
          { list: [
            "**Area**: Morningside & Barnard, or Manhattanville.",
            "**Measure**: Peak hour, Students, Seats, Seats filled, or **In class at…** a chosen time.",
            "**Turn** rotates the model. Pick a weekday, drag the time slider, or press play to **Play through the week**.",
            "A building table lists each building's peak hour, students and seats filled."
          ] },
          "The old link `/lab/campus/` opens this tab."
        ] }
      ],
      related: ["lab-overview", "campus-map"]
    },
    {
      slug: "lab-deep-dives", title: "Lab deep dives", mark: "R²", cats: ["Analyze"], route: "/lab/drop-off/ …", access: "Sign-in · free",
      open: "/lab/drop-off/", openLabel: "the Lab",
      summary: "Drop-off factors, instructors, trends, distributions, bottlenecks and the development index.",
      sections: [
        { h: "Drop-off factors", body: [
          "Which traits go with students dropping a course. The view shows **Average drop-off**, the **Strongest link**, **Variation explained** and a **By term** breakdown.",
          "Traits compared: start time, meetings per week, course level, credits, class size, section type, CULPA rating and instructor.",
          { note: "Related, not causes. An 8:40am class may lose students for reasons that have nothing to do with the hour." }
        ] },
        { h: "Instructors", body: [
          "One row per instructor: **Enrolled by term**, courses, seats filled, **Fills by** (how early their sections fill) and drop-off. Every column sorts."
        ] },
        { h: "Trends", body: [
          "Department growth over time. Measure courses, sections, new courses or seats, and order by **Fastest growing**, **Largest** or **A–Z**. Tick **Show 2015–2020 archive** for the long view."
        ] },
        { h: "Distributions", body: [
          "How seats filled or class size are spread, grouped by department, level or start time."
        ] },
        { h: "Bottlenecks", body: [
          "Courses that many others require, and how early they fill: **Needed by**, **Filled before** and a **Bottleneck score**, with a prerequisite network you can explore."
        ] },
        { h: "Development index", body: [
          "A long-run chart comparing QMSS, Statistics and Economics on **Overall**, **Course supply**, **Faculty bandwidth**, **Core rigor** and **Course friction**. Values are on a relative logit scale; hollow points mean that year has partial history."
        ] }
      ],
      related: ["lab-overview", "instructors-rankings"]
    },

    // ───────────────────────── Plan & schedule
    {
      slug: "course-validator", title: "The course validator", cats: ["Plan & schedule"], route: "/board/", access: "Free", featured: true,
      img: "assets/features/validator.jpg?v=3", open: "/board/", openLabel: "the Board",
      summary: "Tear a ticket off the board and feed it in. It files the section and counts your credits.",
      lede: "The validator is a machine on the side of the Board. Feed it a ticket and it files that section into your schedule and adds its credits to the display.",
      sections: [
        { h: "Feed a ticket", body: [
          { steps: [
            "On the Board or in search results, press and hold a ticket for a moment, or start dragging it. (This needs a mouse.)",
            "The validator slides out and the Board moves aside.",
            "Drop the ticket into the slot. The rollers pull it in and read it.",
            "**Accepted**: a chime, and the section is filed into your schedule. **Returned**: a buzz, and the ticket is pushed back out, for example when “This section is already in your schedule.”"
          ] }
        ] },
        { h: "What the panel shows", body: [
          { table: [
            ["Part", "Meaning"],
            ["COURSE VALIDATOR", "The term's schedule it files into"],
            ["Status line", "Reading, accepted or returned"],
            ["CREDITS COLLECTED", "Total credits, on a seven-segment display"],
            ["ENROLLED COURSES", "How many sections you have filed"],
            ["Tray", "The last three tickets you fed in"]
          ] }
        ] },
        { h: "Good to know", body: [
          { list: [
            "Signed in, your schedule is saved to your profile. Otherwise it lasts for this session (“Added for this session”).",
            "The validator does not check clashes or credit limits. The [Calendar](/guide/?r=calendar) flags clashes, and a Check block in [Plan](/guide/?r=plan-whiteboard) enforces limits.",
            "Dropping the ticket on the AI orb instead asks the assistant to analyze the course."
          ] }
        ] }
      ],
      related: ["board-tickets", "calendar", "orb"]
    },
    {
      slug: "plan-whiteboard", title: "The Plan whiteboard", cats: ["Plan & schedule"], route: "/plan/", access: "Free · sync with sign-in",
      img: "assets/features/plan.jpg?v=3", open: "/plan/", openLabel: "Plan",
      summary: "Build a term out of blocks and wires: pull from the catalog, filter, rank and check.",
      lede: "Plan is a whiteboard that knows the catalog. Each block does one job, wires carry courses between them, and the whole graph re-runs every time you change something.",
      sections: [
        { h: "Build your first plan", body: [
          { steps: [
            "Open `/plan/` and click **Learn** → **Templates** → **Plan my term**. Or press [[/]] to add blocks yourself.",
            "Start with a **Catalog** block: pick departments, a level, or text that the title or instructor must contain.",
            "Wire it into a **Filter** block: open seats, fill %, credits, start and end times, days a week.",
            "Add a **Rank** block and **Keep the top** few.",
            "Collect the result in a **Semester** block, then add a **Check**: credit limits, **No time clashes**, **Nothing before** a time, **Days on campus at most**.",
            "Finish with **Export**: **Add to Calendar**, **Copy list** or CSV."
          ] },
          "Drag from one block's edge to another to wire them. Loops are refused."
        ] },
        { h: "Every block", body: [
          { table: [
            ["Block", "What it does"],
            ["Ask", "Turns a sentence into filters, using the AI (free daily messages, then points) or rules"],
            ["Catalog", "Courses by department, text and level"],
            ["Course", "One specific course"],
            ["Filter", "Rules on seats, fill, credits, times, level and days"],
            ["Rank", "Most open seats, least full, most enrolled, earliest or latest start, most credits"],
            ["One per course", "Keeps the best section of each course"],
            ["Combine", "Union, both, or A without B"],
            ["Fits around", "Keeps sections with enough free minutes between classes"],
            ["Similar", "Finds similar courses, from any, the same or another department"],
            ["Substitute", "Swaps full or clashing courses for alternatives"],
            ["My calendar", "What is already in your Calendar"],
            ["Me", "Your profile's topics, as suggestions"],
            ["Semester", "Collects courses into one schedule"],
            ["Check", "Credits, clashes, earliest start and days on campus"],
            ["Build schedules", "Tries every clash-free combination within credits, times, days off and open seats"],
            ["Roadmap", "Every term to graduation"],
            ["Stats", "Summary numbers for whatever is wired in"],
            ["Export", "Add to Calendar, copy, CSV"],
            ["Note, Sticky, Text", "Notes beside the logic; stickies come in colors, text in S/M/L/Huge"]
          ] }
        ] },
        { h: "Templates", body: [
          { table: [
            ["Group", "Templates"],
            ["Build", "Plan my term, Fill my electives, Around my calendar, Full-time term"],
            ["Time", "Light week, Morning person, Evenings only"],
            ["Seats", "Seat hunter, Small seminars"],
            ["Explore", "Compare two options, Explore a topic"],
            ["Alternatives", "Find similar courses, Plan B for full classes"]
          ] }
        ] },
        { h: "Saving and sync", body: [
          "Plans save on this device as you work. Sign in and they sync to your account, so the same plans open in every browser. The label reads **Synced to your account** or **Saved on this device**. If two browsers edit at once, the last edit wins.",
          "Limits: 80 plans per account, 240 KB each.",
          { tip: "Plan is not in the main navigation right now; open it at `/plan/`. Every shortcut is in [Keyboard shortcuts](/guide/?r=keyboard-shortcuts)." }
        ] }
      ],
      related: ["calendar", "keyboard-shortcuts", "degree-planner"]
    },
    {
      slug: "calendar", title: "Calendar", cats: ["Plan & schedule"], route: "/calendar/", access: "Free", featured: true,
      img: "assets/features/calendar.jpg?v=3", open: "/calendar/", openLabel: "Calendar",
      summary: "Your week before you commit to it: classes, clashes, events, reminders.",
      lede: "Everything you file lands on a weekly calendar. Clashes are flagged the moment two sections overlap, and you can add your own events around your classes.",
      sections: [
        { h: "Views and navigation", body: [
          "Switch between **Day**, **Week**, **Month**, **Agenda** and **Map** (which opens the [campus map](/guide/?r=campus-map)). The toolbar has **Today**, arrows, a **24h** toggle and a sidebar toggle.",
          "Keys: [[N]] new event, [[T]] today, [[←]] [[→]] previous or next period."
        ] },
        { h: "The sidebar", body: [
          { list: [
            "A mini calendar for jumping to any date.",
            "**Export** (.ics) and **Share**.",
            "**My calendars**: Courses, Study sessions, Tasks, Personal, US holidays, Academic calendar and Google Calendar. Toggle each on or off.",
            "A week overview with your **Busiest** and **Most free** days."
          ] },
          "Event search lives in the top bar on this page (“Search events”)."
        ] },
        { h: "Create an event", body: [
          { steps: [
            "Press [[N]] or click **Create event**.",
            "Fill in Title, Date, Start and End, or tick **All-day event**. Add a Location and Notes.",
            "Pick **Repeat**: does not repeat, every day, every week or every 2 weeks, and when it **Ends on**.",
            "Choose a **Reminder** and save."
          ] },
          "Drag your own events to move them, or drag the bottom edge to change the end time. When you edit a repeating event you choose **Only this event** or **All events in the series**."
        ] },
        { h: "Clashes", body: [
          "When two sections overlap, a banner at the top of the calendar names them. Click a class to **Open course** or **Remove from calendar**."
        ] },
        { h: "Reminders", body: [
          "Each event can remind you at start time, 5, 10, 15 or 30 minutes before, 1 hour or 1 day before. **Class reminder** applies one setting to every class.",
          "Click **Allow desktop alerts** for system notifications. Without them, reminders appear inside the page while it is open."
        ] }
      ],
      related: ["calendar-sync", "course-validator", "campus-map"]
    },
    {
      slug: "calendar-sync", title: "Google Calendar, .ics and sharing", mark: "↻", cats: ["Plan & schedule"], route: "/calendar/", access: "Free · Google account for sync",
      open: "/calendar/", openLabel: "Calendar",
      summary: "Send your classes to Google Calendar, export everything, or swap schedules with a code.",
      sections: [
        { h: "Connect Google Calendar", body: [
          { steps: [
            "In the Calendar sidebar, click **Connect Google Calendar** and approve access in Google's window.",
            "Each class is added as a weekly event for the whole term.",
            "From then on, adding, changing or removing a class updates Google Calendar automatically."
          ] },
          "Use **Open in Google Calendar** to check it, or **Disconnect** to stop syncing."
        ] },
        { h: "Export an .ics file", body: [
          "**Export** downloads an .ics file with your courses and personal events. It imports into Apple Calendar, Outlook or any other calendar app."
        ] },
        { h: "Share courses with a code", body: [
          { steps: [
            "Click **Share** to open **Share courses**.",
            "**Copy code** and send **Your course code** to a friend.",
            "They paste it in **Import a course code** and click **Import**."
          ] },
          "Only course sections are shared, never your personal events. You can also send a schedule card in [Messages](/guide/?r=messages-inbox)."
        ] }
      ],
      related: ["calendar", "messages-inbox"]
    },
    {
      slug: "campus-map", title: "Campus map and walking routes", cats: ["Plan & schedule"], route: "/map/", access: "Free", featured: true,
      img: "assets/features/map.jpg?v=3", open: "/map/", openLabel: "the Map",
      summary: "A hand-built 3D model of Morningside, your classes by building, and the walk between them.",
      sections: [
        { h: "What you see", body: [
          "A hand-drawn 3D model of Morningside with its landmarks: Alma Mater, Low Library, Butler, the statues and the 116th St subway entrance. Click a building to focus it. Any location link in a course opens the map on that building."
        ] },
        { h: "Field notes", body: [
          "The **Field notes** rail lists your scheduled courses by building, with **Find a building** search. Collapse it with **›**."
        ] },
        { h: "Walking routes", body: [
          { steps: [
            "Pick a weekday in **Route day**.",
            "The **Walking route** summary links your classes in order and draws the walk.",
            "Back-to-back classes in one building show **Same building**; a day with one class says there is no walk to plan."
          ] }
        ] },
        { h: "Share your location", body: [
          "**Locate me** shows where you are, and only works near Morningside. **Share with friends** shares it live with accepted friends until you click **Stop sharing**."
        ] }
      ],
      related: ["calendar", "heatmap-times", "messages-inbox"]
    },
    {
      slug: "degree-planner", title: "Degree planner and receipts", mark: "Dg", cats: ["Plan & schedule"], route: "/planner/", access: "Free",
      open: "/planner/", openLabel: "the Planner",
      summary: "Degree progress, a semester plan, prerequisite graphs and a printable plan receipt.",
      sections: [
        { h: "What's inside", body: [
          { table: [
            ["Panel", "Use it to"],
            ["Degree progress", "See requirements met against a plan template, for example IEOR (sample)"],
            ["Semester plan", "Lay courses out term by term"],
            ["Prerequisite graph", "Type a course code and click **Generate graph** to see what leads into it"],
            ["Print receipt", "Print your plan as a thermal-style COURSE PLAN RECEIPT"]
          ] },
          "For grades and GPA, see [Academic record](/guide/?r=academic-record). For a term-to-graduation view inside Plan, use its **Roadmap** block."
        ] }
      ],
      related: ["plan-whiteboard", "academic-record"]
    },

    // ───────────────────────── Community
    {
      slug: "plaza-posts", title: "Plaza discussions", mark: "Pz", cats: ["Community"], route: "/plaza/", access: "Sign-in", featured: false,
      open: "/plaza/", openLabel: "Plaza",
      summary: "Ask about courses, registration and campus life; attach courses, files and tags.",
      lede: "Plaza is the campus discussion board. Questions can carry the courses they are about, so answers stay connected to the catalog.",
      sections: [
        { h: "Find your way around", body: [
          { list: [
            "Sidebar: **All posts**, **News**, the categories, **My courses** (courses from your plan, each tagged with its department color) and **Site**. Hide it with **Hide sidebar**.",
            "Sort: **Latest**, **Popular** or **Unanswered** (questions with no replies yet).",
            "Search: the top bar reads “Search posts” on Plaza."
          ] },
          { table: [
            ["Category", "For"],
            ["Course Q&A", "Workload, exams, professors"],
            ["Registration help", "Waitlists, overrides, choosing courses"],
            ["Resources", "Notes, syllabi, study guides"],
            ["Campus life", "Events, study groups, everything else"],
            ["Site & feedback", "Updates, bugs, suggestions"]
          ] }
        ] },
        { h: "Start a discussion", body: [
          { steps: [
            "Click **+** (New post) in the sidebar or the round button at the bottom right.",
            "Pick a category, then add up to 4 more **#** tags.",
            "Attach up to 2 courses by code, name or professor.",
            "Write a title (3–140 characters) and the body (up to 6,000; a counter shows how much is left).",
            "Optionally insert an **Image link** or **Upload file**: images up to 1 MB, PDFs up to 2 MB (PNG, JPEG, WebP, GIF, PDF).",
            "Click **Publish**."
          ] },
          "The body supports light formatting: `**bold**`, `*italic*`, backtick code, links, images and lists. Clear questions get better answers."
        ] },
        { h: "Replies, votes and the post menu", body: [
          "Vote posts up or down. Reply inline with **Write a reply…** (up to 2,500 characters). The post menu has Edit, Delete, Copy link, Share, Quote and Copy; deleting a discussion cannot be undone. Attached courses open their course detail.",
          "The **Plaza updates** bell lists replies, new posts and votes on your threads, with **Mark all as read**."
        ] },
        { h: "Points", body: [
          "Each post or reply earns **+1 point**, up to 5 a day. Points unlock material downloads. All posts follow the [community guidelines](/guidelines/); your full activity is at `/posts/`."
        ] }
      ],
      related: ["plaza-news", "messages-inbox", "points-atm"]
    },
    {
      slug: "plaza-news", title: "Plaza News", mark: "Nw", cats: ["Community"], route: "/plaza/ → News", access: "Sign-in",
      open: "/plaza/", openLabel: "Plaza",
      summary: "21 news channels from 75 sources, with a top-stories carousel and one-click discussion.",
      sections: [
        { h: "Channels and sources", body: [
          "Open **News** in the Plaza sidebar. Channels: Columbia, New York, World, 中文, Politics, Opinion, Tech, Science, Space, Climate, Research, Education, Health, Food, Business, Money, Culture, Film, Games, Travel and Sports, drawing on 75 sources.",
          "Each channel has **Choose sources** to narrow it to the outlets you trust (or **All sources**). **Reload news** fetches the latest."
        ] },
        { h: "Reading and discussing", body: [
          { list: [
            "**Top stories** is a carousel; use Next and Previous.",
            "**Discuss in Plaza** opens a Campus life post tagged #news, with the story already cited.",
            "Drag a news card onto the AI orb to get an analysis of it."
          ] },
          "The channels you open most also shape your [daily brief](/guide/?r=daily-brief-wrapped)."
        ] }
      ],
      related: ["plaza-posts", "daily-brief-wrapped", "orb"]
    },
    {
      slug: "messages-inbox", title: "Messages, friends and the Inbox", mark: "@", cats: ["Community"], route: "/community/", access: "Sign-in",
      open: "/community/", openLabel: "Messages",
      summary: "Friend codes, group chats, shared schedules, and one bell for every update.",
      sections: [
        { h: "Add a friend", body: [
          { steps: [
            "Find your friend code in your Profile (**Copy friend code**) and share it.",
            "To add someone, type their code into **Search conversations or enter a friend code** and press [[Enter]].",
            "They **Accept** or **Decline** under **Friend requests**. You can **Cancel** a request you sent."
          ] }
        ] },
        { h: "Chats and groups", body: [
          { list: [
            "**Create a group chat** with a name and at least 2 accepted friends. @mention members. **Leave group** or **Delete group** at any time.",
            "Attach a **File or photo**: images, PDFs, documents, spreadsheets, presentations or text.",
            "**Share schedule** sends a card your friend can add with one click (“Added to my calendar”).",
            "Messages show Sending and Delivered. **ANTIVERGIL Official** posts announcements."
          ] }
        ] },
        { h: "The Inbox", body: [
          "The bell in the top bar opens the Inbox with two tabs: **Updates** (Plaza activity) and **Messages**. A pinned note, “A note about Antivergil”, sits at the top; drag it to spin it. In December a **Your 2026 in review** pin appears there. Press [[Esc]] or click outside to close it."
        ] }
      ],
      related: ["plaza-posts", "calendar-sync", "daily-brief-wrapped"]
    },

    // ───────────────────────── AI
    {
      slug: "ai-assistant", title: "The AI assistant", mark: "AI", cats: ["AI"], route: "Side panel · Ctrl+K", access: "Uses the AI on your computer",
      summary: "Search courses, read your record, plan schedules, use Plaza and the live web, from one side panel.",
      lede: "Antivergil AI lives in a side panel on every page. It can search courses, read your saved grades and GPA, plan schedules and calendar events, use Plaza, research the live web, navigate the site and change its theme.",
      sections: [
        { h: "Open it", body: [
          "Click the orb at the edge of the screen, or press [[Ctrl]]/[[⌘]] + [[K]]. [[Esc]] closes it. Turn on **Open AI on start** in Profile settings to have it open every time."
        ] },
        { h: "Ask well", body: [
          "The intro greets you by the time of day and rotates five suggested prompts every 6 seconds, chosen for the page you are on. For example:",
          { list: [
            "“Find 3-credit electives that meet Tue/Thu”",
            "“Explain the enrollment forecast”",
            "“Find a free 2-hour block this week”"
          ] },
          "You can attach text, code or images (PNG, JPG, WebP, GIF). They go only to the AI on your computer. DeepSeek reads text only; use Claude or Codex for images."
        ] },
        { h: "What answers look like", body: [
          "Pick **Visual** or **Efficient** in settings. Visual answers include charts, tables and course cards right in the chat. Anything that changes your data, such as adding courses or events, asks you to confirm first. When site data is not enough, it researches the live web and cites sources."
        ] },
        { h: "Chats and the menu", body: [
          "The menu has **New chat**, **Chat history** (kept on this device), **Skills** and **AI on this computer**."
        ] },
        { h: "Which AI answers", body: [
          "The assistant uses the AI already on your computer and finds it by itself: **Claude** (Claude Code), **Codex**, or **DeepSeek** with a `DEEPSEEK_API_KEY`. Messages count toward your own plan with that AI and cost no points. Pick the AI and its model in the AI menu → **AI on this computer**.",
          { faq: [
            ["How do I connect it on antivergil.cc?", "Download the [local helper](/local-ai.mjs), run `node local-ai.mjs --install` once and allow access if the browser asks. After that it starts with your computer and Antivergil connects by itself. It needs Node.js 18 or newer."],
            ["Can it touch my files?", "No. The helper runs Claude and Codex without file, shell or plugin access, and answers only Antivergil pages on your own computer."],
            ["Can it register me for classes?", "No. It can add sections to your Antivergil schedule and calendar. Registration only happens in Vergil."],
            ["Can it change how the site looks?", "Yes. Ask for a theme: Original, Graphite library, Paper & ink, Moss or Cobalt, or describe your own colors. Ask it to reset to go back."]
          ] }
        ] }
      ],
      related: ["orb", "ai-own-key", "daily-brief-wrapped"]
    },
    {
      slug: "orb", title: "The orb", mark: "◉", cats: ["AI"], route: "Side panel", access: "Free",
      summary: "The AI's face: it watches, sulks, dances and eats course tickets.",
      sections: [
        { h: "Say hello", body: [
          "The orb at the top of the AI panel has moods. Its eyes follow your pointer; poke it or drag it around and it will complain. Drag it above the panel's toolbar and it floats on top, then settles back."
        ] },
        { h: "Feed it", body: [
          "Drag a Board ticket or a Plaza news card onto the orb. It gulps the card, which shows in the chat, and the AI analyzes it."
        ] },
        { h: "Commands", body: [
          "Type [[/]] in the composer to open **Orb commands**:",
          { table: [
            ["Command", "Effect"],
            ["/party /dance /love /kiss", "Celebrations"],
            ["/snow /rain /starry", "Weather in the panel"],
            ["/boom /shake /push /fight", "A bit of chaos"],
            ["/cool /nerd /smug /sus", "Faces"],
            ["/cry /sleep", "Moods"],
            ["/help", "The full list"]
          ] },
          { tip: "Push it too far and it sulks: the Board's tickets fall off and only bare pins remain until it cheers up." }
        ] }
      ],
      related: ["ai-assistant", "course-validator"]
    },
    {
      slug: "daily-brief-wrapped", title: "Daily brief and Year in review", mark: "☀", cats: ["AI", "Community"], route: "AI panel · Inbox", access: "Free",
      summary: "A short news brief once a day, and a slideshow of your year on Antivergil.",
      sections: [
        { h: "The daily brief", body: [
          "Once a day after 5am, a few seconds after the page loads, a **Morning**, **Afternoon** or **Evening brief** card arrives in the AI chat. It has five headlines from different outlets. The Plaza channels you open most come first, and yesterday's outlets are skipped so the mix stays fresh.",
          "Click **Read the brief** and the AI writes a visual summary."
        ] },
        { h: "Year in review", body: [
          "In December, open **Your 2026 in review** from the Inbox. The slides cover the days you visited, courses you opened, stories you read, questions you asked the AI, your most-used page and the cards you fed the orb.",
          { list: [
            "Slides advance every 6.5 seconds.",
            "[[←]] [[→]] [[Space]] to move, [[Esc]] to close. Click the left side of a slide to go back.",
            "**Watch again** at the end."
          ] },
          { note: "These numbers are counted in your browser only. They are never sent to Antivergil." }
        ] }
      ],
      related: ["plaza-news", "ai-assistant", "messages-inbox"]
    },
    {
      slug: "ai-own-key", title: "Local AI, Skills and the API", mark: "{ }", cats: ["AI"], route: "/skills/ · /api-docs/", access: "Uses the AI on your computer",
      open: "/skills/", openLabel: "Skills",
      summary: "How the AI on your computer is used, every tool the assistant can use, and the API docs.",
      sections: [
        { h: "The AI on your computer", body: [
          { table: [
            ["AI", "What it needs"],
            ["Claude", "Claude Code, installed and signed in"],
            ["Codex", "Codex, installed and signed in"],
            ["DeepSeek", "`DEEPSEEK_API_KEY` set on this computer"]
          ] },
          "Open the AI menu → **AI on this computer** to see what was found and pick one. Keys and sign-ins stay on your computer; the page never sees them."
        ] },
        { h: "Skills", body: [
          "`/skills/` is a searchable catalog of every tool the assistant can call, filtered by Courses, Lab, Academic, Schedule, Calendar, Plaza, Map, Interface and Web. Examples: `query_courses`, `get_course_details`, `read_academic_record`, `add_courses_to_schedule`, `read_enrollment_trend`, `forecast_enrollment`, `open_campus_map`, `set_theme`, `web_research`."
        ] },
        { h: "API docs", body: [
          "`/api-docs/` documents the assistant's lifecycle (Understand → Select tools → Verify), its 27 registered tools, and security."
        ] }
      ],
      related: ["ai-assistant", "points-atm"]
    },

    // ───────────────────────── Research
    {
      slug: "scholar-explore", title: "Scholar: Explore fields", mark: "Sc", cats: ["Research"], route: "/scholar/", access: "Free",
      open: "/scholar/", openLabel: "Scholar",
      summary: "Research stacks that map a field from concepts to tools, papers and this term's courses.",
      sections: [
        { h: "Research stacks", body: [
          "Pick an area from the globe or the **Areas** sidebar. Each field is mapped on four levels: concepts, tools, papers, and the courses offered this term that teach it. Switch between **Roadmap** and **Papers & books**.",
          "Topic papers come from OpenAlex. Journal quartiles are estimates. A link like `/scholar/stacks/?f=…` takes you straight to a field."
        ] },
        { h: "Resources and Saved", body: [
          { list: [
            "**Resources**: curated research tools such as Google Scholar, CLIO and Elicit.",
            "**Saved**: papers and fields you bookmarked, stored on this device.",
            "Recently viewed areas show in the sidebar. Clear them in Profile → **Clear Scholar history**."
          ] },
          "Also in Scholar: **Study methods**, **Tutorials** and **Guidelines**."
        ] }
      ],
      related: ["scholar-publish", "course-detail"]
    },
    {
      slug: "scholar-publish", title: "Scholar: Publish and the student archive", mark: "Pr", cats: ["Research"], route: "/scholar/archive/", access: "Read free · publish with sign-in",
      open: "/scholar/archive/", openLabel: "the archive",
      summary: "Post preprints, theses and course projects with a permanent link, and find the right journal.",
      sections: [
        { h: "Publish a paper", body: [
          { steps: [
            "Open **Publish** → **Student archive** → new submission (`/scholar/archive/new/`).",
            "Upload a PDF (up to 4 MB). Title, authors and abstract are read from it; check and fix them.",
            "Choose the kind: Preprint, Paper, Thesis, Working paper or Course project.",
            "Pick a licence: CC BY, CC BY-SA, CC BY-NC 4.0, CC0 or All rights reserved.",
            "Add the field, related courses, keywords and an AI-use disclosure, then publish."
          ] },
          "Your paper gets a permanent page at `/p/<id>`."
        ] },
        { h: "On the paper page", body: [
          { list: [
            "**Copy citation** and **Share**.",
            "**Post a new version** with a note on what changed. Earlier versions stay readable.",
            "**Withdraw** your paper, or **Report it** if it breaks the rules.",
            "Signed-in readers can click the PDF to pin a note, signed with their name."
          ] }
        ] },
        { h: "Journal finder", body: [
          "Search 200k+ journals by impact, h-index, open-access status and SJR quartile."
        ] }
      ],
      related: ["scholar-explore", "plaza-posts"]
    },

    // ───────────────────────── Account & points
    {
      slug: "sign-in", title: "Sign in and onboarding", mark: "Hi", cats: ["Account & points", "Basics"], route: "/login/", access: "Free",
      open: "/login/", openLabel: "Sign in",
      summary: "Google or a six-digit email code, then a short profile that shapes your recommendations.",
      sections: [
        { h: "Sign in", body: [
          { list: [
            "**Google sign in**, or",
            "**Continue with email**: enter your address and type the six-digit code you receive. **Resend code** if it does not arrive; **Switch account** to use another address."
          ] },
          "A short security check runs before the code is sent."
        ] },
        { h: "Set up your profile", body: [
          "New accounts answer a few questions: **What do you study?**, enrollment and expected graduation years, **What are you curious about?** and **What course rhythm fits you?** Your answers power the **For you** sort on the Board and the **Me** block in Plan.",
          "Then choose an avatar from the gallery, or build an illustrated one; **Surprise me** randomizes it and **Mirror** flips it."
        ] }
      ],
      related: ["profile-settings", "getting-started"]
    },
    {
      slug: "profile-settings", title: "Profile and settings", mark: "Me", cats: ["Account & points"], route: "/profile/", access: "Sign-in",
      open: "/profile/", openLabel: "your Profile",
      summary: "Your name, level, courses and activity, plus every setting in one place.",
      sections: [
        { h: "Your profile", body: [
          "Shows your name, avatar, stage (Undergraduate or Graduate), major, level badge and friend code, with panels for your courses, academic record, Plaza activity, ratings, activity, supporter status and campus friends.",
          "**Change display name** is available again after you earn 50 points.",
          { table: [
            ["Level", "Contribution points"],
            ["Newcomer", "0"],
            ["Contributor", "1"],
            ["Curator", "10"],
            ["Archivist", "25"],
            ["Luminary", "50"]
          ] }
        ] },
        { h: "Settings", body: [
          { table: [
            ["Section", "Settings"],
            ["General", "Term, AI answers (Visual / Efficient), Open AI on start, Typing sound on sign-in, Show page tips again, Clear Scholar history"],
            ["Notifications", "Browser notifications, Class reminders"],
            ["Privacy", "Remember preferences, Usage statistics"],
            ["Help", "Browser extension, Guidelines, Privacy, Contact, Devlog"]
          ] },
          "**Sign out** is at the bottom."
        ] }
      ],
      related: ["sign-in", "academic-record", "points-atm"]
    },
    {
      slug: "academic-record", title: "Academic record and GPA", mark: "4.0", cats: ["Account & points", "Plan & schedule"], route: "/academic/", access: "Sign-in",
      open: "/academic/", openLabel: "Academic record",
      summary: "Log your courses and grades; Antivergil computes your cumulative GPA.",
      sections: [
        { h: "Add courses", body: [
          { steps: [
            "Open `/academic/` and click **Add course**.",
            "Enter the course code, title, term, credits and grade.",
            "Your **Cumulative GPA** updates immediately."
          ] },
          "P, NP, W, AUD and IP grades are excluded from the GPA. The AI can read this record (with your permission) to plan around what you have already taken."
        ] }
      ],
      related: ["degree-planner", "profile-settings", "ai-assistant"]
    },
    {
      slug: "points-atm", title: "Points and the points kiosk", mark: "Pt", cats: ["Account & points"], route: "/points/add/", access: "Sign-in",
      open: "/points/add/", openLabel: "the kiosk",
      summary: "How you earn and spend points, and how the ATM-style kiosk tops them up.",
      sections: [
        { h: "Earning and spending", body: [
          { table: [
            ["Action", "Points"],
            ["Plaza post or reply", "+1 (up to 5 a day)"],
            ["Share a course PDF", "+1"],
            ["Download shared materials", "Needs at least 1 usable point"]
          ] },
          "`/points/` lists your **Permanent points** and **Membership points**, with the full history."
        ] },
        { h: "Top up at the kiosk", body: [
          { steps: [
            "Open `/points/add/`. **Insert card**: drag it into the slot, or **Tap card**.",
            "Choose **Add points** from the menu. The menu also has Member cards, Points history, Membership and Balance inquiry.",
            "**Select an amount** and confirm your top-up through secure Stripe checkout.",
            "Take the printed receipt, then **Please take your card**: drag it down and out."
          ] },
          { table: [
            ["Pack", "Points", "Price"],
            ["Quick", "50", "$1"],
            ["Starter", "300", "$5"],
            ["Plus", "800", "$10"],
            ["Supporter", "2,000 per month", "$20 / month, cancel anytime"]
          ] },
          "A 14-step tour explains the kiosk on your first visit."
        ] }
      ],
      related: ["member-cards", "ai-assistant", "course-reviews-materials"]
    },
    {
      slug: "member-cards", title: "Member cards and Supporter", mark: "◆", cats: ["Account & points"], route: "/membership/", access: "Sign-in",
      open: "/membership/", openLabel: "Membership",
      summary: "Classic, Platinum and Black cards, the Supporter plan and its free week.",
      sections: [
        { h: "The cards", body: [
          { table: [
            ["Card", "How to get it"],
            ["Classic", "Free for every account"],
            ["Platinum", "Yours for good once your own balance reaches 1,000 points, or buy it for 1,500 points"],
            ["Black", "While a Supporter membership is active, or buy it for 5,000 points"]
          ] },
          "In the kiosk, open **Member cards**, **Claim** a card you qualify for, then **Use this card**. Trial members cannot buy cards."
        ] },
        { h: "Supporter", body: [
          "Supporter costs $20 a month and adds 2,000 points every month plus the Black card. Every Lab view is free for everyone, so Supporter is about points, not access.",
          { h3: "The free week" },
          "Each account can try **7 days of Supporter** with 2,000 points once: click **Claim your free week**, then **Send activation link** and open the email."
        ] }
      ],
      related: ["points-atm", "profile-settings"]
    },

    // ───────────────────────── Outside the app
    {
      slug: "browser-extension", title: "The Vergil browser extension", mark: "Ex", cats: ["Outside the app"], route: "/extension/", access: "Free · Microsoft Edge",
      open: "/extension/", openLabel: "the extension page",
      summary: "Seats, trends and CULPA right inside Vergil, plus one-click adds to My Planner.",
      sections: [
        { h: "What it adds to Vergil", body: [
          { list: [
            "Next to each section on vergil.columbia.edu: seats filled, the 7-day change and the CULPA rating. Hover for the enrollment trend.",
            "Clash marks against both Vergil's My Planner and your Antivergil plan.",
            "A card that adds missing plan courses to My Planner by pressing Vergil's own **Add to Plan** button. It never registers you for anything.",
            "Side-panel search and a right-click **Search Antivergil for …** menu."
          ] }
        ] },
        { h: "Install and connect", body: [
          { steps: [
            "Open `/extension/` and click **Get it for Microsoft Edge**. (Chrome is coming soon.)",
            "In the extension, choose to connect your account. It shows a code.",
            "Confirm the code on the `/extension-link/` page that opens."
          ] }
        ] }
      ],
      related: ["calendar", "plan-whiteboard"]
    },
    {
      slug: "more-pages", title: "Guidelines, contact and other pages", mark: "↗", cats: ["Outside the app", "Basics"], route: "Various", access: "Free",
      summary: "The rest of the site: rules, privacy, the devlog and how to reach the team.",
      sections: [
        { h: "Pages", body: [
          { table: [
            ["Page", "What it is"],
            ["[/guidelines/](/guidelines/)", "Community rules for posts, reviews and files"],
            ["[/privacy/](/privacy/)", "The privacy policy"],
            ["[/contact/](/contact/)", "contact@antivergil.cc, the team and how to join"],
            ["[/devlog/](/devlog/)", "A log of every deployment"],
            ["[/about/](/about/)", "The story behind Antivergil"],
            ["[/posts/](/posts/)", "Your posts and replies"]
          ] }
        ] },
        { h: "Feedback", body: [
          "Found a bug or want a feature? Post in Plaza under **Site & feedback**, or write to contact@antivergil.cc."
        ] }
      ],
      related: ["getting-started", "plaza-posts"]
    }
  ]
};
