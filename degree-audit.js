/* Degree audit: compares completed and planned courses with published program requirements
   (data/degree-requirements.json). Unofficial; the program's own audit is authoritative.
   window.AntivergilDegreeAudit = { load, programs, defaultProgram, evaluate } */
(function () {
  const normCode = (code) => String(code || "").normalize("NFKC").replace(/\s+/g, " ").trim().toUpperCase();
  let requirementsPromise = null;

  function load() {
    requirementsPromise ||= fetch("data/degree-requirements.json", { cache: "no-cache" })
      .then((response) => {
        if (!response.ok) throw new Error(`Degree requirements unavailable (HTTP ${response.status}).`);
        return response.json();
      })
      .catch((error) => {
        requirementsPromise = null;
        throw error;
      });
    return requirementsPromise;
  }

  async function programs() {
    const data = await load();
    return (data.programs || []).map(({ id, name, school, catalogYear, totalCredits, matchesMajors }) => ({ id, name, school, catalogYear, totalCredits, matchesMajors }));
  }

  // Pick the program that best fits a saved profile (school + major), or null.
  async function defaultProgram(profile) {
    const stage = String(profile?.stage || "");
    // Programs are graduate degrees unless they say otherwise; never default an undergraduate into one.
    const list = (await programs()).filter((program) => !stage || (program.stage || "graduate") === stage);
    const school = String(profile?.school || "");
    const major = String(profile?.major || "");
    const schoolKey = ["engineering", "business", "gsas", "sipa"].includes(school) ? school : "";
    return list.find((program) => program.matchesMajors?.includes(major) && (!schoolKey || program.school === schoolKey))
      || list.find((program) => program.matchesMajors?.includes(major))
      || null;
  }

  function patternMatchers(patterns) {
    return (patterns || []).map((source) => {
      try { return new RegExp(source, "i"); } catch { return null; }
    }).filter(Boolean);
  }

  // A group is an "overlay" when it only sets a minimum (e.g. 18 IEOR points) by pattern:
  // courses that already count elsewhere also count here.
  const isOverlay = (group) => group.rule === "credits" && !(group.courses || []).length && (group.patterns || []).length;

  /**
   * @param program  one entry of degree-requirements.json programs[]
   * @param completed [{ code, credits, grade, term }]  saved academic record
   * @param planned   [{ code, points, term }]          courses on the current schedule
   */
  function evaluate(program, completed = [], planned = []) {
    const taken = new Map();
    for (const course of completed) {
      const code = normCode(course.code);
      if (!code || /^(F|W|UW|INC|NC)$/i.test(String(course.grade || ""))) continue;
      taken.set(code, { code, credits: Number(course.credits) || 0, status: "completed", term: course.term || "" });
    }
    for (const course of planned) {
      const code = normCode(course.code);
      if (!code || taken.has(code)) continue;
      const credits = Number(course.points ?? course.credits);
      taken.set(code, { code, credits: Number.isFinite(credits) ? credits : 3, status: "planned", term: course.term || "" });
    }
    const used = new Set();
    const groups = [];
    for (const group of program.groups || []) {
      const listed = (group.courses || []).map(normCode);
      const alternatives = Object.fromEntries(Object.entries(group.alternatives || {}).map(([code, list]) => [normCode(code), (list || []).map(normCode)]));
      const matchers = patternMatchers(group.patterns);
      const overlay = isOverlay(group);
      const available = (code) => overlay || !used.has(code);
      const matchesGroup = (code) => listed.includes(code) || Object.values(alternatives).some((list) => list.includes(code)) || matchers.some((re) => re.test(code));
      const result = { id: group.id, label: group.label, rule: group.rule, notes: group.notes || "", counted: [], missing: [], met: false };

      if (group.rule === "all") {
        for (const code of listed) {
          const options = [code, ...(alternatives[code] || [])];
          const hit = options.map((option) => taken.get(option)).find((course) => course && available(course.code));
          if (hit) {
            result.counted.push({ ...hit, for: code, substitute: hit.code !== code });
            used.add(hit.code);
          } else {
            result.missing.push(code);
          }
        }
        result.required = listed.length;
        result.done = result.counted.length;
        result.met = result.missing.length === 0;
      } else if (group.rule === "choose") {
        const need = Number(group.count) || 1;
        for (const course of taken.values()) {
          if (result.counted.length >= need) break;
          if (available(course.code) && matchesGroup(course.code)) {
            result.counted.push(course);
            if (!overlay) used.add(course.code);
          }
        }
        result.required = need;
        result.done = result.counted.length;
        result.met = result.done >= need;
        if (!result.met) result.options = listed.filter((code) => !taken.has(code)).slice(0, 12);
      } else if (group.rule === "credits") {
        const need = Number(group.credits) || 0;
        let sum = 0;
        for (const course of taken.values()) {
          if (!overlay && sum >= need) break;
          if (available(course.code) && matchesGroup(course.code)) {
            result.counted.push(course);
            sum += course.credits;
            if (!overlay) used.add(course.code);
          }
        }
        result.requiredCredits = need;
        result.doneCredits = Math.round(sum * 10) / 10;
        result.completedCredits = Math.round(result.counted.filter((c) => c.status === "completed").reduce((total, c) => total + c.credits, 0) * 10) / 10;
        result.met = sum >= need;
        if (!result.met && listed.length) result.options = listed.filter((code) => !taken.has(code)).slice(0, 12);
      }
      result.onlyWithPlanned = result.met && result.counted.some((course) => course.status === "planned");
      groups.push(result);
    }
    const credits = [...taken.values()];
    const completedCredits = credits.filter((c) => c.status === "completed").reduce((sum, c) => sum + c.credits, 0);
    const plannedCredits = credits.filter((c) => c.status === "planned").reduce((sum, c) => sum + c.credits, 0);
    const unused = credits.filter((course) => !used.has(course.code) && !groups.some((g) => g.counted.some((c) => c.code === course.code)));
    return {
      program: { id: program.id, name: program.name, catalogYear: program.catalogYear, totalCredits: program.totalCredits, sources: program.sources || [], notes: program.notes || [] },
      totals: {
        requiredCredits: program.totalCredits ?? null,
        completedCredits: Math.round(completedCredits * 10) / 10,
        plannedCredits: Math.round(plannedCredits * 10) / 10,
      },
      groups,
      groupsMet: groups.filter((group) => group.met).length,
      groupCount: groups.length,
      notCounted: unused.map(({ code, status }) => ({ code, status })),
    };
  }

  window.AntivergilDegreeAudit = { load, programs, defaultProgram, evaluate, normCode };
})();
