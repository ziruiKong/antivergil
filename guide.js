/* Antivergil Guide: an index of recipes plus one detail page per feature.
   Content lives in guide-data.js (window.ANTIVERGIL_GUIDE). Routes: /guide/, /guide/?category=Lab, /guide/?r=slug */
(() => {
  const data = window.ANTIVERGIL_GUIDE;
  const app = document.getElementById("guide-app");
  if (!data || !app) return;
  const items = data.items;
  const bySlug = Object.fromEntries(items.map((it) => [it.slug, it]));
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Tiny inline markup: **bold**, `code`, [[Key]] for keys, [text](/url) for links.
  const md = (s) => {
    const codes = [];
    return esc(s)
      .replace(/`(.+?)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[\s(“])\*([^*\s][^*]*?)\*/g, "$1<em>$2</em>")
      .replace(/\[\[(.+?)\]\]/g, "<kbd>$1</kbd>")
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${u}"${u.startsWith("/guide/") ? " data-nav" : ""}>${t}</a>`)
      .replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  };
  const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const url = (params) => {
    const q = new URLSearchParams(params).toString();
    return "/guide/" + (q ? "?" + q : "");
  };
  const tags = (cats) => `<div class="gd-tags">${cats.map((c) => `<a class="gd-tag" href="${url({ category: c })}" data-nav>${esc(c)}</a>`).join("")}</div>`;
  const card = (it) => `<a class="gd-card" href="${url({ r: it.slug })}" data-nav>
      ${it.img ? `<div class="gd-card-art" style="background-image:url('${esc(it.img)}')"></div>` : `<div class="gd-card-art is-type"><span>${esc(it.mark || it.title.slice(0, 2))}</span></div>`}
      <div class="gd-card-body"><h3>${esc(it.title)}</h3><p>${esc(it.summary)}</p></div></a>`;

  const state = { q: "", cat: "All" };

  function renderIndex(params) {
    state.cat = params.get("category") || "All";
    document.title = "Guide · Antivergil";
    const counts = {};
    items.forEach((it) => it.cats.forEach((c) => (counts[c] = (counts[c] || 0) + 1)));
    app.innerHTML = `<div class="gd-fade">
      <header class="gd-head"><h1>${esc(data.title)}</h1><p>${esc(data.subtitle)}</p></header>
      <div class="gd-tools">
        <label class="gd-search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="gd-q" type="search" placeholder="Search the guide…" autocomplete="off" value="${esc(state.q)}"><kbd>/</kbd></label>
      </div>
      <div class="gd-chips" role="tablist" aria-label="Filter by category">
        ${["All", ...data.categories].map((c) => `<button class="gd-chip${c === state.cat ? " on" : ""}" data-cat="${esc(c)}">${esc(c)}<b>${c === "All" ? items.length : counts[c] || 0}</b></button>`).join("")}
      </div>
      <div id="gd-featured-wrap"></div>
      <div class="gd-list-head"><h2 id="gd-list-title">All guides</h2><span id="gd-count"></span></div>
      <div class="gd-table">
        <div class="gd-row-head"><span>Guide</span><span>Categories</span><span>Where</span><span>Access</span></div>
        <div id="gd-rows"></div>
      </div>
      <p class="gd-foot">${esc(data.footer)}</p></div>`;
    const input = app.querySelector("#gd-q");
    input.addEventListener("input", () => { state.q = input.value; paint(); });
    app.querySelectorAll(".gd-chip").forEach((b) => b.addEventListener("click", () => {
      state.cat = b.dataset.cat;
      app.querySelectorAll(".gd-chip").forEach((x) => x.classList.toggle("on", x === b));
      history.replaceState(null, "", state.cat === "All" ? url({}) : url({ category: state.cat }));
      paint();
    }));
    paint();
  }

  function paint() {
    const q = state.q.trim().toLowerCase();
    const list = items.filter((it) => (state.cat === "All" || it.cats.includes(state.cat))
      && (!q || it.search.includes(q)));
    const showFeatured = !q && state.cat === "All";
    document.getElementById("gd-featured-wrap").innerHTML = showFeatured
      ? `<div class="gd-featured">${items.filter((it) => it.featured).slice(0, 6).map(card).join("")}</div>` : "";
    document.getElementById("gd-list-title").textContent = state.cat === "All" ? (q ? "Results" : "All guides") : state.cat;
    document.getElementById("gd-count").textContent = `${list.length} guide${list.length === 1 ? "" : "s"}`;
    document.getElementById("gd-rows").innerHTML = list.length ? list.map((it) => `<a class="gd-row" href="${url({ r: it.slug })}" data-nav>
        <span><strong>${esc(it.title)}</strong><small>${esc(it.summary)}</small></span>
        <span class="gd-tags">${it.cats.map((c) => `<span class="gd-tag">${esc(c)}</span>`).join("")}</span>
        <span class="gd-route">${esc(it.route)}</span>
        <span class="gd-access">${esc(it.access)}</span></a>`).join("")
      : `<div class="gd-empty">Nothing matches “${esc(state.q)}”. Try a page name like Lab, Plaza or Calendar.</div>`;
  }

  function block(b) {
    if (typeof b === "string") return `<p>${md(b)}</p>`;
    if (b.h3) return `<h3>${md(b.h3)}</h3>`;
    if (b.steps) return `<ol class="gd-steps">${b.steps.map((s) => `<li>${md(s)}</li>`).join("")}</ol>`;
    if (b.list) return `<ul>${b.list.map((s) => `<li>${md(s)}</li>`).join("")}</ul>`;
    if (b.tip) return `<div class="gd-tip"><b>Tip</b> · ${md(b.tip)}</div>`;
    if (b.note) return `<div class="gd-tip"><b>Note</b> · ${md(b.note)}</div>`;
    if (b.table) return `<table class="gd-dtable"><thead><tr>${b.table[0].map((h) => `<th>${md(h)}</th>`).join("")}</tr></thead>
      <tbody>${b.table.slice(1).map((r) => `<tr>${r.map((c) => `<td>${md(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    if (b.faq) return `<div class="gd-faq">${b.faq.map(([q, a]) => `<details><summary>${md(q)}</summary><p>${md(a)}</p></details>`).join("")}</div>`;
    return "";
  }

  function renderDetail(it) {
    document.title = `${it.title} · Antivergil Guide`;
    const secs = it.sections.map((s) => ({ ...s, id: slugify(s.h) }));
    const i = items.indexOf(it);
    const prev = items[(i - 1 + items.length) % items.length];
    const next = items[(i + 1) % items.length];
    const related = (it.related || []).map((s) => bySlug[s]).filter(Boolean).slice(0, 3);
    app.innerHTML = `<article class="gd-detail gd-fade">
      <a class="gd-back" href="${url({})}" data-nav>← All guides</a>
      <header class="gd-dhead">
        ${tags(it.cats)}
        <h1>${esc(it.title)}</h1>
        <p class="gd-lede">${md(it.lede || it.summary)}</p>
        <ul class="gd-meta">
          <li><b>Where</b><span>${esc(it.route)}</span></li>
          <li><b>Access</b><span>${esc(it.access)}</span></li>
          <li><b>Reading time</b><span>${Math.max(2, Math.round(JSON.stringify(it.sections).split(/\s+/).length / 210))} min</span></li>
          <li><b>Updated</b><span>${esc(it.updated || data.updated)}</span></li>
        </ul>
        <div class="gd-dactions">${it.open ? `<a class="gd-btn" href="${esc(it.open)}">Open ${esc(it.openLabel || it.title)}</a>` : ""}<a class="gd-btn ghost" href="${url({})}" data-nav>Browse the guide</a></div>
      </header>
      ${it.img ? `<figure class="gd-shot"><img src="${esc(it.img)}" alt="${esc(it.imgAlt || it.title)}" loading="lazy" decoding="async"></figure>` : ""}
      <div class="gd-layout">
        <div class="gd-article">${secs.map((s) => `<section id="${s.id}"><h2>${md(s.h)}</h2>${s.body.map(block).join("")}</section>`).join("")}
          <nav class="gd-pager"><a href="${url({ r: prev.slug })}" data-nav><small>Previous</small>${esc(prev.title)}</a><a href="${url({ r: next.slug })}" data-nav><small>Next</small>${esc(next.title)}</a></nav>
        </div>
        <aside class="gd-toc"><h4>On this page</h4>${secs.map((s) => `<a href="#${s.id}" data-id="${s.id}">${esc(s.h)}</a>`).join("")}
          <div class="gd-helpful">Was this page helpful?<div><button data-vote="up">Yes</button><button data-vote="down">No</button></div></div>
        </aside>
      </div>
      ${related.length ? `<section class="gd-related"><h2>Related guides</h2><div class="gd-featured">${related.map(card).join("")}</div></section>` : ""}
    </article>`;
    // Scroll-spy for the table of contents.
    const links = [...app.querySelectorAll(".gd-toc a[data-id]")];
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) links.forEach((a) => a.classList.toggle("on", a.dataset.id === e.target.id));
      });
    }, { rootMargin: "-90px 0px -70% 0px" });
    app.querySelectorAll(".gd-article section").forEach((s) => spy.observe(s));
    const key = "antivergil-guide-vote";
    let votes = {};
    try { votes = JSON.parse(localStorage.getItem(key) || "{}"); } catch {}
    app.querySelectorAll("[data-vote]").forEach((b) => {
      b.classList.toggle("on", votes[it.slug] === b.dataset.vote);
      b.addEventListener("click", () => {
        votes[it.slug] = b.dataset.vote;
        try { localStorage.setItem(key, JSON.stringify(votes)); } catch {}
        app.querySelectorAll("[data-vote]").forEach((x) => x.classList.toggle("on", x === b));
      });
    });
  }

  function route() {
    const params = new URLSearchParams(location.search);
    const it = bySlug[params.get("r")];
    if (it) renderDetail(it); else renderIndex(params);
    if (!location.hash) window.scrollTo(0, 0);
  }

  items.forEach((it) => {
    it.search = [it.title, it.summary, it.route, ...it.cats, JSON.stringify(it.sections)].join(" ").toLowerCase();
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-nav]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    history.pushState(null, "", a.getAttribute("href"));
    route();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/input|textarea/i.test(document.activeElement?.tagName || "")) {
      const q = document.getElementById("gd-q");
      if (q) { e.preventDefault(); q.focus(); }
    }
  });
  window.addEventListener("popstate", route);
  route();
})();
