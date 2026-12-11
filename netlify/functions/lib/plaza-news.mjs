import { createHash } from "node:crypto";

// Plaza news channels. Every source is a public feed, API or page that allows automated
// reading. news.columbia.edu blocks automated clients, so Columbia coverage comes from the
// Spectator, the CS department feed and the Mailman School's news page instead.
const USER_AGENT = "AntivergilNewsBot/1.0 (+https://antivergil.cc)";
const FETCH_TIMEOUT_MS = 7000;

export const NEWS_CHANNELS = [
  { key: "columbia", label: "Columbia", hint: "Student press, schools and departments", keepDays: 21, limit: 80 },
  { key: "nyc", label: "New York", hint: "The city around campus", keepDays: 3, limit: 50 },
  { key: "world", label: "World", hint: "International headlines", keepDays: 2, limit: 60 },
  { key: "chinese", label: "中文", hint: "中文国际新闻", keepDays: 3, limit: 60 },
  { key: "politics", label: "Politics", hint: "US politics and policy", keepDays: 3, limit: 40 },
  { key: "opinion", label: "Opinion", hint: "Columns and commentary", keepDays: 3, limit: 40 },
  { key: "tech", label: "Tech", hint: "Hacker News and tech press", keepDays: 3, limit: 70 },
  { key: "science", label: "Science", hint: "Research and discoveries", keepDays: 10, limit: 60 },
  { key: "space", label: "Space", hint: "Astronomy and spaceflight", keepDays: 10, limit: 30 },
  { key: "climate", label: "Climate", hint: "Climate and the environment", keepDays: 7, limit: 50 },
  { key: "research", label: "Research", hint: "Journals and academic magazines across fields", keepDays: 14, limit: 120 },
  { key: "education", label: "Education", hint: "Schools, universities and students", keepDays: 7, limit: 40 },
  { key: "health", label: "Health", hint: "Medicine and public health", keepDays: 7, limit: 50 },
  { key: "food", label: "Food", hint: "Cooking, restaurants and NYC eating", keepDays: 7, limit: 40 },
  { key: "business", label: "Business", hint: "Markets and the economy", keepDays: 3, limit: 50 },
  { key: "money", label: "Money", hint: "Personal finance", keepDays: 7, limit: 30 },
  { key: "culture", label: "Culture", hint: "Arts, books, film and music", keepDays: 5, limit: 50 },
  { key: "film", label: "Film", hint: "Movies and reviews", keepDays: 5, limit: 40 },
  { key: "games", label: "Games", hint: "Video games", keepDays: 5, limit: 25 },
  { key: "travel", label: "Travel", hint: "Trips and places", keepDays: 10, limit: 35 },
  { key: "sports", label: "Sports", hint: "Games and athletes", keepDays: 3, limit: 50 },
];

