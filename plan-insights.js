// Plain functions behind the schedule helpers, kept apart from the page so tests can run them:
// - which exam dates from shared syllabi apply to a term (Calendar's "Exam dates" and the syllabus panel),
// - walking time between class buildings (the Planner's walk check and the phone view),
// - a term split into weeks with each week's exams (the Planner's "This term"),
// - term dates and the days classes meet (the Calendar and the phone view, today.js).
// No DOM and no network: callers pass the data in. Exposed as window.AntivergilPlanInsights.
(function (root) {
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const DAY_MS = 86400000;
  const dayNumber = (key) => {
    const [year, month, day] = String(key).split("-").map(Number);
    return Date.UTC(year, month - 1, day) / DAY_MS;
  };
  const dateKey = (number) => new Date(number * DAY_MS).toISOString().slice(0, 10);
  const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

  /* ---------- Exam dates from syllabi ---------- */

  /** How long a syllabus with no term is trusted: its dates count only from today to this many days on. */
  const UNDATED_TERM_WINDOW = 200;

  /**
   * Dated exams from a course's shared files that apply to `term` ("2027-Spring"): exams in syllabi filed
   * under that term, plus upcoming exams (today to 200 days on) in syllabi with no term. Syllabi from other
   * terms are skipped (their dates are a year off) and listed in otherTerms. The same exam on the same day
   * is kept once. Sorted by date.
   */
  function syllabusExams(files, term, today) {
    const exams = [];
    const seen = new Set();
    const otherTerms = new Set();
    const todayNumber = ISO_DATE.test(today || "") ? dayNumber(today) : null;
    for (const file of Array.isArray(files) ? files : []) {
      if (!file || file.kind !== "syllabus") continue;
      const sameTerm = Boolean(term) && file.term === term;
      if (file.term && !sameTerm) { otherTerms.add(file.term); continue; }
      const list = Array.isArray(file.facts?.exams) ? file.facts.exams : [];
      for (const exam of list) {
        const date = String(exam?.date || "");
        if (!ISO_DATE.test(date) || dateKey(dayNumber(date)) !== date) continue;
        if (!sameTerm) {
          if (todayNumber == null) continue;
          const ahead = dayNumber(date) - todayNumber;
          if (ahead < 0 || ahead > UNDATED_TERM_WINDOW) continue;
        }
        const name = clean(exam.name) || "Exam";
        const key = `${name.toLowerCase()}|${date}`;
        if (seen.has(key)) continue;
        seen.add(key);
        exams.push({ name, date, when: clean(exam.when), fileId: file.id ?? null });
      }
    }
    exams.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
    return { exams, otherTerms: [...otherTerms].sort() };
  }

  /** Hours of work a week outside class, from the syllabus filed under `term` if there is one, else any syllabus. */
  function syllabusHours(files, term) {
    const syllabi = (Array.isArray(files) ? files : []).filter((file) => file?.kind === "syllabus" && Number(file.facts?.hoursPerWeek) > 0);
    const best = syllabi.find((file) => file.term === term) || syllabi.find((file) => !file.term) || syllabi[0];
    if (!best) return null;
    return { hours: Number(best.facts.hoursPerWeek), estimated: Boolean(best.facts.hoursEstimated) };
  }

  /** The calendar title an exam gets; the syllabus panel has always used "<course> <exam name>". */
  function examEventTitle(course, name) {
    return clean(`${clean(course)} ${clean(name)}`).slice(0, 80);
  }

  /** Whether the calendar already has this exam: an event with the same title on the same day. */
  function examInCalendar(events, course, exam) {
    const title = examEventTitle(course, exam?.name).toLowerCase();
    return (Array.isArray(events) ? events : []).some((event) =>
      event && event.date === exam?.date && clean(event.title).toLowerCase() === title);
  }

  /* ---------- Buildings and walking ---------- */

  const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordPatterns = new Map();
  const wordPattern = (word) => {
    let pattern = wordPatterns.get(word);
    if (!pattern) {
      pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(word)}($|[^\\p{L}\\p{N}])`, "iu");
      wordPatterns.set(word, pattern);
    }
    return pattern;
  };

  /**
   * The building a free-text class location names ("301 Uris Hall", "467 EXT Schermerhorn Hall [SCH]").
   * Only the part before the first comma counts (the rest lists other meeting patterns). A keyword must
   * appear as whole words, so "Math" does not match "Mathematics" and "Earl" does not match "Pearl";
   * the longest matching keyword wins.
   */
  function buildingFor(location, buildings) {
    const text = clean(String(location || "").split(",")[0]);
    if (!text) return null;
    let best = null;
    let bestLength = 0;
    for (const building of Array.isArray(buildings) ? buildings : []) {
      for (const keyword of [building.name, ...(building.keywords || [])]) {
        const word = clean(keyword);
        if (word.length <= bestLength) continue;
        if (wordPattern(word).test(text)) {
          best = building;
          bestLength = word.length;
        }
      }
    }
    return best;
  }

  /** Straight-line distance in meters between two {lat, lng} points. */
  function metersBetween(a, b) {
    const rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad;
    const dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
  }

  // The campus map walks at 80 m a minute and, where it has no path, takes the straight line × 1.3.
  const WALK_METERS_PER_MINUTE = 80;
  const PATH_DETOUR = 1.3;

  /** Minutes to walk between two buildings, rounded up; 0 for the same building. */
  function walkMinutes(from, to) {
    if (!from || !to || !Number.isFinite(from.lat) || !Number.isFinite(to.lat)) return null;
    if (from === to || from.name === to.name) return 0;
    return Math.ceil((metersBetween(from, to) * PATH_DETOUR) / WALK_METERS_PER_MINUTE);
  }

  /**
   * Back-to-back classes the walk may not fit between. sections: [{code, days:[1..7], start, end, location}]
   * with start/end in minutes after midnight. Two classes are back to back when, on a day both meet, the
   * second starts at most `maxGap` minutes after the first ends. A pair is listed when the walk takes more
   * than the break minus `margin` minutes (time to pack up and find the room).
   * Returns [{day, from, to, fromBuilding, toBuilding, gap, minutes, late}] by day and time; late = the walk
   * alone is longer than the break.
   */
  function tightWalks(sections, buildings, { maxGap = 30, margin = 2 } = {}) {
    const out = [];
    const byDay = new Map();
    for (const section of Array.isArray(sections) ? sections : []) {
      if (!section || !Array.isArray(section.days) || !Number.isFinite(section.start) || !Number.isFinite(section.end)) continue;
      const building = buildingFor(section.location, buildings);
      for (const day of section.days) {
        if (!byDay.has(day)) byDay.set(day, []);
        byDay.get(day).push({ section, building });
      }
    }
    for (const day of [...byDay.keys()].sort((a, b) => a - b)) {
      const meetings = byDay.get(day).sort((a, b) => a.section.start - b.section.start || a.section.end - b.section.end);
      for (let i = 0; i + 1 < meetings.length; i++) {
        const first = meetings[i];
        const next = meetings[i + 1];
        const gap = next.section.start - first.section.end;
        if (gap < 0 || gap > maxGap) continue;
        const minutes = walkMinutes(first.building, next.building);
        if (minutes == null || minutes === 0 || minutes <= gap - margin) continue;
        out.push({
          day,
          from: first.section.code,
          to: next.section.code,
          fromBuilding: first.building.name,
          toBuilding: next.building.name,
          gap,
          minutes,
          late: minutes > gap,
          start: next.section.start,
        });
      }
    }
    return out;
  }

  /* ---------- A term week by week ---------- */

  /**
   * The weeks of a term, Monday to Sunday, from the week `start` falls in to the week `end` falls in, with the
   * exams in each. courses: [{code, exams:[{name, date}]}]. Returns [{index (1-based), start, end, exams:[{code,
   * name, date}]}]; exams outside the term are left out.
   */
  function termWeeks(start, end, courses) {
    if (!ISO_DATE.test(start || "") || !ISO_DATE.test(end || "") || end < start) return [];
    const startNumber = dayNumber(start);
    const monday = startNumber - ((new Date(startNumber * DAY_MS).getUTCDay() + 6) % 7);
    const last = dayNumber(end);
    const weeks = [];
    for (let day = monday, index = 1; day <= last && index <= 30; day += 7, index++) {
      weeks.push({ index, start: dateKey(day), end: dateKey(day + 6), exams: [] });
    }
    for (const course of Array.isArray(courses) ? courses : []) {
      for (const exam of Array.isArray(course?.exams) ? course.exams : []) {
        if (!ISO_DATE.test(exam?.date || "")) continue;
        const offset = Math.floor((dayNumber(exam.date) - monday) / 7);
        if (offset < 0 || offset >= weeks.length) continue;
        weeks[offset].exams.push({ code: course.code, name: clean(exam.name) || "Exam", date: exam.date });
      }
    }
    for (const week of weeks) week.exams.sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
    return weeks;
  }

  /* ---------- Term dates and the days classes meet (the Calendar and the phone view) ---------- */

  /** Columbia dates the term ranges rest on. The Calendar shows them too (app.js CALENDAR_ACADEMIC_DATES). */
  const academicDates = [
    { date: "2026-11-25", title: "Thanksgiving break begins" },
    { date: "2026-12-14", title: "Last day of fall classes" },
    { date: "2026-12-15", title: "Reading period begins" },
    { date: "2026-12-18", title: "Fall final examinations begin" },
    { date: "2027-01-19", title: "Spring classes begin" },
  ];
  const DEFAULT_TERM_START = { Spring: "01-18", Summer: "05-27", Fall: "09-02" };

  /** First and last day of classes for a Columbia term ("2027-Spring"), or null. */
  function termRange(term, dates = academicDates) {
    const m = String(term || "").match(/^(\d{4})-(Spring|Summer|Fall)$/);
    if (!m) return null;
    // Only this season's dates: "Spring classes begin" says nothing about Fall of the same year.
    const known = (pattern) => dates.find((event) => event.date.startsWith(`${m[1]}-`) && pattern.test(event.title))?.date;
    const start = known(new RegExp(`\\b${m[2]} classes begin\\b`, "i")) || `${m[1]}-${DEFAULT_TERM_START[m[2]]}`;
    const end = known(new RegExp(`^last day of ${m[2]} classes$`, "i"))
      || dateKey(dayNumber(start) + (m[2] === "Summer" ? 41 : 104));
    return { start, end };
  }

  /** The term whose classes are on now, or else the next one to start; null when every term has ended. */
  function activeTerm(terms, today, dates = academicDates) {
    const ranged = [...new Set(terms)].map((term) => ({ term, range: termRange(term, dates) })).filter((item) => item.range);
    const now = ranged.find((item) => item.range.start <= today && today <= item.range.end);
    if (now) return now.term;
    return ranged.filter((item) => item.range.start > today).sort((a, b) => a.range.start.localeCompare(b.range.start))[0]?.term || null;
  }

  /** Monday = 1 … Sunday = 7, the way sections store their days. */
  const weekday = (key) => ((new Date(dayNumber(key) * DAY_MS).getUTCDay() + 6) % 7) + 1;

  /** The sections meeting on a date, by start time. */
  function classesOn(sections, key) {
    const day = weekday(key);
    return sections
      .filter((section) => Array.isArray(section.days) && section.days.includes(day) && Number.isFinite(section.start))
      .sort((a, b) => a.start - b.start || String(a.code).localeCompare(String(b.code)));
  }

  /**
   * The next day in the term with a class still to come: {date, classes}. Today counts while a class
   * hasn't ended (nowMinutes). Holidays aren't known here, so a break can show as a class day.
   */
  function nextClassDay(sections, range, today, nowMinutes = 0) {
    if (!range) return null;
    const first = Math.max(dayNumber(today), dayNumber(range.start));
    const last = dayNumber(range.end);
    for (let day = first; day <= last && day < first + 14; day += 1) {
      const key = dateKey(day);
      const classes = classesOn(sections, key).filter((section) => key !== today || !Number.isFinite(section.end) || section.end > nowMinutes);
      if (classes.length) return { date: key, classes };
    }
    return null;
  }

  // A program's short name for tight places (the Planner's program button): the school's own
  // abbreviation when the name gives one, otherwise the field and track in common short forms.
  //   "M.A. Quantitative Methods in the Social Sciences (QMSS)" → "M.A. QMSS"
  //   "M.S. Computer Science (Machine Learning Track)" → "M.S. CS · ML"
  //   "Master of International Affairs (MIA), Track I" → "MIA · Track I"
  const PROGRAM_FIELDS = {
    "Computer Science": "CS",
    "Statistics": "Stats",
    "Management Science and Engineering": "MS&E",
    "Core Curriculum": "Core",
  };
  const PROGRAM_TRACKS = {
    "General Statistics": "General",
    "Advanced Machine Learning": "ML",
    "Machine Learning": "ML",
    "Risk & Financial Modeling": "Risk",
    "Software Systems": "Systems",
    "Natural Language Processing": "NLP",
    "Computer Security": "Security",
  };
  function programShortName(name) {
    const text = String(name || "").replace(/\s+/g, " ").trim();
    const master = text.match(/^Master of [^()]+\(([A-Z&]{2,6})\)(?:,\s*(.+))?$/);
    if (master) return master[2] ? `${master[1]} · ${master[2]}` : master[1];
    const match = text.match(/^((?:[A-Z]\.){2,3}|MBA)\s+([^()]+?)\s*(?:\(([^)]+)\))?$/);
    if (!match) return text;
    const [, degree, field, note] = match;
    if (note && /^[A-Z&]{2,6}$/.test(note)) return `${degree} ${note}`;
    const short = PROGRAM_FIELDS[field] || field;
    if (note && /\sTrack$/.test(note)) {
      const track = note.replace(/\s+Track$/, "");
      return `${degree} ${short} · ${PROGRAM_TRACKS[track] || track}`;
    }
    return `${degree} ${short}`;
  }

  root.AntivergilPlanInsights = {
    programShortName,
    academicDates,
    termRange,
    activeTerm,
    classesOn,
    nextClassDay,
    syllabusExams,
    syllabusHours,
    examEventTitle,
    examInCalendar,
    buildingFor,
    metersBetween,
    walkMinutes,
    tightWalks,
    termWeeks,
  };
})(typeof window !== "undefined" ? window : globalThis);
