/* Phones see a full page asking them to open the site on a computer, with a way into the phone view (/today/).
   Tablets and unfolded foldables (short side 600px or more) get the site. Re-checked when the screen changes, so folding switches it.
   A page that works on phones loads this with data-phone="allow" (login, so the phone view can be signed in to). */
(() => {
  if (document.currentScript?.dataset.phone === "allow") return;
  const ua = navigator.userAgent || "";
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|BlackBerry|Opera Mini|IEMobile|HarmonyOS/i.test(ua);
  const iPadOs = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const touchOnly = window.matchMedia?.("(pointer: coarse)").matches && !window.matchMedia?.("(any-pointer: fine)").matches;
  if (!mobileUa && !iPadOs && !touchOnly) return;

  const root = document.documentElement;
  const PHONE_MAX = 600;
  const shortSide = () => Math.min(
    window.screen?.width || Infinity, window.screen?.height || Infinity,
    Math.max(window.innerWidth, window.innerHeight) || Infinity
  );
  const isPhone = () => shortSide() < PHONE_MAX;
  let blocked = isPhone();
  root.classList.toggle("av-desktop-only", blocked);

  // Styled in light terms: the dark theme (theme.js) inverts the whole page, this one included.
  const P = "#av-desktop-page";
  const style = document.createElement("style");
  style.textContent = `
    html.av-desktop-only,html.av-desktop-only body{overflow:hidden!important;background:#f6f5f1!important}
    html.av-desktop-only body > :not(${P}){display:none!important}
    html.av-desktop-only::before,html.av-desktop-only::after{display:none!important}
    ${P}{display:none}
    html.av-desktop-only ${P}{position:fixed;inset:0;z-index:2147483647;display:flex;overflow-y:auto;overscroll-behavior:contain;
      padding:calc(28px + env(safe-area-inset-top)) 24px calc(28px + env(safe-area-inset-bottom));box-sizing:border-box;text-align:center;
      background:radial-gradient(120% 60% at 50% 0%,#fff 0%,#f6f5f1 62%,#efeee9 100%);
      font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif;color:#1d1c19;
      -webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
    ${P} [hidden]{display:none!important}
    ${P} svg{flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    ${P} .av-dp-in{display:flex;flex-direction:column;align-items:center;width:100%;max-width:330px;margin:auto}
    ${P} .av-dp-mark{display:block;width:min(172px,48vw);height:auto;margin:0 0 40px}
    html[data-theme="dark"] ${P} .av-dp-mark{filter:none!important}
    ${P} h1{margin:0 0 10px;font-size:27px;font-weight:600;letter-spacing:-.022em;line-height:1.15}
    ${P} .av-dp-lede{margin:0;font-size:15px;line-height:1.55;color:#5f5b53;text-wrap:balance}
    ${P} .av-dp-link{display:flex;align-items:center;gap:4px;width:100%;height:52px;box-sizing:border-box;margin-top:24px;padding:0 6px 0 14px;
      border-radius:16px;background:#fff;box-shadow:0 0 0 .5px rgba(40,36,28,.13),0 6px 18px rgba(40,36,28,.07)}
    ${P} .av-dp-glyph{width:16px;height:16px;color:#a29d93}
    ${P} .av-dp-url{flex:1 1 auto;min-width:0;margin-left:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;
      font-size:15px;font-weight:500;-webkit-user-select:all;user-select:all}
    ${P} .av-dp-act{display:inline-flex;align-items:center;justify-content:center;gap:5px;flex:none;height:40px;min-width:40px;box-sizing:border-box;margin:0;padding:0 13px;
      border:0;border-radius:11px;background:rgba(118,118,128,.1);color:#1d1c19;font:inherit;font-size:14px;font-weight:600;cursor:pointer;
      transition:background-color .15s ease,color .15s ease}
    ${P} .av-dp-act:active{background:rgba(118,118,128,.2)}
    ${P} .av-dp-act.is-done{background:rgba(52,199,89,.15);color:#1f8a3b}
    ${P} .av-dp-act svg{width:16px;height:16px}
    ${P} .av-dp-share{padding:0}
    ${P} .av-dp-or{display:flex;align-items:center;gap:12px;width:100%;margin:30px 0 16px;color:#9a958b;font-size:12.5px;font-weight:500}
    ${P} .av-dp-or::before,${P} .av-dp-or::after{content:"";flex:1;height:1px;background:rgba(40,36,28,.12)}
    ${P} .av-dp-phone{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;box-sizing:border-box;padding:0 22px;
      border-radius:16px;background:#e8702f;color:#fff;font-size:16px;font-weight:600;text-decoration:none;
      box-shadow:0 8px 22px rgba(232,112,47,.28);transition:transform .15s ease,background-color .15s ease}
    ${P} .av-dp-phone:active{transform:scale(.98);background:#d9631f}
    ${P} .av-dp-phone svg{width:17px;height:17px;stroke-width:2.2}
    ${P} .av-dp-feats{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:14px 0 0;padding:0;list-style:none}
    ${P} .av-dp-feats li{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:999px;
      background:rgba(118,118,128,.09);color:#6b675f;font-size:12.5px;font-weight:500}
    ${P} .av-dp-feats svg{width:13px;height:13px;color:#e8702f}
    ${P} :is(a,button):focus-visible{outline:2px solid #e8702f;outline-offset:2px}
    @media (max-height:600px){${P} .av-dp-mark{margin-bottom:24px}${P} .av-dp-or{margin:22px 0 12px}}
    @media (prefers-reduced-motion:reduce){${P} .av-dp-phone,${P} .av-dp-act{transition:none}}`;
  (document.head || root).appendChild(style);

  const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  const ICONS = {
    link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
    share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M7 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    today: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    plaza: '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>',
  };
  // The page the phone landed on, so the computer opens the same place. No query string or hash.
  const pageUrl = () => location.origin + location.pathname;
  const shownUrl = () => (location.host + location.pathname).replace(/\/$/, "");

  const show = () => {
    if (document.getElementById("av-desktop-page")) return;
    const page = document.createElement("main");
    page.id = "av-desktop-page";
    page.innerHTML = `
      <div class="av-dp-in">
        <img class="av-dp-mark" src="/assets/antivergil-connected-logo.png" alt="Antivergil">
        <h1>Open on a computer</h1>
        <p class="av-dp-lede">Antivergil is built for larger screens. Copy the link and open it on your desktop or laptop.</p>
        <div class="av-dp-link">
          ${icon(ICONS.link).replace("<svg", '<svg class="av-dp-glyph"')}
          <span class="av-dp-url" translate="no"></span>
          <button class="av-dp-act av-dp-copy" type="button"><span aria-live="polite">Copy</span></button>
          <button class="av-dp-act av-dp-share" type="button" aria-label="Share link" title="Share link" hidden>${icon(ICONS.share)}</button>
        </div>
        <p class="av-dp-or">or, on this phone</p>
        <a class="av-dp-phone" href="/today/">Open the phone view${icon(ICONS.arrow)}</a>
        <ul class="av-dp-feats" aria-label="In the phone view">
          <li>${icon(ICONS.today)}Today's classes</li>
          <li>${icon(ICONS.bell)}Seat alerts</li>
          <li>${icon(ICONS.plaza)}Plaza</li>
        </ul>
      </div>`;
    const urlText = page.querySelector(".av-dp-url");
    urlText.textContent = shownUrl();
    const copyButton = page.querySelector(".av-dp-copy");
    let copiedTimer = 0;
    copyButton.addEventListener("click", async () => {
      let copied = false;
      try { await navigator.clipboard.writeText(pageUrl()); copied = true; } catch { /* no clipboard access here */ }
      if (!copied) {
        // Select the address so it can be copied by hand, and try the older copy command.
        const range = document.createRange();
        range.selectNodeContents(urlText);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        try { copied = document.execCommand("copy"); } catch { copied = false; }
      }
      if (!copied) return;
      copyButton.classList.add("is-done");
      copyButton.firstElementChild.innerHTML = `${icon(ICONS.check)}Copied`;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => {
        copyButton.classList.remove("is-done");
        copyButton.firstElementChild.textContent = "Copy";
      }, 1800);
    });
    // The share sheet can send the link to a computer (AirDrop, Nearby Share, mail, chat).
    if (typeof navigator.share === "function") {
      const shareButton = page.querySelector(".av-dp-share");
      shareButton.hidden = false;
      shareButton.addEventListener("click", () => {
        navigator.share({ title: "Antivergil", url: pageUrl() }).catch(() => {});
      });
    }
    document.body.appendChild(page);
  };
  const NOTICE_TITLE = "Open on a computer · Antivergil";
  let siteTitle = "";
  const setTitle = () => {
    if (blocked) {
      if (document.title !== NOTICE_TITLE) siteTitle = document.title;
      document.title = NOTICE_TITLE;
    } else if (document.title === NOTICE_TITLE) {
      document.title = siteTitle || "Antivergil";
    }
  };
  const update = () => {
    const next = isPhone();
    if (next === blocked) return;
    blocked = next;
    root.classList.toggle("av-desktop-only", blocked);
    setTitle();
  };
  const ready = () => { show(); setTitle(); };
  if (document.body) ready();
  else document.addEventListener("DOMContentLoaded", ready, { once: true });
  window.addEventListener("resize", update);
  window.screen?.orientation?.addEventListener?.("change", update);
})();