export const NEWS_SOURCES = [
  { id: "spectator", channel: "columbia", name: "Columbia Spectator", type: "rss", url: "https://www.columbiaspectator.com/arc/outboundfeeds/rss/?outputType=xml", max: 25 },
  { id: "bwog", channel: "columbia", name: "Bwog", type: "rss", url: "https://bwog.com/feed/", max: 15 },
  { id: "columbia-climate", channel: "columbia", name: "Columbia Climate School", type: "rss", url: "https://news.climate.columbia.edu/feed/", max: 10 },
  { id: "columbia-cs", channel: "columbia", name: "Columbia CS", type: "rss", url: "https://www.cs.columbia.edu/feed/", max: 10 },
  { id: "columbia-mailman", channel: "columbia", name: "Columbia Public Health", type: "mailman", url: "https://www.publichealth.columbia.edu/news", max: 12 },
  { id: "cjr", channel: "columbia", name: "Columbia Journalism Review", type: "rss", url: "https://www.cjr.org/feed", max: 10 },
  { id: "nyt-nyregion", channel: "nyc", name: "NYT New York", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/NYRegion.xml", max: 25 },
  { id: "gothamist", channel: "nyc", name: "Gothamist", type: "rss", url: "https://gothamist.com/feed", max: 25 },
  { id: "bbc-world", channel: "world", name: "BBC World", type: "rss", url: "https://feeds.bbci.co.uk/news/world/rss.xml", max: 20 },
  { id: "guardian-world", channel: "world", name: "The Guardian", type: "rss", url: "https://www.theguardian.com/world/rss", max: 20 },
  { id: "al-jazeera", channel: "world", name: "Al Jazeera", type: "rss", url: "https://www.aljazeera.com/xml/rss/all.xml", max: 20 },
  { id: "npr-world", channel: "world", name: "NPR World", type: "rss", url: "https://feeds.npr.org/1004/rss.xml", max: 15 },
  { id: "bbc-chinese", channel: "chinese", name: "BBC 中文", type: "rss", url: "https://feeds.bbci.co.uk/zhongwen/simp/rss.xml", max: 25 },
  { id: "nyt-chinese", channel: "chinese", name: "纽约时报中文网", type: "rss", url: "https://cn.nytimes.com/rss/", max: 25 },
  { id: "dw-chinese", channel: "chinese", name: "德国之声中文", type: "rss", url: "https://rss.dw.com/rdf/rss-chi-all", max: 25 },
  { id: "npr-politics", channel: "politics", name: "NPR Politics", type: "rss", url: "https://feeds.npr.org/1014/rss.xml", max: 25 },
  { id: "guardian-us-politics", channel: "politics", name: "Guardian US Politics", type: "rss", url: "https://www.theguardian.com/us-news/us-politics/rss", max: 25 },
  { id: "hacker-news", channel: "tech", name: "Hacker News", type: "hn", url: "https://hacker-news.firebaseio.com/v0/topstories.json", max: 25 },
  { id: "the-verge", channel: "tech", name: "The Verge", type: "rss", url: "https://www.theverge.com/rss/index.xml", max: 15 },
  { id: "techcrunch", channel: "tech", name: "TechCrunch", type: "rss", url: "https://techcrunch.com/feed/", max: 15 },
  { id: "ars-technica", channel: "tech", name: "Ars Technica", type: "rss", url: "https://feeds.arstechnica.com/arstechnica/index", max: 15 },
  { id: "mit-tech-review", channel: "tech", name: "MIT Technology Review", type: "rss", url: "https://www.technologyreview.com/feed/", max: 10 },
  { id: "npr-science", channel: "science", name: "NPR Science", type: "rss", url: "https://feeds.npr.org/1007/rss.xml", max: 15 },
  { id: "phys-org", channel: "science", name: "Phys.org", type: "rss", url: "https://phys.org/rss-feed/", max: 20 },
  { id: "quanta", channel: "science", name: "Quanta Magazine", type: "rss", url: "https://api.quantamagazine.org/feed/", max: 10 },
  // Research: journals and academic magazines, one or two per field.
  { id: "nature", channel: "research", name: "Nature", type: "rss", url: "https://www.nature.com/nature.rss", max: 10 },
  { id: "sciam", channel: "research", name: "Scientific American", type: "rss", url: "http://rss.sciam.com/ScientificAmerican-Global", max: 12 },
  { id: "new-scientist", channel: "research", name: "New Scientist", type: "rss", url: "https://www.newscientist.com/feed/home/", max: 10 },
  { id: "knowable", channel: "research", name: "Knowable Magazine", type: "rss", url: "https://knowablemagazine.org/rss", max: 10 },
  { id: "nautilus", channel: "research", name: "Nautilus", type: "rss", url: "https://nautil.us/feed/", max: 8 },
  { id: "physics-world", channel: "research", name: "Physics World", type: "rss", url: "https://physicsworld.com/feed/", max: 8 },
  { id: "cen", channel: "research", name: "C&EN", type: "rss", url: "https://cen.acs.org/feeds/rss/latestnews.xml", max: 8 },
  { id: "eos", channel: "research", name: "Eos (AGU)", type: "rss", url: "https://eos.org/feed", max: 8 },
  { id: "ieee-spectrum", channel: "research", name: "IEEE Spectrum", type: "rss", url: "https://spectrum.ieee.org/feeds/feed.rss", max: 10 },
  { id: "mit-news", channel: "research", name: "MIT News", type: "rss", url: "https://news.mit.edu/rss/research", max: 10 },
  { id: "the-conversation", channel: "research", name: "The Conversation", type: "rss", url: "https://theconversation.com/us/articles.atom", max: 12 },
  { id: "voxeu", channel: "research", name: "CEPR VoxEU", type: "rss", url: "https://cepr.org/rss/vox-content", max: 8 },
  { id: "apa", channel: "research", name: "American Psychological Association", type: "rss", url: "https://www.apa.org/news/psycport/psycport-rss.xml", max: 6 },
  { id: "aeon", channel: "research", name: "Aeon", type: "rss", url: "https://aeon.co/feed.rss", max: 8 },
  { id: "psyche", channel: "research", name: "Psyche", type: "rss", url: "https://psyche.co/feed", max: 8 },
  { id: "jstor-daily", channel: "research", name: "JSTOR Daily", type: "rss", url: "https://daily.jstor.org/feed/", max: 8 },
  { id: "foreign-affairs", channel: "research", name: "Foreign Affairs", type: "rss", url: "https://www.foreignaffairs.com/rss.xml", max: 8 },
  { id: "lawfare", channel: "research", name: "Lawfare", type: "rss", url: "https://www.lawfaremedia.org/feeds/articles", max: 6 },
  { id: "dezeen", channel: "research", name: "Dezeen", type: "rss", url: "https://www.dezeen.com/feed/", max: 8 },
  { id: "inside-higher-ed", channel: "research", name: "Inside Higher Ed", type: "rss", url: "https://www.insidehighered.com/rss.xml", max: 8 },
  { id: "nyt-health", channel: "health", name: "NYT Health", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Health.xml", max: 20 },
  { id: "stat", channel: "health", name: "STAT", type: "rss", url: "https://www.statnews.com/feed/", max: 15 },
  { id: "npr-health", channel: "health", name: "NPR Health", type: "rss", url: "https://feeds.npr.org/1128/rss.xml", max: 15 },
  { id: "nyt-business", channel: "business", name: "NYT Business", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml", max: 25 },
  { id: "nyt-arts", channel: "culture", name: "NYT Arts", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Arts.xml", max: 20 },
  { id: "guardian-culture", channel: "culture", name: "Guardian Culture", type: "rss", url: "https://www.theguardian.com/culture/rss", max: 20 },
  { id: "npr-arts", channel: "culture", name: "NPR Arts & Life", type: "rss", url: "https://feeds.npr.org/1008/rss.xml", max: 15 },
  { id: "nyt-opinion", channel: "opinion", name: "NYT Opinion", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Opinion.xml", max: 20 },
  { id: "guardian-opinion", channel: "opinion", name: "Guardian Opinion", type: "rss", url: "https://www.theguardian.com/commentisfree/rss", max: 20 },
  { id: "nasa", channel: "space", name: "NASA", type: "rss", url: "https://www.nasa.gov/news-release/feed/", max: 10 },
  { id: "space-com", channel: "space", name: "Space.com", type: "rss", url: "https://www.space.com/feeds/all", max: 20 },
  { id: "nyt-climate", channel: "climate", name: "NYT Climate", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Climate.xml", max: 20 },
  { id: "guardian-environment", channel: "climate", name: "Guardian Environment", type: "rss", url: "https://www.theguardian.com/environment/rss", max: 20 },
  { id: "inside-climate", channel: "climate", name: "Inside Climate News", type: "rss", url: "https://insideclimatenews.org/feed/", max: 10 },
  { id: "nyt-education", channel: "education", name: "NYT Education", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Education.xml", max: 15 },
  { id: "guardian-education", channel: "education", name: "Guardian Education", type: "rss", url: "https://www.theguardian.com/education/rss", max: 15 },
  { id: "npr-education", channel: "education", name: "NPR Education", type: "rss", url: "https://feeds.npr.org/1013/rss.xml", max: 10 },
  { id: "nyt-food", channel: "food", name: "NYT Food", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/DiningandWine.xml", max: 15 },
  { id: "guardian-food", channel: "food", name: "Guardian Food", type: "rss", url: "https://www.theguardian.com/food/rss", max: 15 },
  { id: "eater-ny", channel: "food", name: "Eater NY", type: "rss", url: "https://ny.eater.com/rss/index.xml", max: 10 },
  { id: "nyt-your-money", channel: "money", name: "NYT Your Money", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/YourMoney.xml", max: 15 },
  { id: "guardian-money", channel: "money", name: "Guardian Money", type: "rss", url: "https://www.theguardian.com/money/rss", max: 15 },
  { id: "nyt-movies", channel: "film", name: "NYT Movies", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Movies.xml", max: 20 },
  { id: "guardian-film", channel: "film", name: "Guardian Film", type: "rss", url: "https://www.theguardian.com/film/rss", max: 20 },
  { id: "guardian-games", channel: "games", name: "Guardian Games", type: "rss", url: "https://www.theguardian.com/games/rss", max: 10 },
  { id: "polygon", channel: "games", name: "Polygon", type: "rss", url: "https://www.polygon.com/rss/index.xml", max: 15 },
  { id: "nyt-travel", channel: "travel", name: "NYT Travel", type: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Travel.xml", max: 15 },
  { id: "guardian-travel", channel: "travel", name: "Guardian Travel", type: "rss", url: "https://www.theguardian.com/travel/rss", max: 20 },
  { id: "espn", channel: "sports", name: "ESPN", type: "rss", url: "https://www.espn.com/espn/rss/news", max: 25 },
  { id: "guardian-sport", channel: "sports", name: "Guardian Sport", type: "rss", url: "https://www.theguardian.com/sport/rss", max: 25 },
];

const channelByKey = new Map(NEWS_CHANNELS.map((channel) => [channel.key, channel]));

async function fetchText(url, accept = "*/*") {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: accept },
    redirect: "follow",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

const namedEntities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…" };
function decodeEntities(value) {
  return String(value || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
    if (code[0] === "#") {
      const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(point) && point > 0 && point < 0x110000 ? String.fromCodePoint(point) : "";
    }
    return namedEntities[code.toLowerCase()] ?? match;
  });
}

function stripTags(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<(script|style|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}

function plainText(value, maxLength) {
  // Some feeds entity-encode their HTML (&lt;iframe…), so strip tags again after decoding.
  const text = decodeEntities(stripTags(decodeEntities(stripTags(value))))
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

function cleanUrl(value, base) {
  if (!String(value || "").trim()) return "";
  try {
    const url = new URL(decodeEntities(String(value || "").trim()), base);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    if (url.hostname.endsWith("columbiaspectator.com")) url.protocol = "https:";
    return url.href;
  } catch {
    return "";
  }
}

function tagValue(block, name) {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return match ? match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : "";
}

function attrValue(block, name, attr) {
  const match = block.match(new RegExp(`<${name}\\s[^>]*${attr}="([^"]+)"`, "i"));
  return match ? match[1] : "";
}

function validDate(value) {
  const time = Date.parse(value || "");
  if (!Number.isFinite(time)) return null;
  // Ignore future dates beyond a small clock skew.
  return new Date(Math.min(time, Date.now() + 5 * 60000)).toISOString();
}

// Feeds often point at small thumbnails. Pick the widest media:content a feed offers, and
// ask known image CDNs for a larger size, so photos stay sharp on retina screens.
function widestMedia(block) {
  let best = "";
  let bestWidth = -1;
  for (const [tag] of block.matchAll(/<media:content\b[^>]*>/gi)) {
    const url = tag.match(/\surl="([^"]+)"/i)?.[1];
    if (!url || /\smedium="(?:video|audio)"/i.test(tag)) continue;
    const width = Number(tag.match(/\swidth="(\d+)"/i)?.[1]) || 0;
    if (width > bestWidth) { best = url; bestWidth = width; }
  }
  return best;
}

export function sharpImage(url) {
  if (!url) return "";
  return url
    .replace(/(\/\/ichef\.bbci\.co\.uk\/ace\/(?:standard|ws))\/\d{2,3}\//, "$1/976/")
    .replace(/(\/\/ichef\.bbci\.co\.uk\/news)\/\d{2,3}\//, "$1/976/")
    // Mailman (Drupal) image styles are tiny and token-checked; the original upload is a plain file.
    .replace(/(publichealth\.columbia\.edu\/sites\/default\/files)\/styles\/[^/]+\/public\/([^?#]+)(?:\?[^#]*)?/, "$1/$2")
    .replace(/(\/\/scx\d\.b-cdn\.net\/csz\/news)\/tmb\//, "$1/800a/")
    .replace(/(\/wp-content\/uploads\/[^?#]+?)-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp))/i, "$1$2");
}

// First real picture in a feed item's HTML (NPR quotes its src with ' and adds a tracking pixel).
function bodyImage(html) {
  for (const [, src] of String(html || "").matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi)) {
    if (!/(?:pixel|tracking|spacer|blank)\.(?:png|gif)|\/1x1\b/i.test(src)) return src;
  }
  return "";
}

export function parseFeed(xml, source) {
  const items = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const block of blocks) {
    const title = plainText(tagValue(block, "title"), 220);
    const link = cleanUrl(tagValue(block, "link") || attrValue(block, "link", "href") || tagValue(block, "guid"), source.url);
    if (!title || !link) continue;
    const descriptionHtml = tagValue(block, "description") || tagValue(block, "summary") || tagValue(block, "content:encoded") || tagValue(block, "content");
    let summary = plainText(descriptionHtml, 280);
    // Spectator descriptions are just the section name; use the article's first paragraph.
    if (summary.split(" ").length < 6) {
      const body = plainText(tagValue(block, "content:encoded"), 280);
      if (body) summary = body;
    }
    const image = cleanUrl(
      widestMedia(block) || attrValue(block, "media:thumbnail", "url")
      || attrValue(block, "enclosure", "url") || bodyImage(descriptionHtml) || bodyImage(tagValue(block, "content:encoded")),
      source.url,
    );
    items.push({
      title,
      url: link,
      summary,
      image: /\.(svg)(\?|$)/i.test(image) ? "" : sharpImage(image),
      author: plainText(tagValue(block, "dc:creator") || tagValue(block, "author"), 120),
      publishedAt: validDate(tagValue(block, "pubDate") || tagValue(block, "published") || tagValue(block, "updated") || tagValue(block, "dc:date")),
    });
    if (items.length >= source.max) break;
  }
  return items;
}

// The Mailman School news page has no feed, so read its story list from the HTML.
export function parseMailman(html, source) {
  const items = [];
  const matches = [...html.matchAll(/<h3><a href="(\/news\/[^"#?]+)">([\s\S]*?)<\/a><\/h3>/g)];
  for (const [index, match] of matches.entries()) {
    if (match[1].startsWith("/news/topics/")) continue;
    // Each story's summary and teaser image sit between its title and the next story.
    const rest = html.slice(match.index + match[0].length, matches[index + 1]?.index ?? match.index + 20000);
    const summary = plainText(rest.match(/field-name-field-summary[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/)?.[1] || "", 280);
    const image = rest.match(/data-srcset="([^"\s,]+)/)?.[1] || "";
    items.push({
      title: plainText(match[2], 220),
      url: cleanUrl(match[1], source.url),
      summary,
      image: sharpImage(cleanUrl(image, source.url)),
      author: "",
      publishedAt: null,
    });
    if (items.length >= source.max) break;
  }
  return items.filter((item) => item.title && item.url);
}

async function fetchHackerNews(source) {
  const ids = JSON.parse(await fetchText(source.url, "application/json")).slice(0, source.max);
  const stories = await Promise.all(ids.map(async (id) => {
    try {
      return JSON.parse(await fetchText(`https://hacker-news.firebaseio.com/v0/item/${Number(id)}.json`, "application/json"));
    } catch {
      return null;
    }
  }));
  return stories
    .filter((story) => story && story.type === "story" && !story.dead && !story.deleted && story.title)
    .map((story) => {
      const discussion = `https://news.ycombinator.com/item?id=${story.id}`;
      return {
        title: plainText(story.title, 220),
        url: cleanUrl(story.url, discussion) || discussion,
        summary: `${Number(story.score) || 0} points · ${Number(story.descendants) || 0} comments on Hacker News`,
        image: "",
        author: plainText(story.by, 120),
        publishedAt: story.time ? new Date(story.time * 1000).toISOString() : null,
        discussionUrl: discussion,
        score: Number(story.score) || 0,
      };
    });
}

export async function fetchSource(source) {
  if (source.type === "hn") return fetchHackerNews(source);
  if (source.type === "mailman") return parseMailman(await fetchText(source.url, "text/html"), source);
  return parseFeed(await fetchText(source.url, "application/rss+xml, application/xml, text/xml"), source);
}

// ---- Images for stories whose feed has none ----
// Hacker News links and some feeds carry no picture. Read the article page's share image
// (og:image, twitter:image or image_src), so every story that has a picture shows one.
const PAGE_IMAGE_TIMEOUT_MS = 4500;

function metaContent(html, pattern) {
  for (const [tag] of html.matchAll(/<(?:meta|link)\b[^>]*>/gi)) {
    if (!pattern.test(tag)) continue;
    const value = tag.match(/\s(?:content|href)\s*=\s*"([^"]+)"/i)?.[1] || tag.match(/\s(?:content|href)\s*=\s*'([^']+)'/i)?.[1];
    if (value) return value;
  }
  return "";
}

export function pageImage(html, base) {
  const head = String(html || "").slice(0, 400000);
  const raw = metaContent(head, /\s(?:property|name)\s*=\s*["'](?:og:image(?::secure_url|:url)?)["']/i)
    || metaContent(head, /\s(?:property|name)\s*=\s*["']twitter:image(?::src)?["']/i)
    || metaContent(head, /\srel\s*=\s*["']image_src["']/i);
  const url = cleanUrl(raw, base);
  // Skip site logos and icons standing in for a photo.
  if (!url || /\.(svg|ico)(\?|$)/i.test(url) || /(?:^|[/_-])(?:logo|favicon|default|placeholder|fallback|social[-_]?share|og[-_]?image)[^/]*$/i.test(new URL(url).pathname)) return "";
  return sharpImage(url);
}

async function fetchPageImage(url) {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      signal: AbortSignal.timeout(PAGE_IMAGE_TIMEOUT_MS),
    });
    if (!response.ok || !/html/i.test(response.headers.get("content-type") || "")) return "";
    return pageImage(await response.text(), response.url || url);
  } catch {
    return "";
  }
}

// Fill in pictures for items without one, a few pages at a time, until the budget runs out.
// Items for which `later(item)` is true (already stored, looked up before) wait behind new ones.
export async function fillMissingImages(items, { later = () => false, max = 150, concurrency = 12, budgetMs = 14000 } = {}) {
  const missing = items.filter((item) => !item.image && item.url);
  const queue = [...missing.filter((item) => !later(item)), ...missing.filter((item) => later(item))].slice(0, max);
  const deadline = Date.now() + budgetMs;
  let found = 0;
  const worker = async () => {
    while (queue.length && Date.now() < deadline) {
      const item = queue.shift();
      const image = await fetchPageImage(item.url);
      if (image) { item.image = image; found += 1; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  return found;
}

export const newsItemId = (url) => createHash("sha256").update(url).digest("hex").slice(0, 24);

// Fetch every source at once. A source that fails is reported and skipped, never fatal.
export async function fetchAllNews() {
  const results = await Promise.all(NEWS_SOURCES.map(async (source) => {
    try {
      const items = await fetchSource(source);
      return {
        source: source.id,
        ok: true,
        items: items.map((item) => ({
          ...item,
          id: newsItemId(item.url),
          channel: source.channel,
          sourceId: source.id,
          sourceName: source.name,
        })),
      };
    } catch (error) {
      return { source: source.id, ok: false, error: String(error?.message || error).slice(0, 200), items: [] };
    }
  }));
  return {
    items: results.flatMap((result) => result.items),
    sources: results.map(({ source, ok, error, items }) => ({ source, ok, count: items.length, ...(error ? { error } : {}) })),
  };
}

export function channelKeepDays(key) {
  return channelByKey.get(key)?.keepDays || 3;
}

export function channelLimit(key) {
  return channelByKey.get(key)?.limit || 40;
}

// Drop stale items and keep each channel's newest `limit`. Used by the local preview store,
// mirroring the SQL pruning the database version does.
export function pruneNewsItems(items, now = Date.now()) {
  const byChannel = new Map();
  for (const item of items) {
    const time = Date.parse(item.publishedAt || item.firstSeenAt || 0);
    if (now - time > channelKeepDays(item.channel) * 86400000) continue;
    if (!byChannel.has(item.channel)) byChannel.set(item.channel, []);
    byChannel.get(item.channel).push(item);
  }
  return [...byChannel.entries()].flatMap(([channel, list]) => list
    .sort((a, b) => Date.parse(b.publishedAt || b.firstSeenAt) - Date.parse(a.publishedAt || a.firstSeenAt))
    .slice(0, channelLimit(channel)));
}

// ---- Columbia news as Plaza posts ----
// New Columbia stories are also posted to the Plaza feed by the "Columbia News" account, so
// they can be replied to and voted on like any discussion.
export const COLUMBIA_NEWS_AUTHOR = "bot:columbia-news";
export const COLUMBIA_NEWS_TAGS = ["Campus life", "Columbia news"];
const NEWS_POSTS_PER_REFRESH = 6;
const NEWS_POST_MAX_AGE_HOURS = 48;
const NEWS_POST_KEEP_DAYS = 14;

// The post body is a citation block, which Plaza renders as a card (see plaza.js quoteMarkup).
// The article's author, as a plain name ("By Jane Doe" and e-mail addresses are tidied away).
export function newsByline(value) {
  return String(value || "").replace(/\S+@\S+/g, "").replace(/^\s*by\s+/i, "").replace(/[()[\]·]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
}

export function newsPostBody(item) {
  const title = String(item.title || "").replace(/[[\]\n]/g, " ").trim();
  const summary = String(item.summary || "").replace(/\s+/g, " ").trim();
  const image = /^https:\/\/[^\s)]+$/.test(String(item.image || "")) ? `> ![](${item.image})` : "";
  return [`> [${title}](${item.url})`, image, summary && `> ${summary}`, `> — ${[item.sourceName, newsByline(item.author)].filter(Boolean).join(" · ")}`]
    .filter(Boolean).join("\n").slice(0, 6000);
}

export function newsPostTitle(item) {
  const title = String(item.title || "").replace(/\s+/g, " ").trim();
  return title.length > 140 ? `${title.slice(0, 139).trimEnd()}…` : title;
}

// The newest recent Columbia stories that haven't been posted yet, oldest first so the feed
// keeps the order they were published in.
export function columbiaPostCandidates(items, postedIds, now = Date.now()) {
  return items
    .filter((item) => item.channel === "columbia" && !postedIds.has(item.id))
    // Puzzles (the Spectator's "Daily Mini" crossword) aren't news.
    .filter((item) => newsPostTitle(item).length >= 3 && !/^daily mini\b|crossword/i.test(item.title))
    .filter((item) => now - Date.parse(item.publishedAt || item.firstSeenAt || now) <= NEWS_POST_MAX_AGE_HOURS * 3600000)
    .sort((a, b) => Date.parse(b.publishedAt || b.firstSeenAt || now) - Date.parse(a.publishedAt || a.firstSeenAt || now))
    .slice(0, NEWS_POSTS_PER_REFRESH)
    .reverse();
}

export async function postColumbiaNews(sql, items) {
  const ids = items.filter((item) => item.channel === "columbia").map((item) => item.id);
  const posted = ids.length
    ? await sql`SELECT news_id FROM plaza_news_posts WHERE news_id IN (
        SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`
    : [];
  const candidates = columbiaPostCandidates(items, new Set(posted.map((row) => row.news_id)));
  let created = 0;
  for (const item of candidates) {
    const tagsJson = JSON.stringify(COLUMBIA_NEWS_TAGS);
    const rows = await sql`WITH inserted AS (
        INSERT INTO campus_plaza_posts (author, topic, tags, title, body, courses)
        SELECT ${COLUMBIA_NEWS_AUTHOR}, ${COLUMBIA_NEWS_TAGS[0]},
          ARRAY(SELECT jsonb_array_elements_text(${tagsJson}::jsonb)),
          ${newsPostTitle(item)}, ${newsPostBody(item)}, '[]'::jsonb
        WHERE NOT EXISTS (SELECT 1 FROM plaza_news_posts WHERE news_id = ${item.id})
        RETURNING id
      )
      INSERT INTO plaza_news_posts (news_id, post_id)
      SELECT ${item.id}, id FROM inserted
      ON CONFLICT (news_id) DO NOTHING
      RETURNING post_id`;
    created += rows.length;
  }
  // Old news posts nobody replied to are removed; ones with a discussion stay.
  const removed = await sql`DELETE FROM campus_plaza_posts post
    WHERE post.author = ${COLUMBIA_NEWS_AUTHOR}
      AND post.created_at < now() - make_interval(days => ${NEWS_POST_KEEP_DAYS})
      AND NOT EXISTS (SELECT 1 FROM campus_plaza_comments comment WHERE comment.post_id = post.id)
    RETURNING post.id`;
  return { created, removed: removed.length };
}

// ---- Database store (Netlify) ----

export async function refreshNewsStore(sql) {
  const { items, sources } = await fetchAllNews();
  // Stories already stored keep their picture. New stories without one get a page lookup first,
  // then stored stories still without a picture, as the time budget allows.
  const ids = [...new Set(items.map((item) => item.id))];
  const stored = ids.length
    ? await sql`SELECT id, image FROM plaza_news WHERE id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))`
    : [];
  const storedImage = new Map(stored.map((row) => [row.id, row.image || ""]));
  for (const item of items) if (!item.image && storedImage.get(item.id)) item.image = storedImage.get(item.id);
  await fillMissingImages(items, { later: (item) => storedImage.has(item.id) });
  // One row per URL: the same story can appear in two feeds, and one upsert can't touch a row twice.
  const unique = [...new Map(items.map((item) => [item.id, {
    id: item.id, channel: item.channel, source_id: item.sourceId, source_name: item.sourceName,
    title: item.title, summary: item.summary || "", url: item.url, image: item.image || "",
    author: item.author || "", discussion_url: item.discussionUrl || "", score: item.score || 0,
    published_at: item.publishedAt,
  }])).values()];
  if (unique.length) {
    await sql`INSERT INTO plaza_news (id, channel, source_id, source_name, title, summary, url, image, author, discussion_url, score, published_at)
      SELECT id, channel, source_id, source_name, title, summary, url, image, author, discussion_url, score, published_at
      FROM jsonb_to_recordset(${JSON.stringify(unique)}::jsonb) AS x(
        id text, channel text, source_id text, source_name text, title text, summary text, url text,
        image text, author text, discussion_url text, score integer, published_at timestamptz)
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title, summary = EXCLUDED.summary, image = COALESCE(NULLIF(EXCLUDED.image, ''), plaza_news.image),
        score = EXCLUDED.score, published_at = COALESCE(EXCLUDED.published_at, plaza_news.published_at),
        fetched_at = now()`;
  }
  // Delete old news: past each channel's keep window, and anything beyond its size cap.
  for (const channel of NEWS_CHANNELS) {
    await sql`DELETE FROM plaza_news WHERE channel = ${channel.key}
      AND COALESCE(published_at, first_seen_at) < now() - make_interval(days => ${channel.keepDays})`;
    await sql`DELETE FROM plaza_news WHERE channel = ${channel.key} AND id NOT IN (
      SELECT id FROM plaza_news WHERE channel = ${channel.key}
      ORDER BY COALESCE(published_at, first_seen_at) DESC LIMIT ${channel.limit})`;
  }
  await sql`INSERT INTO plaza_news_meta (key, refreshed_at, report) VALUES ('all', now(), ${JSON.stringify(sources)})
    ON CONFLICT (key) DO UPDATE SET refreshed_at = now(), report = EXCLUDED.report`;
  // Post new Columbia stories to the Plaza feed. A failure here must not undo the refresh.
  let posts = { created: 0, removed: 0 };
  try {
    const stored = await readNewsStore(sql);
    posts = await postColumbiaNews(sql, stored.items.filter((item) => item.channel === "columbia"));
  } catch (error) {
    console.error("columbia news posts failed", error);
  }
  return { count: items.length, sources, posts };
}

// Every channel's own limit added up (about 1,070 with 21 channels), with room to spare.
export async function readNewsStore(sql) {
  const rows = await sql`SELECT id, channel, source_id, source_name, title, summary, url, image, author,
      discussion_url, score, published_at, first_seen_at
    FROM plaza_news ORDER BY COALESCE(published_at, first_seen_at) DESC LIMIT 1200`;
  const [meta] = await sql`SELECT refreshed_at FROM plaza_news_meta WHERE key = 'all'`;
  return {
    refreshedAt: meta?.refreshed_at ? new Date(meta.refreshed_at).toISOString() : null,
    items: rows.map((row) => ({
      id: row.id,
      channel: row.channel,
      sourceId: row.source_id,
      sourceName: row.source_name,
      title: row.title,
      summary: row.summary,
      url: row.url,
      image: row.image,
      author: row.author,
      discussionUrl: row.discussion_url,
      score: Number(row.score) || 0,
      publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
      firstSeenAt: new Date(row.first_seen_at).toISOString(),
    })),
  };
}

// Claim the refresh if the store is older than `minutes`, so concurrent requests don't all refetch.
export async function claimStaleRefresh(sql, minutes) {
  await sql`INSERT INTO plaza_news_meta (key, refreshed_at) VALUES ('all', 'epoch') ON CONFLICT (key) DO NOTHING`;
  const claimed = await sql`UPDATE plaza_news_meta SET refreshed_at = now()
    WHERE key = 'all' AND refreshed_at < now() - make_interval(mins => ${minutes}) RETURNING key`;
  return claimed.length > 0;
}

export function newsPayload({ items, refreshedAt }) {
  return {
    channels: NEWS_CHANNELS.map(({ key, label, hint }) => ({ key, label, hint })),
    sources: NEWS_SOURCES.map(({ id, channel, name }) => ({ id, channel, name })),
    refreshedAt,
    // Only stories from sources still listed: a dropped source (e.g. CNBC) vanishes at once, not after pruning.
    items: items.filter((item) => KNOWN_SOURCE_IDS.has(item.sourceId)),
  };
}

const KNOWN_SOURCE_IDS = new Set(NEWS_SOURCES.map((source) => source.id));
