// Scholar paper lists ("Most cited" / "Latest") and journal lookups, fetched on the server and stored.
//
// Visitors' browsers used to call OpenAlex directly. Without a key OpenAlex allows only a small daily
// budget per IP address, so a busy network could empty the lists for everyone on it. Now:
//   1. The browser asks /api/scholar-papers.
//   2. A stored answer is returned while it is fresh (lists: 1–7 days, journals: 3 days).
//   3. Otherwise the server fetches OpenAlex (with OPENALEX_API_KEY when set). If OpenAlex fails,
//      paper lists fall back to Crossref; if that fails too, the last stored answer is returned.
//   4. A daily job (scholar-refresh) re-fetches stale entries that people still open.
//
// The store is passed in (get/put/touch), so the local dev server can use memory instead of SQL.

const OA = "https://api.openalex.org";
const CROSSREF = "https://api.crossref.org";
const UA = "AntivergilScholar/1.0 (+https://antivergil.cc)";

export const FRESH_MS = { key: 7 * 864e5, new: 864e5, sources: 3 * 864e5 };
const PAPER_SELECT = "id,doi,display_name,publication_year,publication_date,type,cited_by_count,authorships,primary_location,open_access";
const SOURCE_SELECT = "id,display_name,issn_l,issn,host_organization_name,works_count,summary_stats,is_oa,is_in_doaj,homepage_url,apc_usd,topics";

export class LimitError extends Error {
  constructor(message = "Paper index limit reached") { super(message); this.limit = true; }
}

const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const clean = (value, max = 400) => String(value || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, max);

async function getJson(url, { timeout = 12000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: controller.signal });
    if (response.status === 429) throw new LimitError();
    if (!response.ok) throw new Error(`${new URL(url).host} ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function oaUrl(path, params) {
  const search = new URLSearchParams(params);
  const key = globalThis.process?.env?.OPENALEX_API_KEY;
  if (key) search.set("api_key", key);
  return `${OA}/${path}?${search}`;
}

// Keep only the fields the page shows, so stored rows stay small.
function slimWork(w) {
  const src = w.primary_location?.source;
  return {
    id: w.id,
    doi: w.doi || null,
    display_name: clean(w.display_name, 500),
    publication_year: w.publication_year || null,
    publication_date: w.publication_date || null,
    type: w.type || null,
    cited_by_count: w.cited_by_count || 0,
    authorships: (w.authorships || []).slice(0, 2).map((a) => ({ author: { display_name: a.author?.display_name || "" } })),
    primary_location: {
      landing_page_url: w.primary_location?.landing_page_url || null,
      version: w.primary_location?.version || null,
      source: src ? { id: src.id || null, display_name: src.display_name || "", type: src.type || null } : null,
    },
    open_access: { oa_url: w.open_access?.oa_url || null },
    ...(w._if != null ? { _if: w._if } : {}),
  };
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((w) => {
    const t = (w.display_name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!t || seen.has(t)) return false;
    seen.add(t);
    return true;
  });
}

async function openAlexPapers(kind, q) {
  const get = (filter, n = 25) => getJson(oaUrl("works", { search: q, filter, "per-page": String(n), select: PAPER_SELECT })).then((j) => j.results || []);
  let list;
  if (kind === "key") {
    list = dedupe(await get("cited_by_count:>80")).sort((a, b) => b.cited_by_count - a.cited_by_count);
  } else {
    // Latest: relevant work of the last few months from established venues and recognised preprint servers.
    const base = `to_publication_date:${day(0)},is_paratext:false,is_retracted:false,language:en,type:article|preprint|review|conference-paper`;
    const [core, pre] = await Promise.all([
      get(`${base},from_publication_date:${day(120)},primary_location.source.is_core:true`, 15),
      get(`${base},from_publication_date:${day(60)},type:preprint`, 20),
    ]);
    const preprints = pre.filter((w) => {
      const src = w.primary_location?.source?.display_name || "";
      return src && !/zenodo|figshare|preprints.org|research square/i.test(src);
    });
    list = dedupe([...core, ...preprints]).sort((x, y) => (y.publication_date || "").localeCompare(x.publication_date || ""));
  }
  list = list.slice(0, 8);
  // Journal standing: OpenAlex's two-year mean citedness (an impact-factor-like number).
  const ids = [...new Set(list.filter((w) => w.primary_location?.source?.type === "journal").map((w) => w.primary_location.source.id.split("/").pop()))];
  if (ids.length) {
    try {
      const j = await getJson(oaUrl("sources", { filter: `openalex:${ids.join("|")}`, "per-page": "50", select: "id,summary_stats" }));
      const stats = Object.fromEntries((j.results || []).map((x) => [x.id, x.summary_stats?.["2yr_mean_citedness"]]));
      list.forEach((w) => { const id = w.primary_location?.source?.id; if (stats[id] != null) w._if = stats[id]; });
    } catch {
      // Standing is optional; the list is still useful without it.
    }
  }
  return list.map(slimWork);
}

// Crossref fallback: same shape as OpenAlex works, so the page renders either.
function crossrefWork(item) {
  const parts = item.published?.["date-parts"]?.[0] || item.posted?.["date-parts"]?.[0] || item.issued?.["date-parts"]?.[0] || [];
  const [y, m, d] = parts;
  const date = y ? `${y}-${String(m || 1).padStart(2, "0")}-${String(d || 1).padStart(2, "0")}` : null;
  const type = item.type === "posted-content" ? "repository" : item.type === "proceedings-article" ? "conference" : item.type === "journal-article" ? "journal" : null;
  const doi = item.DOI ? `https://doi.org/${item.DOI}` : null;
  return {
    id: doi || item.URL,
    doi,
    display_name: clean(item.title?.[0], 500),
    publication_year: y || null,
    publication_date: date,
    type: item.type === "posted-content" ? "preprint" : "article",
    cited_by_count: item["is-referenced-by-count"] || 0,
    authorships: (item.author || []).slice(0, 2).map((a) => ({ author: { display_name: clean([a.given, a.family].filter(Boolean).join(" ") || a.name, 120) } })),
    primary_location: {
      landing_page_url: item.URL || doi,
      version: null,
      source: { id: null, display_name: clean(item["container-title"]?.[0], 200), type },
    },
    open_access: { oa_url: null },
  };
}

