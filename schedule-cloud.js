(function () {
  const calendarTerm = "_calendar";
  const sessionKey = "antivergil-schedule-session";
  // Local preview: a test account signed in on localhost talks to the mock API in serve.mjs
  // instead of the real backend, which needs a verified Google or email session.
  const previewToken = "local-preview-session-token-00000000000000000".slice(0, 43);
  const preview = ["localhost", "127.0.0.1"].includes(location.hostname)
    && read("cu-auth-user", null)?.provider === "local";
  const endpoint = preview ? "/api/preview/schedule" : window.COLUMBIA_AUTH?.scheduleApi;
  const billingEndpoint = preview ? "/api/preview/billing" : (window.COLUMBIA_AUTH?.billingApi
    || (endpoint ? endpoint.replace(/\/schedule\/?$/, "/billing") : ""));
  let pending = Promise.resolve();
  const queueKey = (user) => `antivergil-schedule-outbox:${user.sub}`;
  const profileQueueKey = (user) => `antivergil-profile-outbox:${user.sub}`;

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }

  async function request(method, body, token, url = endpoint, timeoutMs = 8000) {
    const response = await fetch(url, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.error || "Cloud schedule sync failed.");
      error.status = response.status;
      error.payload = result;
      throw error;
    }
    return result;
  }

  function session(user) {
    if (preview) return previewToken;
    const value = read(sessionKey, null);
    if (!user?.sub || value?.sub !== user.sub || !value?.token) {
      const error = new Error("Sign in again to sync your schedule.");
      error.status = 401;
      throw error;
    }
    return value.token;
  }

  function queuedProfile(user) {
    if (!user?.sub) return null;
    return read(profileQueueKey(user), null);
  }

  function queueProfile(user, profile) {
    if (!user?.sub || !profile) return false;
    localStorage.setItem(profileQueueKey(user), JSON.stringify(profile));
    return true;
  }

  function clearQueuedProfile(user) {
    if (user?.sub) localStorage.removeItem(profileQueueKey(user));
  }

  const serialize = (sections) => sections.map(({ classId, code }) => ({ classId: String(classId), code }));

  const sectionKey = (item) => item.classId + ":" + String(item.code || "").trim().toUpperCase().replace(/\s+/g, " ");

  function applyChanges(sections, changes) {
    const key = changes.term === calendarTerm ? (item) => item.id : sectionKey;
    const selected = new Map(sections.map((item) => [key(item), item]));
    for (const id of changes.remove) {
      selected.delete(id);
      // Older course outboxes used the section ID alone.
      if (changes.term !== calendarTerm && !id.includes(":")) {
        for (const [entry, item] of selected) if (item.classId === id) selected.delete(entry);
      }
    }
    for (const item of changes.add) selected.set(key(item), item);
    return [...selected.values()];
  }

  async function fetchRows(token) {
    const { schedules, calendar } = await request("GET", null, token);
    return calendar ? [...schedules, calendar] : schedules;
  }

  async function synchronize(user, previousSchedules) {
    const token = session(user);
    const remote = new Map((await fetchRows(token)).map((row) => [row.term, row]));
    for (const [term, sections] of Object.entries(previousSchedules)) {
      if (remote.has(term) || !sections.length) continue;
      try {
        const row = await request("PUT", { term, sections: serialize(sections), revision: 0 }, token);
        remote.set(term, row);
      } catch (error) {
        if (error.status !== 409) throw error;
        for (const row of await fetchRows(token)) remote.set(row.term, row);
      }
    }

    for (const changes of read(queueKey(user), [])) {
      let saved;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const current = remote.get(changes.term);
        const sections = applyChanges(current?.sections || [], changes);
        try {
          saved = await request("PUT", { term: changes.term, sections, revision: current?.revision || 0 }, token);
          break;
        } catch (error) {
          if (error.status !== 409) throw error;
          for (const row of await fetchRows(token)) remote.set(row.term, row);
        }
      }
      if (!saved) throw new Error("Your schedule changed on another device. Sync will retry next time.");
      remote.set(saved.term, saved);
      const remaining = read(queueKey(user), []).filter((item) => item.id !== changes.id);
      localStorage.setItem(queueKey(user), JSON.stringify(remaining));
    }
    const calendar = remote.get(calendarTerm)?.sections;
    remote.delete(calendarTerm);
    return { schedules: Object.fromEntries([...remote].map(([term, row]) => [term, row.sections])), calendar };
  }

  function sync(user, previousSchedules = {}) {
    const task = pending.catch(() => {}).then(() => synchronize(user, previousSchedules));
    pending = task;
    return task;
  }

  function enqueue(user, term, before, after, key) {
    const old = new Map(before.map((item) => [key(item), item]));
    const next = new Map(after.map((item) => [key(item), item]));
    const remove = [...old.keys()].filter((id) => !next.has(id));
    const add = [...next.values()].filter((item) => JSON.stringify(old.get(key(item))) !== JSON.stringify(item));
    if (!remove.length && !add.length) return;
    const queue = read(queueKey(user), []);
    queue.push({ id: crypto.randomUUID(), term, add, remove });
    localStorage.setItem(queueKey(user), JSON.stringify(queue));
  }

  window.AntivergilScheduleCloud = {
    enabled: Boolean(endpoint),
    async signIn(credential) {
      const { token, user } = await request("POST", { credential });
      localStorage.setItem(sessionKey, JSON.stringify({ sub: user.sub, token }));
      return user;
    },
    async signOut(user) {
      const value = read(sessionKey, null);
      localStorage.removeItem(sessionKey);
      if (value?.sub === user?.sub && value?.token) await request("DELETE", null, value.token);
    },
    sync,
    // Read only (the phone view): { schedules: [{ term, sections, revision }], calendar }, sending no queued changes.
    schedules(user) {
      return request("GET", null, session(user));
    },
    courseCommunity(user, code, { method, body, id, files }) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("reviews", code);
      if (files) url.searchParams.set("files", "1");
      if (id) url.searchParams.set("file", id);
      const timeoutMs = files && method === "PUT" ? 65000 : 8000;
      return request(method, body, session(user), url, timeoutMs);
    },
    // The syllabus library across courses: GET ?library&q=&dept=&term=&kind=&offset=.
    fileLibrary(user, filters = {}) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("library", "1");
      for (const [key, value] of Object.entries(filters)) if (value !== "" && value != null) url.searchParams.set(key, value);
      return request("GET", undefined, session(user), url, 12000);
    },
    courseAlerts(user, body) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("alerts", "1");
      return request(body ? "PUT" : "GET", body, session(user), url);
    },
    // The Planner's semester plan (netlify/functions/semester-plan.mjs): GET, or PUT { plan, updated }.
    semesterPlan(user, body) {
      const url = new URL(endpoint.replace(/\/schedule\/?$/, "/semester-plan"), location.href);
      return request(body ? "PUT" : "GET", body, session(user), url);
    },
    // Reports of course data that looks wrong (netlify/functions/data-reports.mjs).
    dataReport(user, body) {
      const url = new URL(endpoint.replace(/\/schedule\/?$/, "/data-reports"), location.href);
      return request(body ? "POST" : "GET", body, session(user), url);
    },
    // Admin review of those reports: GET ?review with filters, PATCH { ids, status, note }.
    dataReportReview(user, filters = {}) {
      const url = new URL(endpoint.replace(/\/schedule\/?$/, "/data-reports"), location.href);
      url.searchParams.set("review", "1");
      for (const key of ["status", "field", "term", "q"]) if (filters[key]) url.searchParams.set(key, filters[key]);
      return request("GET", undefined, session(user), url);
    },
    dataReportUpdate(user, body) {
      const url = new URL(endpoint.replace(/\/schedule\/?$/, "/data-reports"), location.href);
      return request("PATCH", body, session(user), url);
    },
    attachment(user,id) {
      const url = new URL(endpoint,location.href);
      url.searchParams.set("social","1");
      url.searchParams.set("attachment",id);
      return request("GET",undefined,session(user),url);
    },
    social(user, body) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("social", "1");
      return request(body ? "PUT" : "GET", body, session(user), url);
    },
    plaza(user, body) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("plaza", "1");
      return request(body ? "PUT" : "GET", body, session(user), url);
    },
    // Scholar Publish: GET lists my works; PUT { action, … } posts a work, a new version or a comment.
    archive(user, body) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("archive", "1");
      return request(body ? "PUT" : "GET", body, session(user), url, body?.content ? 90000 : 10000);
    },
    // Upload one image or PDF for a Plaza post; the server runs the AI safety review first.
    plazaUpload(user, { name, mimeType, content }) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("plaza", "1");
      url.searchParams.set("upload", "1");
      return request("PUT", { name, mimeType, content }, session(user), url, 65000);
    },
    plazaSearch(user, { query = "", course = "" } = {}) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("plaza", "1");
      if (query) url.searchParams.set("q", String(query).slice(0, 160));
      if (course) url.searchParams.set("course", String(course).slice(0, 80));
      return request("GET", undefined, session(user), url);
    },
    rename(user, name) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("name", "1");
      return request("PUT", { name }, session(user), url);
    },
    nameAccount(user) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("name", "1");
      return request("GET", null, session(user), url);
    },
    async profile(user, profile) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("profile", "1");
      if (profile) {
        queueProfile(user, profile);
        const result = await request("PUT", { profile }, session(user), url);
        clearQueuedProfile(user);
        return result;
      }
      const queued = queuedProfile(user);
      if (queued) {
        await request("PUT", { profile: queued }, session(user), url);
        clearQueuedProfile(user);
        return { profile: queued };
      }
      return request("GET", null, session(user), url);
    },
    async profileAvatar(user, avatarUrl, { onlyIfMissing = false } = {}) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("profile", "1");
      return request("PUT", {
        avatarUrl: String(avatarUrl || ""),
        onlyIfMissing: Boolean(onlyIfMissing),
      }, session(user), url);
    },
    points(user) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("points", "1");
      return request("GET", null, session(user), url);
    },
    card(user, tier, { buy = false, use = false } = {}) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("card", "1");
      return request(tier ? "POST" : "GET", tier ? { tier, ...(buy ? { buy: true } : {}), ...(use ? { use: true } : {}) } : null, session(user), url);
    },
    googleCalendar(user, { disconnect = false, authCode = "" } = {}) {
      const url = new URL(endpoint, location.href);
      url.searchParams.set("gcal", "1");
      if (authCode) return request("POST", { authCode }, session(user), url);
      return request(disconnect ? "DELETE" : "GET", null, session(user), url);
    },
    preview,
    previewAction(action) {
      if (!preview) throw new Error("Preview controls only work on localhost.");
      const url = new URL(endpoint, location.href);
      url.searchParams.set("preview", action);
      return request("POST", {}, previewToken, url);
    },
    billing(user, body) {
      if (!billingEndpoint) throw new Error("Points checkout is not configured.");
      return request(body ? "POST" : "GET", body, session(user), billingEndpoint);
    },
    update(user, term, before, after) {
      enqueue(user, term, serialize(before), serialize(after), sectionKey);
      return sync(user, { [term]: before });
    },
    updateCalendar(user, before, after) {
      enqueue(user, calendarTerm, before, after, (event) => event.id);
      return sync(user);
    },
  };
})();
