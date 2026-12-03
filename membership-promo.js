(function () {
  if (location.pathname.startsWith("/membership")) return;
  const seenKey = "antivergil-7day-promo-seen";
  const claimedKey = "antivergil-7day-promo-claimed";
  try {
    if (localStorage.getItem(claimedKey)) return;
    const seen = Number(localStorage.getItem(seenKey) || 0);
    if (seen && Date.now() - seen < 7 * 24 * 60 * 60 * 1000) return;
  } catch {
    return;
  }

  function seenRecently() {
    try {
      const seen = Number(localStorage.getItem(seenKey) || 0);
      return seen && Date.now() - seen < 7 * 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  }

  function markSeen() {
    try { localStorage.setItem(seenKey, String(Date.now())); } catch {}
  }

  function show() {
    if (document.querySelector(".membership-promo-backdrop") || seenRecently()) return;
    const consent = document.querySelector("#consent");
    if (consent?.open) {
      consent.addEventListener("close", show, { once: true });
      return;
    }
    markSeen();
    const backdrop = document.createElement("div");
    backdrop.className = "membership-promo-backdrop";
    backdrop.innerHTML = `<section class="membership-promo-dialog" role="dialog" aria-modal="true" aria-labelledby="membership-promo-title">
      <button class="membership-promo-close" type="button" aria-label="Close offer">×</button>
      <span class="promo-kicker">7 days free</span>
      <h2 id="membership-promo-title">Try Supporter for a week.</h2>
      <p>Verify your email and unlock a free 7-day Supporter membership. One click activates it automatically.</p>
      <a class="promo-cta" href="/membership/">Claim 7 days free</a>
    </section>`;
    document.body.append(backdrop);
    const close = () => backdrop.remove();
    backdrop.querySelector(".membership-promo-close")?.addEventListener("click", close);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    }, { once: true });
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) close();
    });
    backdrop.querySelector(".promo-cta")?.addEventListener("click", markSeen);
  }

  async function checkMembership() {
    let session = null;
    try { session = JSON.parse(localStorage.getItem("antivergil-schedule-session") || "null"); } catch {}
    if (session?.token && window.COLUMBIA_AUTH?.scheduleApi) {
      try {
        const url = new URL(window.COLUMBIA_AUTH.scheduleApi, location.href);
        url.searchParams.set("points", "1");
        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${session.token}` },
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok) {
          const data = await response.json();
          if (data?.subscription && ["active", "trialing", "past_due"].includes(data.subscription.status)) {
            markSeen();
            return;
          }
        }
      } catch {}
    }
    window.setTimeout(show, 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", checkMembership, { once: true });
  } else {
    checkMembership();
  }
})();