async function crossrefPapers(kind, q) {
  const params = new URLSearchParams({
    query: q,
    rows: "60",
    select: "DOI,URL,title,author,container-title,issued,published,posted,is-referenced-by-count,type",
  });
  const types = kind === "key" ? ["journal-article", "proceedings-article"] : ["journal-article", "proceedings-article", "posted-content"];
  const filters = types.map((t) => `type:${t}`);
  if (kind === "new") filters.push(`from-pub-date:${day(120)}`, `until-pub-date:${day(0)}`);
  params.set("filter", filters.join(","));
  const j = await getJson(`${CROSSREF}/works?${params}`, { timeout: 15000 });
  let list = dedupe((j.message?.items || []).map(crossrefWork).filter((w) => w.display_name));
  list = kind === "key"
    ? list.filter((w) => w.cited_by_count > 0).sort((a, b) => b.cited_by_count - a.cited_by_count)
    : list.sort((x, y) => (y.publication_date || "").localeCompare(x.publication_date || ""));
  return list.slice(0, 8);
}

// Journal finder: a pass-through of OpenAlex /sources with only the parameters the page uses.
const SOURCE_PARAMS = new Set(["filter", "search", "sort", "per-page"]);
export function sourcesQuery(raw) {
  const input = new URLSearchParams(raw || "");
  const out = new URLSearchParams();
  for (const [k, v] of input) if (SOURCE_PARAMS.has(k)) out.set(k, v.slice(0, 300));
  out.set("select", SOURCE_SELECT);
  if (!out.has("per-page")) out.set("per-page", "20");
  return out.toString();
}

async function openAlexSources(query) {
  const j = await getJson(oaUrl("sources", Object.fromEntries(new URLSearchParams(query))));
  return { meta: { count: j.meta?.count ?? (j.results || []).length }, results: j.results || [] };
}

export const cacheKey = (kind, query) => `${kind}|${query.toLowerCase().replace(/\s+/g, " ").trim()}`;

