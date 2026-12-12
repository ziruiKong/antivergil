// In-page "Ask AI" buttons. Each [data-ai-ask] button turns what is on screen into a question for the
// assistant (ai-shell.js), which answers with its own tools: schedule, calendar, syllabi, reviews,
// enrollment trends. Nothing is sent until the button is pressed. Questions are always in English, so the
// answers are too; a student who wants another language can just write in it.
(() => {
  if (window.AntivergilAsk) return;

  const appState = () => { try { return state; } catch { return null; } };
  const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");

  function courseFacts(code, call) {
    const s = appState();
    const rows = (s?.courses || []).filter((row) => String(row.code) === String(code));
    const row = rows.find((item) => String(item.callNumber) === String(call)) || rows[0] || {};
    const title = typeof titleCaseLabel === "function" ? titleCaseLabel(row.title || "") : row.title || "";
    const section = typeof sectionLabel === "function" ? sectionLabel(row) : "";
    const term = typeof termLabel === "function" && s?.term ? termLabel(s.term) : s?.term || "";
    return { code, title, section, call: row.callNumber || call || "", term, enrolled: row.enrolled ?? "?", capacity: row.capacity ?? "?" };
  }

  const PROMPTS = {
    "course-fit": (d) => fill(
      "Is {code} {title} (section {section}, call {call}, {term}) a good fit for me? Check my academic record and its prerequisites, the syllabus (grading, exams, workload) and the reviews, then give a short verdict with the main reasons.",
      courseFacts(d.code, d.call),
    ),
    "course-hard": (d) => fill(
      "How hard is {code} {title}? Use its syllabus (grading breakdown, exams, weekly hours) and the reviews to tell me the expected hours per week and what makes it hard.",
      courseFacts(d.code, d.call),
    ),
    "course-seat": (d) => fill(
      "Will I get a seat in {code} section {section} (call {call})? It has {enrolled} of {capacity} enrolled. Look at its enrollment trend and forecast, then tell me my odds and what to do: watch for seats, try another section, or plan a backup.",
      courseFacts(d.code, d.call),
    ),
    "week-plan": (d) => fill(
      "Plan my week starting {week}. Read my schedule and calendar events for that week, find the free blocks, and suggest study sessions for each course sized to its workload. Show me the plan first; only create calendar events after I confirm.",
      d,
    ),
    "conflict-alt": (d) => fill(
      "{a} and {b} overlap in my schedule and no other section fixes it. Suggest similar courses I could take instead of one of them that fit my current schedule, and say what I'd give up.",
      d,
    ),
    "slot-pick": (d) => fill(
      "I'm free on {day}s around {time}. Of the courses that meet then and fit my schedule ({codes}), which three suit me best given my academic record and the courses I'm already taking? Keep it short.",
      d,
    ),
    "lab-moves": () => {
      const moves = window.ENROLL_HISTORY?.recent?.at?.(-1)?.top || [];
      const list = moves.slice(0, 6).map((m) => `${m.code} (call ${m.call}) ${m.de >= 0 ? "+" : ""}${m.de} → ${m.e}`).join("; ");
      return fill(
        "Explain today's biggest enrollment moves: {list}. Use the enrollment trends to say what is driving them and whether these sections are likely to fill.",
        { list: list || "none listed" },
      );
    },
  };

  // What the chat bubble shows for each button: a short question and a small card.
  const SHORT = {
    "course-fit": (d) => ({ text: "Is this a good fit for me?", card: { kind: "course", ...courseCard(d) } }),
    "course-hard": (d) => ({ text: "How hard is it?", card: { kind: "course", ...courseCard(d) } }),
    "course-seat": (d) => ({ text: "Will I get a seat?", card: { kind: "course", ...courseCard(d) } }),
    "week-plan": (d) => ({ text: "Plan my week", card: { kind: "note", source: "Calendar", title: `Week of ${d.week || "this week"}` } }),
    "conflict-alt": (d) => ({ text: "What could I take instead?", card: { kind: "note", source: "Schedule clash", title: `${d.a || ""} × ${d.b || ""}` } }),
    "slot-pick": (d) => ({ text: "What fits this time slot?", card: { kind: "note", source: "Schedule", title: `${d.day || ""}s around ${d.time || ""}` } }),
    "lab-moves": () => ({ text: "Explain today's moves", card: { kind: "note", source: "Lab", title: "Biggest enrollment moves today" } }),
  };
  function courseCard(d) {
    const f = courseFacts(d.code, d.call);
    return { code: f.code, title: f.title, facts: [f.section && `Section ${f.section}`, f.term].filter(Boolean).join(" · ") };
  }
  function wrap(kind, data, prompt) {
    const short = SHORT[kind]?.(data);
    if (!short) return prompt;
    const json = JSON.stringify(short.card).replace(/</g, "\\u003c");
    return `${short.text} <av-card>${json}</av-card> <av-ask>${prompt.replace(/</g, "‹")}</av-ask>`;
  }

  /** Opens the assistant and asks it a question. Returns false when the assistant is not on this page. */
  function ask(prompt) {
    const ai = window.AntivergilAI;
    if (!ai?.ask || !prompt) return false;
    ai.open?.({ focus: false, pin: true });
    setTimeout(() => ai.ask(prompt), 120);
    return true;
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-ai-ask]");
    if (!button) return;
    const build = PROMPTS[button.dataset.aiAsk];
    if (!build) return;
    event.preventDefault();
    const prompt = wrap(button.dataset.aiAsk, { ...button.dataset }, build({ ...button.dataset }));
    if (button.hasAttribute("data-ai-close-modal") && typeof closeModal === "function") closeModal();
    if (!ask(prompt) && typeof toast === "function") toast("The assistant isn't available on this page.");
  });

  window.AntivergilAsk = { ask, prompt: (kind, data = {}) => PROMPTS[kind]?.(data) || "" };
})();
