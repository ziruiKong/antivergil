// Page overlay. Injected only when the user asks ("Find course codes on this page"),
// through activeTab + scripting. Isolated in a closed Shadow DOM; reads visible text once,
// sends only the candidate codes to the extension's own background, never to a server.
(() => {
  const HOST_ID = "vergil-extension-overlay";
  const existing = document.getElementById(HOST_ID);
  if (existing) { existing.remove(); return; } // second click toggles it off

  // Same pattern as extractCodes() in src/lib/search.js (classic scripts cannot import modules).
  const pattern = /\b([A-Z]{2,5})[  ]?([A-Z]{1,2})?[  ]?(\d{4})([A-Z]?)\b/g;
  const text = (document.body?.innerText || "").slice(0, 400000);
  const candidates = new Set();
  for (const m of text.matchAll(pattern)) {
    candidates.add(`${m[1]} ${m[2] || ""}${m[3]}${m[4] || ""}`);
    if (candidates.size >= 60) break;
  }

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText = "all:initial;position:fixed;z-index:2147483647;right:16px;bottom:16px;";
  const root = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `
    :host { all: initial; }
    .panel { --bg:#FFFFFF; --bg2:#F0F2F5; --text:#17191C; --muted:#717780; --border:#E3E6EA; --accent:#6588B5;
      width: 320px; max-height: 420px; display: flex; flex-direction: column; overflow: hidden;
      font: 13px/1.45 Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: 10px;
      box-shadow: 0 8px 24px rgba(23,25,28,.12); }
    @media (prefers-color-scheme: dark) { .panel { --bg:#1C1F24; --bg2:#252930; --text:#F1F3F5; --muted:#959BA5; --border:#30353D; --accent:#89A9D1; box-shadow: 0 8px 24px rgba(0,0,0,.4); } }
    header { display: flex; align-items: center; gap: 8px; padding: 8px 8px 8px 12px; border-bottom: 1px solid var(--border); }
    header strong { flex: 1; font-weight: 600; }
    ul { list-style: none; margin: 0; padding: 0; overflow: auto; }
    li + li { border-top: 1px solid var(--border); }
    button { font: inherit; color: inherit; }
    .row { all: unset; box-sizing: border-box; display: grid; gap: 2px; width: 100%; padding: 8px 12px; cursor: pointer; }
    .row:hover, .row:focus-visible { background: var(--bg2); }
    .code { font: 600 13px "Geist Mono", ui-monospace, "SF Mono", Consolas, monospace; }
    .title, .meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .meta, .empty { color: var(--muted); font-size: 12px; }
    .empty { padding: 12px; }
    .close { all: unset; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; cursor: pointer; color: var(--muted); }
    .close:hover, .close:focus-visible { background: var(--bg2); color: var(--text); }
    .mark { width: 8px; height: 8px; border-radius: 2px; background: var(--accent); }
  `;
  const panel = document.createElement("section");
  panel.className = "panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Vergil course codes");
  const header = document.createElement("header");
  const mark = document.createElement("span");
  mark.className = "mark";
  const title = document.createElement("strong");
  title.textContent = "Vergil · scanning…";
  const close = document.createElement("button");
  close.className = "close";
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  // Lucide "x" icon.
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round" })) svg.setAttribute(k, String(v));
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M18 6 6 18M6 6l12 12");
  svg.append(path);
  close.append(svg);
  close.addEventListener("click", () => host.remove());
  header.append(mark, title, close);
  const list = document.createElement("ul");
  panel.append(header, list);
  root.append(style, panel);
  document.documentElement.append(host);

  const empty = (message) => {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = message;
    list.replaceChildren(p);
  };

  if (!candidates.size) {
    title.textContent = "Vergil · no course codes";
    empty("No course codes like “COMS W4111” were found in this page's text.");
    return;
  }

  chrome.runtime.sendMessage({ type: "match-codes", codes: [...candidates] }, (response) => {
    if (chrome.runtime.lastError || !response || response.error) {
      title.textContent = "Vergil · unavailable";
      empty(response?.error || "Course data is not available right now.");
      return;
    }
    const { matches, term } = response;
    title.textContent = `Vergil · ${matches.length} ${matches.length === 1 ? "course" : "courses"} found`;
    if (!matches.length) {
      empty(`Found ${candidates.size} code-like ${candidates.size === 1 ? "string" : "strings"}, but none match a ${term} course.`);
      return;
    }
    list.replaceChildren(...matches.map((match) => {
      const li = document.createElement("li");
      const row = document.createElement("button");
      row.type = "button";
      row.className = "row";
      const code = document.createElement("span");
      code.className = "code";
      code.textContent = match.code;
      const name = document.createElement("span");
      name.className = "title";
      name.textContent = match.title || "Title unknown";
      const meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = `${term} · ${match.sections} ${match.sections === 1 ? "section" : "sections"} · open in side panel`;
      row.append(code, name, meta);
      row.addEventListener("click", () => {
        chrome.runtime.sendMessage({ type: "open-side-panel", query: match.code }, (result) => {
          if (chrome.runtime.lastError || !result?.opened) meta.textContent = "Click the Vergil toolbar icon to see this course.";
        });
      });
      li.append(row);
      return li;
    }));
  });
})();