export function normaliseRequest(kind, query) {
  if (!["key", "new", "sources"].includes(kind)) return null;
  const q = kind === "sources" ? sourcesQuery(query) : String(query || "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!q) return null;
  return { kind, query: q, key: cacheKey(kind, q) };
}

// Fetch fresh data for one request. Returns { payload, source }.
export async function fetchFresh({ kind, query }) {
  if (kind === "sources") return { payload: await openAlexSources(query), source: "openalex" };
  try {
    return { payload: await openAlexPapers(kind, query), source: "openalex" };
  } catch (error) {
    try {
      const list = await crossrefPapers(kind, query);
      if (list.length) return { payload: list, source: "crossref" };
    } catch {
      // Fall through to the original error.
    }
    throw error;
  }
}

/**
 * Answer one request from the store, refreshing it when stale.
 * store: { get(key) -> {payload, source, fetchedAt} | null, put(key, row), touch(key) }
 */
export async function answer(store, request, { now = Date.now() } = {}) {
  const row = await store.get(request.key);
  const fresh = row && now - new Date(row.fetchedAt).getTime() < FRESH_MS[request.kind];
  if (fresh) {
    await store.touch(request.key);
    return { ...row, stale: false };
  }
  try {
    const { payload, source } = await fetchFresh(request);
    const stored = { kind: request.kind, query: request.query, payload, source, fetchedAt: new Date(now).toISOString() };
    await store.put(request.key, stored);
    return { ...stored, stale: false };
  } catch (error) {
    if (row) {
      await store.touch(request.key);
      return { ...row, stale: true };
    }
    throw error;
  }
}

// SQL-backed store for Netlify Database.
export function sqlStore(sql) {
  return {
    async get(key) {
      const [row] = await sql`SELECT kind, query, payload, source, fetched_at FROM scholar_cache WHERE key = ${key}`;
      return row ? { kind: row.kind, query: row.query, payload: row.payload, source: row.source, fetchedAt: new Date(row.fetched_at).toISOString() } : null;
    },
    async put(key, row) {
      await sql`INSERT INTO scholar_cache (key, kind, query, payload, source, fetched_at, hits, last_hit_at)
        VALUES (${key}, ${row.kind}, ${row.query}, ${JSON.stringify(row.payload)}::jsonb, ${row.source}, ${row.fetchedAt}, 1, now())
        ON CONFLICT (key) DO UPDATE SET payload = excluded.payload, source = excluded.source, fetched_at = excluded.fetched_at,
          hits = scholar_cache.hits + 1, last_hit_at = now()`;
    },
    async touch(key) {
      await sql`UPDATE scholar_cache SET hits = hits + 1, last_hit_at = now() WHERE key = ${key}`;
    },
  };
}

// Daily job: re-fetch stale entries people opened in the last 30 days, most-opened first, and drop
// entries nobody has opened for 60 days. Keeps well inside OpenAlex's daily budget.
export async function refreshStale(sql, { max = 160, concurrency = 3, budgetMs = 20000 } = {}) {
  const started = Date.now();
  await sql`DELETE FROM scholar_cache WHERE last_hit_at < now() - interval '60 days'`;
  const rows = await sql`SELECT key, kind, query, fetched_at FROM scholar_cache
    WHERE last_hit_at > now() - interval '30 days'
    ORDER BY hits DESC, fetched_at ASC LIMIT ${max * 2}`;
  const due = rows.filter((r) => Date.now() - new Date(r.fetched_at).getTime() > FRESH_MS[r.kind] * 0.8).slice(0, max);
  const report = { due: due.length, refreshed: 0, failed: 0, limited: false };
  let index = 0;
  async function worker() {
    while (index < due.length && !report.limited && Date.now() - started < budgetMs) {
      const r = due[index++];
      try {
        const { payload, source } = await fetchFresh({ kind: r.kind, query: r.query });
        await sql`UPDATE scholar_cache SET payload = ${JSON.stringify(payload)}::jsonb, source = ${source}, fetched_at = now() WHERE key = ${r.key}`;
        report.refreshed += 1;
      } catch (error) {
        report.failed += 1;
        if (error?.limit) report.limited = true;
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return report;
}
