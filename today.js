/* Antivergil on a phone (/today/): today's classes and the walks between them, the week's calendar,
   seat alerts and Plaza. Reads only; the one thing it changes is whether this phone gets seat alerts.
   Uses schedule-cloud.js, seat-push.js, data/buildings.js and plan-insights.js. */
(() => {
  const insights = window.AntivergilPlanInsights;
  const cloud = window.AntivergilScheduleCloud;
  const seatPush = window.AntivergilSeatPush;
  const BUILDINGS = window.BUILDINGS || [];
  const SECTIONS_CACHE = "antivergil-today-sections";
  const DAY_MS = 86400000;
  const $ = (selector) => document.querySelector(selector);

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const normCode = (value) => String(value || "").trim().toUpperCase().replace(/\s+/g, " ");
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };
  const user = read("cu-auth-user", null);
  const signedIn = Boolean(user?.email && cloud?.enabled);

  const pad = (n) => String(n).padStart(2, "0");
  const keyOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const fromKey = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
  const todayKey = () => keyOf(new Date());
  const addDays = (key, days) => { const date = fromKey(key); date.setDate(date.getDate() + days); return keyOf(date); };
  const nowMinutes = () => { const now = new Date(); return now.getHours() * 60 + now.getMinutes(); };
  const dayLabel = (key, style = "long") => {
    const today = todayKey();
    if (key === today) return "Today";
    if (key === addDays(today, 1)) return "Tomorrow";
    return fromKey(key).toLocaleDateString("en-US", style === "long"
      ? { weekday: "long", month: "long", day: "numeric" }
      : { weekday: "short", month: "short", day: "numeric" });
  };
  const timeLabel = (minutes) => {
    if (!Number.isFinite(minutes)) return "";
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)}${h < 12 ? "am" : "pm"}`;
  };
  const termName = (term) => String(term || "").replace(/^(\d{4})-(\w+)$/, "$2 $1");
  const room = (location) => String(location || "").split(",")[0].trim();
  const walkLink = (building) => building
    ? `https://www.google.com/maps/dir/?api=1&destination=${building.lat},${building.lng}&travelmode=walking`
    : "";
  const relative = (iso) => {
    const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (!Number.isFinite(minutes)) return "";
    if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
    if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
    const days = Math.round(minutes / 1440);
    return days < 7 ? `${days} d ago` : new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };
  const plainText = (markdown) => String(markdown || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:>|#{1,6}|[-*+]\s)\s*/gm, "")
    .replace(/[*_`~]+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  /* ---------- Data ---------- */

  // The saved schedules ({term: [{classId, code}]}) and calendar events: from the account, else this device.
  async function loadSchedules() {
    const local = {
      schedules: read(`antivergil-profile-v1:${user?.email}:schedules`, {}) || {},
      calendar: read("cu-calendar-events-v1", []),
    };
    if (!signedIn || typeof cloud.schedules !== "function") return local;
    try {
      const result = await cloud.schedules(user);
      const schedules = Object.fromEntries((result.schedules || []).map((row) => [row.term, row.sections || []]));
      const calendar = Array.isArray(result.calendar?.sections) ? result.calendar.sections : local.calendar;
      return { schedules: Object.keys(schedules).length ? schedules : local.schedules, calendar };
    } catch (error) {
      if (error.status === 401) throw error;
      return local;
    }
  }

  // Section times and rooms for one term, kept on the phone for a day so the catalog is read rarely.
  async function loadSections(term, saved, watchedCalls) {
    const ids = saved.map((item) => `${item.classId}:${normCode(item.code)}`).sort();
    const calls = [...watchedCalls].sort();
    const signature = `${ids.join(",")}|${calls.join(",")}`;
    const cacheKey = `${SECTIONS_CACHE}:${term}`;
    const cached = read(cacheKey, null);
    if (cached?.signature === signature && Date.now() - cached.at < DAY_MS) return cached;
    const response = await fetch(`/data/courses-${term}.json`);
    if (!response.ok) throw new Error(`The ${termName(term)} catalog isn't available.`);
    const catalog = await response.json();
    const wanted = new Set(ids);
    const pick = (section) => ({
      code: section.code, title: section.title, classId: section.classId, callNumber: String(section.callNumber || ""),
      days: section.days || [], start: section.start, end: section.end, location: section.location || "", instructor: section.instructor || "",
    });
    const sections = catalog.filter((section) => wanted.has(`${section.classId}:${normCode(section.code)}`)).map(pick);
    const watched = Object.fromEntries(catalog
      .filter((section) => calls.includes(String(section.callNumber)))
      .map((section) => [String(section.callNumber), { code: section.code, title: section.title }]));
    const result = { term, signature, at: Date.now(), sections, watched };
    try {
      // Keep at most two terms (this one and the next).
      const others = Object.keys(localStorage).filter((key) => key.startsWith(`${SECTIONS_CACHE}:`) && key !== cacheKey)
        .sort((a, b) => (read(b, {}).at || 0) - (read(a, {}).at || 0));
      for (const key of others.slice(1)) localStorage.removeItem(key);
      localStorage.setItem(cacheKey, JSON.stringify(result));
    } catch {}
    return result;
  }

  /* ---------- Classes ---------- */

  let classesState = null;

  function classRow(section, { now, today, date }) {
    const building = insights.buildingFor(section.location, BUILDINGS);
    const live = date === today && section.start <= now && now < section.end;
    const done = date === today && Number.isFinite(section.end) && section.end <= now;
    const soon = date === today && !live && !done && section.start > now ? section.start - now : null;
    const badge = live ? '<span class="td-badge is-now">Now</span>'
      : soon != null && soon <= 90 ? `<span class="td-badge">In ${soon} min</span>` : "";
    return `<li class="td-class${live ? " is-now" : ""}${done ? " is-done" : ""}">
      <div class="td-time"><b>${esc(timeLabel(section.start))}</b><small>${esc(timeLabel(section.end))}</small></div>
      <div class="td-class-main">
        <p class="td-class-code">${esc(section.code)} ${badge}</p>
        <p class="td-class-title">${esc(section.title)}</p>
        <p class="td-class-room">${esc(room(section.location) || "Room not listed")}${building && !done ? ` · <a href="${esc(walkLink(building))}" target="_blank" rel="noopener">Walk there</a>` : ""}</p>
      </div>
    </li>`;
  }

  function walkRow(from, to) {
    const a = insights.buildingFor(from.location, BUILDINGS);
    const b = insights.buildingFor(to.location, BUILDINGS);
    const gap = to.start - from.end;
    if (!a || !b || !Number.isFinite(gap) || gap < 0 || gap > 90) return "";
    const minutes = insights.walkMinutes(a, b);
    if (minutes === 0) return `<li class="td-walk">Same building · ${gap} min break</li>`;
    const tight = minutes + 2 > gap;
    return `<li class="td-walk${tight ? " is-tight" : ""}">About ${minutes} min walk to ${esc(b.name)} · ${gap} min break${tight ? " — leave right away" : ""}</li>`;
  }

  function dayList(classes, date) {
    const now = nowMinutes();
    const today = todayKey();
    const rows = [];
    classes.forEach((section, i) => {
      if (i) rows.push(walkRow(classes[i - 1], section));
      rows.push(classRow(section, { now, today, date }));
    });
    return `<ol class="td-day">${rows.join("")}</ol>`;
  }

  function renderClasses() {
    const body = $("#td-classes-body");
    const state = classesState;
    if (!state) return;
    if (state.error) { body.innerHTML = `<p class="td-muted">${esc(state.error)}</p>`; return; }
    if (!state.term) {
      body.innerHTML = '<p class="td-muted">No classes coming up. Add next term\'s courses on a computer and they\'ll show here.</p>';
      return;
    }
    const today = todayKey();
    const range = insights.termRange(state.term);
    const timed = state.sections.filter((section) => section.days.length && Number.isFinite(section.start));
    const untimed = state.sections.filter((section) => !timed.includes(section));
    const parts = [];
    const todays = range && range.start <= today && today <= range.end ? insights.classesOn(timed, today) : [];
    const left = todays.filter((section) => !Number.isFinite(section.end) || section.end > nowMinutes());
    if (todays.length) {
      parts.push(dayList(todays, today));
      if (!left.length) parts.push('<p class="td-muted">That\'s all for today.</p>');
    }
    if (!left.length) {
      const next = insights.nextClassDay(timed, range, addDays(today, 1));
      if (next) {
        const startsLater = range.start > today;
        parts.push(`<h3 class="td-sub">${startsLater ? `First ${esc(termName(state.term))} classes: ${esc(dayLabel(next.date))}` : `Next: ${esc(dayLabel(next.date))}`}</h3>`);
        if (!todays.length && !startsLater) parts.unshift('<p class="td-muted">No classes today.</p>');
        parts.push(dayList(next.classes, next.date));
      } else if (!todays.length) {
        parts.push(`<p class="td-muted">No more ${esc(termName(state.term))} classes.</p>`);
      }
    }
    if (untimed.length) parts.push(`<p class="td-note">No set time: ${esc(untimed.map((section) => section.code).join(", "))}</p>`);
    if (state.missing) parts.push(`<p class="td-note">${state.missing} saved section${state.missing === 1 ? " isn't" : "s aren't"} in the ${esc(termName(state.term))} catalog anymore.</p>`);
    body.innerHTML = parts.join("");
  }

  /* ---------- Coming up ---------- */

  function renderComing(events) {
    const today = todayKey();
    const until = addDays(today, 7);
    const upcoming = (Array.isArray(events) ? events : [])
      .filter((event) => /^\d{4}-\d{2}-\d{2}$/.test(event?.date || "") && event.date >= today && event.date <= until)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1))
      .slice(0, 8);
    $("#td-coming-body").innerHTML = upcoming.length
      ? `<ul class="td-list">${upcoming.map((event) => {
          const exam = /\b(exam|midterm|final|quiz|test)s?\b/i.test(event.title || "");
          return `<li class="${exam ? "is-exam" : ""}">
            <b>${esc(event.title || "Untitled")}</b>
            <small>${esc(dayLabel(event.date, "short"))}${event.allDay || !Number.isFinite(event.start) ? "" : ` · ${esc(timeLabel(event.start))}`}${event.location ? ` · ${esc(event.location)}` : ""}</small>
          </li>`;
        }).join("")}</ul>`
      : '<p class="td-muted">Nothing on your calendar in the next 7 days.</p>';
  }

  /* ---------- Seat alerts ---------- */

  async function renderAlerts(info, watched) {
    const body = $("#td-alerts-body");
    const watches = info.watches || [];
    const list = watches.length
      ? `<ul class="td-list">${watches.map((watch) => {
          const known = watched[String(watch.callNumber)];
          return `<li><b>${esc(known ? known.code : `Section #${watch.callNumber}`)}</b><small>${esc(known?.title || "")}${known?.title ? " · " : ""}${esc(termName(watch.term))}</small></li>`;
        }).join("")}</ul>`
      : '<p class="td-muted">You aren\'t watching any sections. Turn alerts on from a course page on a computer.</p>';
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const installed = window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
    let control = "";
    if (!info.pushKey) control = "";
    else if (!seatPush?.supported()) {
      control = ios && !installed
        ? '<p class="td-note">To get alerts on this iPhone, add this page to your Home Screen (Share, then Add to Home Screen) and open it from there.</p>'
        : '<p class="td-note">This browser can\'t show notifications.</p>';
    } else {
      const mine = await seatPush.current().catch(() => null);
      const on = Boolean(mine && (info.pushEndpoints || []).includes(mine.endpoint));
      control = `<div class="td-row"><span>${on ? "This phone gets seat alerts." : "Get seat alerts on this phone."}</span>
        <button class="td-btn${on ? " is-quiet" : ""}" type="button" data-push="${on ? "off" : "on"}">${on ? "Turn off" : "Turn on"}</button></div>`;
    }
    const email = `<p class="td-note">Email alerts are ${info.email === false ? "off" : "on"}.</p>`;
    body.innerHTML = list + control + (watches.length ? email : "") + '<p class="td-status" id="td-alerts-status" role="status"></p>';
    body.querySelector("[data-push]")?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      const status = $("#td-alerts-status");
      button.disabled = true;
      try {
        if (button.dataset.push === "on") {
          const endpoint = await seatPush.enable(user, info.pushKey);
          info.pushEndpoints = [...(info.pushEndpoints || []), endpoint];
        } else {
          const mine = await seatPush.current();
          await seatPush.disable(user);
          info.pushEndpoints = (info.pushEndpoints || []).filter((item) => item !== mine?.endpoint);
        }
        await renderAlerts(info, watched);
      } catch (error) {
        button.disabled = false;
        status.textContent = error.message || "That couldn't be changed.";
      }
    });
  }

  /* ---------- Plaza ---------- */

  async function renderPlaza() {
    const body = $("#td-plaza-body");
    try {
      const result = await cloud.plaza(user);
      const posts = (Array.isArray(result.posts) ? result.posts : [])
        .slice()
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, 10);
      if (!posts.length) { body.innerHTML = '<p class="td-muted">No posts yet.</p>'; return; }
      body.innerHTML = `<ul class="td-posts">${posts.map((post) => {
        const text = plainText(post.body);
        return `<li>
          <button class="td-post" type="button" aria-expanded="false">
            <b>${esc(post.title || "Untitled")}</b>
            ${text ? `<span class="td-post-text">${esc(text)}</span>` : ""}
            <small>${esc(post.name || "Someone")} · ${esc(relative(post.createdAt))}${post.commentCount ? ` · ${Number(post.commentCount)} repl${Number(post.commentCount) === 1 ? "y" : "ies"}` : ""}</small>
          </button>
        </li>`;
      }).join("")}</ul><p class="td-note">Reply and post on a computer.</p>`;
      body.querySelectorAll(".td-post").forEach((button) => button.addEventListener("click", () => {
        button.setAttribute("aria-expanded", String(button.getAttribute("aria-expanded") !== "true"));
      }));
    } catch (error) {
      body.innerHTML = `<p class="td-muted">${esc(error.status === 401 ? "Sign in again to read Plaza." : "Plaza couldn't load right now.")}</p>`;
    }
  }

  /* ---------- Page ---------- */

  function signedOut(message = "Sign in to see your classes, calendar and seat alerts.") {
    $("#td-classes-body").innerHTML = `<p class="td-muted">${esc(message)}</p><a class="td-btn" href="/login/?next=/today/">Sign in</a>`;
    for (const id of ["#td-coming", "#td-alerts", "#td-plaza"]) $(id).hidden = true;
  }

  async function start() {
    $("#td-date").textContent = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    if (!insights || !cloud) { $("#td-classes-body").innerHTML = '<p class="td-muted">This page didn\'t load fully. Reload to try again.</p>'; return; }
    if (!signedIn) { signedOut(); return; }
    const account = $("#td-account");
    account.textContent = String(user.name || user.email).split(/\s+/)[0];
    account.removeAttribute("href");
    account.classList.add("is-user");

    let data;
    try { data = await loadSchedules(); }
    catch { signedOut("Your sign-in expired. Sign in again to see your classes."); return; }
    renderComing(data.calendar);

    const alertsPromise = Promise.resolve().then(() => cloud.courseAlerts(user)).catch(() => null);
    const terms = Object.entries(data.schedules || {}).filter(([term, sections]) => /^\d{4}-(Spring|Summer|Fall)$/.test(term) && sections?.length).map(([term]) => term);
    const alerts = await alertsPromise;
    const sectionsFor = (term) => loadSections(term, data.schedules[term],
      new Set((alerts?.watches || []).filter((watch) => watch.term === term).map((watch) => String(watch.callNumber))));
    const today = todayKey();
    let term = insights.activeTerm(terms, today);
    let watched = {};
    if (!term) classesState = { term: null };
    else {
      try {
        let loaded = await sectionsFor(term);
        // Nothing left this term (its last week, or classes with no set time): show the next term's first day.
        const timed = loaded.sections.filter((section) => section.days.length && Number.isFinite(section.start));
        const range = insights.termRange(term);
        const later = insights.nextClassDay(timed, range, today, nowMinutes())
          ? null : insights.activeTerm(terms.filter((item) => item !== term), addDays(range.end, 1));
        if (later) { term = later; loaded = await sectionsFor(later); }
        watched = loaded.watched || {};
        const saved = data.schedules[term];
        classesState = { term, sections: loaded.sections, missing: Math.max(0, saved.length - loaded.sections.length) };
      } catch (error) {
        classesState = { error: error.message || "Your classes couldn't load." };
      }
    }
    renderClasses();
    if (alerts) renderAlerts(alerts, watched);
    else $("#td-alerts-body").innerHTML = '<p class="td-muted">Seat alerts couldn\'t load right now.</p>';
    renderPlaza();

    // Keep "Now" and "In 10 min" current while the page stays open.
    setInterval(renderClasses, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) renderClasses(); });
  }

  // Android offers to install; iPhone needs Share › Add to Home Screen.
  let installPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    const hint = $("#td-install");
    hint.innerHTML = '<button class="td-btn is-quiet" type="button">Add to Home Screen</button>';
    hint.hidden = false;
    hint.querySelector("button").addEventListener("click", async () => {
      installPrompt?.prompt();
      await installPrompt?.userChoice.catch(() => null);
      installPrompt = null;
      hint.hidden = true;
    });
  });
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.standalone === false) {
    const hint = $("#td-install");
    hint.textContent = "Tip: Share, then Add to Home Screen, keeps this page one tap away.";
    hint.hidden = false;
  }

  start();
})();
