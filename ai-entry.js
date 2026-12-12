// In-page "Ask AI" buttons. Each [data-ai-ask] button turns what is on screen into a question for the
// assistant (ai-shell.js), which answers with its own tools: schedule, calendar, syllabi, reviews,
// enrollment trends. Nothing is sent until the button is pressed; questions follow the chat's language.
(() => {
  if (window.AntivergilAsk) return;

  const appState = () => { try { return state; } catch { return null; } };
  const chinese = () => /chinese/i.test(window.AntivergilAI?.language?.() || "")
    || (!window.AntivergilAI?.language && /^zh/i.test(navigator.language || ""));
  const pick = (en, zh) => (chinese() ? zh : en);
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
    "course-fit": (d) => fill(pick(
      "Is {code} {title} (section {section}, call {call}, {term}) a good fit for me? Check my academic record and its prerequisites, the syllabus (grading, exams, workload) and the reviews, then give a short verdict with the main reasons.",
      "{code} {title}（{term}，第 {section} 班，call {call}）适合我吗？请看我的学业记录和先修要求、课纲（评分、考试、工作量）和课程评价，给出简短结论和主要理由。",
    ), courseFacts(d.code, d.call)),
    "course-hard": (d) => fill(pick(
      "How hard is {code} {title}? Use its syllabus (grading breakdown, exams, weekly hours) and the reviews to tell me the expected hours per week and what makes it hard.",
      "{code} {title} 难不难？请根据课纲（评分构成、考试、每周学时）和课程评价，告诉我每周大概要花多少小时，难点在哪里。",
    ), courseFacts(d.code, d.call)),
    "course-seat": (d) => fill(pick(
      "Will I get a seat in {code} section {section} (call {call})? It has {enrolled} of {capacity} enrolled. Look at its enrollment trend and forecast, then tell me my odds and what to do: watch for seats, try another section, or plan a backup.",
      "我能选上 {code} 第 {section} 班（call {call}）吗？目前 {enrolled}/{capacity} 人。请看它的选课趋势和预测，告诉我机会有多大、该怎么做：盯空位、换班，还是准备备选。",
    ), courseFacts(d.code, d.call)),
    "week-plan": (d) => fill(pick(
      "Plan my week starting {week}. Read my schedule and calendar events for that week, find the free blocks, and suggest study sessions for each course sized to its workload. Show me the plan first; only create calendar events after I confirm.",
      "帮我规划从 {week} 开始的这一周。读取我这周的课表和日历事件，找出空闲时段，按每门课的工作量安排自习时间。先给我看方案，我确认后再创建日历事件。",
    ), d),
    "conflict-alt": (d) => fill(pick(
      "{a} and {b} overlap in my schedule and no other section fixes it. Suggest similar courses I could take instead of one of them that fit my current schedule, and say what I'd give up.",
      "我课表里的 {a} 和 {b} 时间冲突，换班也解决不了。请推荐能替代其中一门、又不和现有课表冲突的类似课程，并说明会失去什么。",
    ), d),
    "slot-pick": (d) => fill(pick(
      "I'm free on {day}s around {time}. Of the courses that meet then and fit my schedule ({codes}), which three suit me best given my academic record and the courses I'm already taking? Keep it short.",
      "我每周{day} {time} 左右有空。在这个时间上课、又不和我课表冲突的课程里（{codes}），结合我的学业记录和正在上的课，哪三门最适合我？简短回答。",
    ), { ...d, day: chinese() ? ({ Monday: "一", Tuesday: "二", Wednesday: "三", Thursday: "四", Friday: "五", Saturday: "六", Sunday: "日" })[d.day] || d.day : d.day }),
    "lab-moves": () => {
      const moves = window.ENROLL_HISTORY?.recent?.at?.(-1)?.top || [];
      const list = moves.slice(0, 6).map((m) => `${m.code} (call ${m.call}) ${m.de >= 0 ? "+" : ""}${m.de} → ${m.e}`).join("; ");
      return fill(pick(
        "Explain today's biggest enrollment moves: {list}. Use the enrollment trends to say what is driving them and whether these sections are likely to fill.",
        "解释一下今天选课人数变化最大的班：{list}。请结合选课趋势说明原因，以及这些班会不会满。",
      ), { list: list || pick("none listed", "暂无") });
    },
  };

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
    const prompt = build({ ...button.dataset });
    if (button.hasAttribute("data-ai-close-modal") && typeof closeModal === "function") closeModal();
    if (!ask(prompt) && typeof toast === "function") toast(pick("The assistant isn't available on this page.", "这个页面暂时用不了 AI 助手。"));
  });

  window.AntivergilAsk = { ask, prompt: (kind, data = {}) => PROMPTS[kind]?.(data) || "" };
})();
