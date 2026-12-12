// Dark mode. Loaded in <head> before the stylesheets apply, so the page never flashes light.
// Follows the system setting until you choose; the choice is kept in localStorage.
// The light design is turned dark by inverting the page and turning photos and video back.
(() => {
  if (window.AntivergilTheme) return;
  const KEY = "antivergil-theme";
  const root = document.documentElement;
  const media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const read = () => { try { return localStorage.getItem(KEY) || "system"; } catch { return "system"; } };
  const resolved = (mode) => (mode === "dark" || (mode === "system" && media?.matches) ? "dark" : "light");

  const style = document.createElement("style");
  style.id = "antivergil-theme-style";
  // The page filter is invert → hue-rotate → contrast; photos run the exact inverse first, so they keep their real colours.
  style.textContent = `
html[data-theme="dark"] { background: #fff; filter: invert(1) hue-rotate(180deg) contrast(.9); }
html[data-theme="dark"] :is(img:not([src$=".svg"]), video, iframe, .av-ai-orb, .plaza-news-hero, .cp-map, .av-note-card, [data-theme-keep]) {
  filter: contrast(1.111) hue-rotate(-180deg) invert(1);
}
html[data-theme="dark"] :is(.av-ai-orb, .plaza-news-hero, .cp-map, .av-note-card, [data-theme-keep]) :is(img, video, iframe, .av-ai-orb) { filter: none; }
/* Inverted, every dark shadow would turn into a pale glow. Dark mode goes flat instead: surfaces separate by tone,
   and the hairline the shadows used to draw comes back as a border. The :not(#…) pairs only raise specificity
   above the app's own !important rules. */
html[data-theme="dark"]:not(#av-x):not(#av-y) body *:not(input):not(textarea):not(select) { box-shadow: none !important; }
html[data-theme="dark"]:not(#av-x):not(#av-y) body :is(.course-card, .ticket, [class*="ticket-card"]) { filter: none !important; }
html[data-theme="dark"]:not(#av-x):not(#av-y) body :is(.modal, .cmdk, .my-panel, .home-card, .cal-overview-day) { outline: .5px solid rgba(0, 0, 0, .14); outline-offset: -.5px; }
html.av-theme-switching, html.av-theme-switching * { transition: none !important; }
.av-theme-btn {
  display: inline-grid; place-items: center; width: 26px; height: 26px; margin: 0 0 0 2px; padding: 0; border: 0; border-radius: 50%;
  background: none; color: inherit; cursor: pointer; opacity: .72;
}
.av-theme-btn[hidden] { display: none; }
.av-theme-btn:hover { background: rgba(0, 0, 0, .06); opacity: 1; }
.av-theme-btn:focus-visible { outline: 2px solid #d9622f; outline-offset: 1px; }
.av-theme-btn svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
`;
  document.head.append(style);

  const SUN = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/></svg>';
  const MOON = '<svg viewBox="0 0 16 16"><path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8z"/></svg>';

  function paintButton() {
    const button = document.querySelector(".av-theme-btn");
    if (!button) return;
    const dark = root.dataset.theme === "dark";
    button.innerHTML = dark ? SUN : MOON;
    const label = dark ? "Use light mode" : "Use dark mode";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(dark));
  }

  function apply(mode = read()) {
    const next = resolved(mode);
    if (root.dataset.theme !== next) {
      root.classList.add("av-theme-switching");
      root.dataset.theme = next;
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("av-theme-switching")));
    }
    paintButton();
    window.dispatchEvent(new CustomEvent("antivergil-theme", { detail: { mode, theme: next } }));
  }

  function set(mode) {
    try {
      if (mode === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, mode);
    } catch {}
    apply(mode);
  }

  // Switching picks the opposite of what is showing; if that matches the system, go back to following it.
  function toggle() {
    const want = root.dataset.theme === "dark" ? "light" : "dark";
    set(want === resolved("system") ? "system" : want);
  }

  media?.addEventListener?.("change", () => { if (read() === "system") apply("system"); });
  window.addEventListener("storage", (event) => { if (event.key === KEY) apply(); });

  // The switch sits in the AI column's top bar while that column is open, and beside the bell otherwise.
  function placeButton() {
    const button = document.querySelector(".av-theme-btn");
    if (!button) return;
    const head = root.classList.contains("av-ai-side-open")
      && document.querySelector("#antivergil-ai .av-ai-panel.is-sidebar .av-ai-side-actions");
    if (head) {
      if (button.parentElement !== head) {
        const next = head.querySelector("[data-ai-side-new]");
        if (next) next.before(button); else head.prepend(button);
      }
      button.hidden = false;
      return;
    }
    const bell = document.querySelector(".av-id-bell");
    if (bell && button.previousElementSibling !== bell) bell.after(button);
    // With nowhere to sit (no bell, column closed) it stays hidden rather than float loose in the page.
    button.hidden = !bell;
  }

  function addButton() {
    if (!document.querySelector(".av-theme-btn")) {
      if (!document.querySelector(".av-id-bell, #antivergil-ai .av-ai-side-actions")) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "av-theme-btn";
      button.addEventListener("click", toggle);
      document.body.append(button);
      paintButton();
      new MutationObserver(placeButton).observe(root, { attributes: true, attributeFilter: ["class"] });
    }
    placeButton();
  }

  apply();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addButton, { once: true });
  else addButton();
  // The bell is drawn by app code after load on some pages.
  window.addEventListener("load", addButton, { once: true });

  window.AntivergilTheme = { set, toggle, mode: read, theme: () => root.dataset.theme };
})();
