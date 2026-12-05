(function () {
  if (["/membership", "/about", "/login"].some((path) => location.pathname === path || location.pathname.startsWith(`${path}/`))) return;
  const claimedKey = "antivergil-7day-promo-claimed";

  function hasClaimed() {
    try { return Boolean(localStorage.getItem(claimedKey)); } catch { return false; }
  }

  if (hasClaimed()) return;

  function show() {
    if (document.querySelector(".membership-promo-backdrop") || hasClaimed()) return;
    const consent = document.querySelector("#consent");
    if (consent?.open) {
      consent.addEventListener("close", show, { once: true });
      return;
    }
    const backdrop = document.createElement("div");
    backdrop.className = "membership-promo-backdrop";
    backdrop.innerHTML = `<section class="membership-promo-dialog" role="region" aria-label="Seven-day membership offer">
      <button class="membership-promo-close" type="button" aria-label="Close offer">×</button>
      <a class="membership-promo-link" href="/membership/" aria-label="Try Supporter free for 7 days">
        <img src="/assets/supporter-week-poster.png?v=20261205-1" alt="7 days free — Try Supporter for a week">
      </a>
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
