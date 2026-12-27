// Command palette: Ctrl+K (⌘K on a Mac) opens one search box for courses, views and actions.
// Anything that matches nothing can go to the AI assistant as a question.
(() => {
  if (window.AntivergilPalette) return;

  const ICONS = {
    course: '<svg viewBox="0 0 16 16"><path d="M3 3.5h7.5a2 2 0 0 1 2 2V13H5a2 2 0 0 1-2-2z"/><path d="M3 11a2 2 0 0 1 2-2h7.5"/></svg>',
    view: '<svg viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg>',
    action: '<svg viewBox="0 0 16 16"><path d="M9 2 4 9h4l-1 5 5-7H8z"/></svg>',
    ask: '<svg viewBox="0 0 16 16"><path d="M8 2.5 9.3 6.7 13.5 8 9.3 9.3 8 13.5 6.7 9.3 2.5 8 6.7 6.7z"/></svg>',
    search: '<svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>',
  };
  const VIEW_WORDS = {
    plaza: "home news posts feed",
    browse: "board courses catalog search classes",
    analysis: "lab enrollment seats data stats",
    calendar: "calendar schedule week timetable",
    scholar: "scholar papers research globe",
  };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const squash = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  let root = null;
  let input = null;
  let list = null;
  let items = [];
  let active = 0;
  let lastFocus = null;

  const signedIn = () => { try { return Boolean(authUser); } catch { return false; } };
  const appState = () => { try { return state; } catch { return null; } };

  function goToView(id) {
    if (typeof switchView === "function") switchView(id);
  }

  function viewItems() {
    let nav = [];
    try { nav = currentNav(); } catch { nav = []; }
    return nav
      .filter(([id]) => id !== "community" && (!["plaza", "analysis"].includes(id) || signedIn()))
      .map(([id, label]) => ({
        kind: "view", title: `Go to ${label}`, sub: "", words: `${label} ${VIEW_WORDS[id] || ""}`,
        run: () => goToView(id),
      }));
  }

  function actionItems() {
    const dark = document.documentElement.dataset.theme === "dark";
    const list = [
      { title: "Jump to today", sub: "Calendar", words: "today now calendar week", run: () => { goToView("calendar"); document.querySelector("#cal-today")?.click(); } },
      { title: "Export calendar", sub: "Download an .ics file for Google, Apple or Outlook", words: "export ics download calendar google apple outlook", run: () => { goToView("calendar"); document.querySelector("#ics-export")?.click(); } },
      { title: "Share or import a schedule code", sub: "Calendar", words: "share import code schedule friend", run: () => { goToView("calendar"); document.querySelector("#calendar-share-code")?.click(); } },
      { title: "Browse the syllabus library", sub: "Grading, exams and workload from shared syllabi", words: "syllabus syllabi library grading exams workload", run: () => { location.href = "/syllabi/"; } },
      { title: "Open the guide", sub: "How every part of Antivergil works", words: "guide help how faq docs", run: () => { location.href = "/guide/"; } },
    ];
    if (window.AntivergilTheme) {
      list.push({ title: dark ? "Use light mode" : "Use dark mode", sub: "Appearance", words: "dark light mode theme appearance night", run: () => window.AntivergilTheme.toggle() });
    }
    if (window.AntivergilAI) {
      list.push({ title: "Open the assistant", sub: "Ask about courses, your schedule or anything else", words: "ai assistant chat ask help", run: () => window.AntivergilAI.open({ focus: true, pin: true }) });
    }
    return list.map((item) => ({ kind: "action", ...item }));
  }

  function courseItems(query) {
    const s = appState();
    const rows = s?.courses || [];
    const q = query.trim().toLowerCase();
    const qs = squash(q);
    if (qs.length < 2 || !rows.length) return [];
    const words = q.split(/\s+/).filter(Boolean);
    const pieces = qs.match(/[a-z]+|\d+/g) || [];
    const best = new Map();
    for (const row of rows) {
      const code = squash(row.code);
      const title = String(row.title || "").toLowerCase();
      const instructor = String(row.instructor || "").toLowerCase();
      let score = 0;
      if (code.startsWith(qs)) score = 6;
      else if (code.includes(qs)) score = 4;
      // "coms 4701" or "coms4701" finds COMS W4701: letters and digits match as separate pieces.
      else if (pieces.length > 1 && code.startsWith(pieces[0]) && pieces.every((piece) => code.includes(piece))) score = 5;
      else if (words.every((word) => title.includes(word))) score = words.some((word) => title.startsWith(word) || title.includes(` ${word}`)) ? 3 : 2;
      else if (q.length >= 3 && words.every((word) => instructor.includes(word))) score = 1;
      if (!score) continue;
      const key = code;
      const seen = best.get(key);
      if (!seen || score > seen.score) best.set(key, { row, score });
    }
    return [...best.values()]
      .sort((a, b) => b.score - a.score || String(a.row.code).localeCompare(String(b.row.code)))
      .slice(0, 6)
      .map(({ row, score }) => ({ ...courseItem(row), score }));
  }

  function courseItem(row) {
    const s = appState();
    const scheduled = (s?.schedule || []).some((item) => squash(item.code) === squash(row.code));
    const title = typeof titleCaseLabel === "function" ? titleCaseLabel(row.title) : row.title;
    const when = typeof formatMeeting === "function" ? formatMeeting(row) : "";
    return {
      kind: "course",
      title: row.code,
      sub: [title, when, row.instructor].filter(Boolean).join(" · "),
      badge: scheduled ? "In schedule" : "",
      run: () => { if (typeof openCourse === "function") openCourse(row.code); },
      alt: () => { if (typeof addSectionsToSchedule === "function") addSectionsToSchedule(row.code); },
    };
  }

  // Courses opened anywhere on the site, newest first, shown when the field is empty.
  const RECENT_KEY = "antivergil-recent-courses";
  const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]").filter((code) => typeof code === "string"); } catch { return []; } };
  function rememberCourse(code) {
    const clean = String(code || "").trim();
    if (!clean) return;
    const next = [clean, ...readRecent().filter((item) => squash(item) !== squash(clean))].slice(0, 5);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
  }
  function recentItems() {
    const rows = appState()?.courses || [];
    return readRecent()
      .map((code) => rows.find((row) => squash(row.code) === squash(code)))
      .filter(Boolean)
      .map(courseItem);
  }
  // openCourse is app.js's global; wrap it once so every way of opening a course is remembered.
  if (typeof window.openCourse === "function" && !window.openCourse.__remembered) {
    const original = window.openCourse;
    const wrapped = function (code, ...rest) { rememberCourse(code); return original.call(this, code, ...rest); };
    wrapped.__remembered = true;
    window.openCourse = wrapped;
  }

  function matches(item, query) {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const hay = `${item.title} ${item.sub || ""} ${item.words || ""}`.toLowerCase();
    return q.split(/\s+/).every((word) => hay.includes(word));
  }

  function build(query) {
    const courses = courseItems(query);
    const views = viewItems().filter((item) => matches(item, query));
    const actions = actionItems().filter((item) => matches(item, query));
    const groups = [];
    if (!query.trim()) {
      const recent = recentItems();
      if (recent.length) groups.push(["Recent courses", recent]);
    }
    // A code match ("4701", "coms") leads with courses; a word that names a page or action ("cal", "export") leads with those.
    const codeMatch = courses.some((item) => item.score >= 4);
    if (courses.length && codeMatch) groups.push(["Courses", courses]);
    if (views.length) groups.push(["Go to", views]);
    if (actions.length) groups.push(["Actions", actions]);
    if (courses.length && !codeMatch) groups.push(["Courses", courses]);
    const text = query.trim();
    if (text && window.AntivergilAI) {
      groups.push(["Assistant", [{
        kind: "ask", title: `Ask AI “${text.length > 60 ? `${text.slice(0, 60)}…` : text}”`, sub: "Uses the AI on this computer",
        run: () => { window.AntivergilAI.open({ focus: true, pin: true }); setTimeout(() => window.AntivergilAI.ask(text), 120); },
      }]]);
    }
    return groups;
  }

  function render() {
    const groups = build(input.value);
    items = groups.flatMap(([, group]) => group);
    active = Math.min(active, Math.max(0, items.length - 1));
    let index = 0;
    list.innerHTML = groups.length ? groups.map(([label, group]) => `
      <div class="cmdk-group" role="presentation">
        <div class="cmdk-group-label" role="presentation">${esc(label)}</div>
        ${group.map((item) => {
          const i = index++;
          return `<div class="cmdk-item is-${item.kind}${i === active ? " is-active" : ""}" role="option" id="cmdk-item-${i}" aria-selected="${i === active}" data-cmdk-index="${i}">
            <span class="cmdk-icon" aria-hidden="true">${ICONS[item.kind] || ICONS.action}</span>
            <span class="cmdk-text"><b>${esc(item.title)}</b>${item.sub ? `<small>${esc(item.sub)}</small>` : ""}</span>
            ${item.badge ? `<span class="cmdk-badge">${esc(item.badge)}</span>` : ""}
            ${item.alt ? '<button type="button" class="cmdk-add" data-cmdk-add tabindex="-1">Add</button>' : ""}
          </div>`;
        }).join("")}
      </div>`).join("") : '<p class="cmdk-empty">Nothing matches. Try a course code like COMS 4701.</p>';
    input.setAttribute("aria-activedescendant", items.length ? `cmdk-item-${active}` : "");
  }

  function setActive(next) {
    if (!items.length) return;
    active = (next + items.length) % items.length;
    list.querySelectorAll(".cmdk-item").forEach((node) => {
      const on = Number(node.dataset.cmdkIndex) === active;
      node.classList.toggle("is-active", on);
      node.setAttribute("aria-selected", String(on));
      if (on) node.scrollIntoView({ block: "nearest" });
    });
    input.setAttribute("aria-activedescendant", `cmdk-item-${active}`);
  }

  function runItem(index, useAlt = false) {
    const item = items[index];
    if (!item) return;
    close();
    if (useAlt && item.alt) item.alt();
    else item.run();
  }

  function ensure() {
    if (root) return;
    root = document.createElement("div");
    root.className = "cmdk-backdrop";
    root.hidden = true;
    root.innerHTML = `
      <div class="cmdk" role="dialog" aria-modal="true" aria-label="Command palette">
        <label class="cmdk-search">
          <span class="cmdk-icon" aria-hidden="true">${ICONS.search}</span>
          <input type="text" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Search courses, pages and actions, or ask AI" />
        </label>
        <div class="cmdk-list" id="cmdk-list" role="listbox"></div>
        <footer class="cmdk-foot"><span>Open <kbd>↵</kbd></span><span>Add to schedule <kbd>⇧↵</kbd></span><span>Close <kbd>esc</kbd></span></footer>
      </div>`;
    document.body.append(root);
    input = root.querySelector("input");
    list = root.querySelector(".cmdk-list");
    input.addEventListener("input", () => { active = 0; render(); });
    input.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") { event.preventDefault(); setActive(active + 1); }
      else if (event.key === "ArrowUp") { event.preventDefault(); setActive(active - 1); }
      else if (event.key === "Enter") { event.preventDefault(); runItem(active, event.shiftKey); }
      else if (event.key === "Escape") { event.preventDefault(); close(); }
      // The palette is modal: Tab stays in the field instead of wandering into the page behind.
      else if (event.key === "Tab") event.preventDefault();
    });
    // Clicks on the sheet that are not on a row hand focus back to the field.
    root.querySelector(".cmdk").addEventListener("pointerup", () => { if (!root.hidden) input.focus({ preventScroll: true }); });
    root.addEventListener("pointerdown", (event) => { if (event.target === root) close(); });
    list.addEventListener("pointermove", (event) => {
      const node = event.target.closest(".cmdk-item");
      if (node && Number(node.dataset.cmdkIndex) !== active) setActive(Number(node.dataset.cmdkIndex));
    });
    list.addEventListener("click", (event) => {
      const node = event.target.closest(".cmdk-item");
      if (!node) return;
      runItem(Number(node.dataset.cmdkIndex), Boolean(event.target.closest("[data-cmdk-add]")));
    });
  }

  function open(query = "") {
    ensure();
    lastFocus = document.activeElement;
    root.hidden = false;
    document.documentElement.classList.add("cmdk-open");
    input.value = query;
    active = 0;
    render();
    requestAnimationFrame(() => { input.focus(); input.select(); });
  }

  function close() {
    if (!root || root.hidden) return;
    root.hidden = true;
    document.documentElement.classList.remove("cmdk-open");
    if (lastFocus instanceof HTMLElement && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
  }

  document.addEventListener("keydown", (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== "k") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (root && !root.hidden) close();
    else open();
  }, true);

  // A visible hint, so the shortcut can be found without reading the guide.
  const addHint = () => {
    const host = document.querySelector(".topbar-search");
    if (!host || host.querySelector(".cmdk-hint")) return;
    const hint = document.createElement("button");
    hint.type = "button";
    hint.className = "cmdk-hint";
    hint.textContent = isMac ? "⌘K" : "Ctrl K";
    hint.title = "Search courses, pages and actions";
    hint.setAttribute("aria-label", "Open the command palette");
    hint.addEventListener("click", () => open());
    host.append(hint);
    // A squeezed search box (the AI column takes room) keeps its "Search" text and drops the hint.
    // Its placeholder shortens to "Search" there; the page's own wording ("Search posts"…) comes back with the room.
    const field = host.querySelector("input");
    const fit = () => {
      const tight = host.getBoundingClientRect().width < 160;
      host.classList.toggle("is-tight", tight);
      if (!field) return;
      const shown = field.getAttribute("placeholder") || "";
      if (tight && shown !== "Search") {
        field.dataset.fullPlaceholder = shown;
        field.setAttribute("placeholder", "Search");
      } else if (!tight && field.dataset.fullPlaceholder != null) {
        field.setAttribute("placeholder", field.dataset.fullPlaceholder);
        delete field.dataset.fullPlaceholder;
      }
    };
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(host);
    // Pages change the placeholder as you move between them; keep the short one while squeezed.
    if (field) new MutationObserver(() => { if (host.classList.contains("is-tight") && field.getAttribute("placeholder") !== "Search") fit(); })
      .observe(field, { attributes: true, attributeFilter: ["placeholder"] });
    fit();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addHint, { once: true });
  else addHint();

  window.AntivergilPalette = { open, close, shortcut: isMac ? "⌘K" : "Ctrl+K" };
})();
