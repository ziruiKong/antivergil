/* Phones see a full page asking them to open the site on a computer.
   Tablets and unfolded foldables (short side 600px or more) get the site. Re-checked when the screen changes, so folding switches it. */
(() => {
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

  const style = document.createElement("style");
  style.textContent = `
    html.av-desktop-only,html.av-desktop-only body{overflow:hidden!important;background:#f6f5f1!important}
    html.av-desktop-only body > :not(#av-desktop-page){display:none!important}
    html.av-desktop-only::before,html.av-desktop-only::after{display:none!important}
    #av-desktop-page{display:none}
    html.av-desktop-only #av-desktop-page{position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;
      padding:32px 28px calc(32px + env(safe-area-inset-bottom));box-sizing:border-box;text-align:center;
      background:radial-gradient(120% 70% at 50% 0%,#ffffff 0%,#f6f5f1 60%,#efeee9 100%);
      font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue","PingFang SC","Microsoft YaHei",sans-serif;color:#1d1c19}
    #av-desktop-page .av-dp-mark{display:block;width:min(200px,56vw);height:auto;margin:0 0 44px}
    #av-desktop-page h1{margin:0 0 12px;font-size:28px;font-weight:600;letter-spacing:-.02em;line-height:1.2}
    #av-desktop-page p{margin:0;max-width:320px;font-size:15px;line-height:1.6;color:#55524b}
    #av-desktop-page p + p{margin-top:8px}
    #av-desktop-page .av-dp-url{margin-top:28px;padding:9px 18px;border-radius:999px;font-size:15px;font-weight:500;color:#1d1c19;
      background:rgba(255,255,255,.75);border:1px solid rgba(255,255,255,.95);
      box-shadow:0 1px 0 rgba(255,255,255,.9) inset,0 8px 24px rgba(40,36,28,.08);-webkit-user-select:all;user-select:all}`;
  (document.head || root).appendChild(style);

  const show = () => {
    if (document.getElementById("av-desktop-page")) return;
    const page = document.createElement("main");
    page.id = "av-desktop-page";
    page.innerHTML = `
      <img class="av-dp-mark" src="/assets/antivergil-connected-logo.png" alt="Antivergil">
      <h1>Open on a computer</h1>
      <p>Antivergil is built for larger screens. Please visit it from a desktop or laptop.</p>
      <div class="av-dp-url">antivergil.cc</div>`;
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
