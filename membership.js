(function () {
  const apiBase = window.COLUMBIA_AUTH?.scheduleApi || "https://antivergil-schedule.netlify.app/api/schedule";
  const endpoint = new URL("/api/membership-promo", apiBase).href;
  const form = document.querySelector("#membership-promo-form");
  const emailInput = document.querySelector("#membership-email");
  const status = document.querySelector("#promo-status");
  const title = document.querySelector("#promo-title");
  const copy = document.querySelector("#promo-copy");
  const eyebrow = document.querySelector("#promo-eyebrow");
  const activation = document.querySelector("#promo-activation");
  const result = document.querySelector("#promo-result");
  const resultTitle = document.querySelector("#promo-result-title");
  const resultCopy = document.querySelector("#promo-result-copy");
  const resultAction = document.querySelector("#promo-result-action");
  const submit = form?.querySelector("button[type=submit]");

  function showStatus(message, type = "") {
    if (!status) return;
    status.textContent = message;
    status.className = `promo-status${type ? ` is-${type}` : ""}`;
  }

  function showResult(heading, message) {
    form?.setAttribute("hidden", "");
    activation?.setAttribute("hidden", "");
    if (!result) return;
    result.hidden = false;
    resultTitle.textContent = heading;
    resultCopy.textContent = message;
  }

  async function requestLink(email) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "request", email }),
      signal: AbortSignal.timeout(25000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Could not send the activation link.");
    return payload;
  }

  async function activate(token) {
    form?.setAttribute("hidden", "");
    if (activation) activation.hidden = false;
    title.textContent = "Activating your week.";
    copy.textContent = "We’re verifying your email and applying the 7-day membership now.";
    eyebrow.textContent = "Email verified";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "activate", token }),
      signal: AbortSignal.timeout(25000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "This activation link is no longer valid.");
    if (!payload.token || !payload.user) throw new Error("Your session could not be created.");

    history.replaceState(null, "", "/membership/");
    localStorage.setItem("cu-auth-user", JSON.stringify(payload.user));
    localStorage.setItem("antivergil-schedule-session", JSON.stringify({
      sub: payload.user.sub,
      token: payload.token,
    }));
    localStorage.setItem("antivergil-7day-promo-claimed", new Date().toISOString());
    const expires = new Date(payload.membershipEndsAt);
    const endLabel = Number.isNaN(expires.getTime())
      ? ""
      : expires.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    document.cookie = `antivergil-auth=${encodeURIComponent(JSON.stringify(payload.user))}; Path=/; Max-Age=2592000; SameSite=Lax; Secure`;
    eyebrow.textContent = "Membership active";
    title.textContent = "You’re in for 7 days.";
    copy.textContent = endLabel
      ? `Your Supporter membership and 2,000 points are active through ${endLabel}.`
      : "Your Supporter membership and 2,000 points are now active for 7 days.";
    showResult("Your 7 days start now.", "2,000 points were added to your membership balance. Opening Antivergil…");
    resultAction.href = "/browse/";
    window.setTimeout(() => location.assign("/browse/"), 1800);
  }

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim().toLowerCase();
    if (!email) return;
    if (submit) submit.disabled = true;
    showStatus("Sending your private activation link…");
    try {
      const payload = await requestLink(email);
      if (payload.alreadyClaimed) {
        eyebrow.textContent = "Offer already used";
        title.textContent = "This account has already claimed it.";
        copy.textContent = "The free 7-day membership is limited to one claim per account.";
        form.setAttribute("hidden", "");
        showResult("Offer already used", "You can still subscribe from the membership plans page.");
        resultAction.href = "/points/add/";
        resultAction.textContent = "View membership plans";
        return;
      }
      if (payload.alreadySubscribed) {
        eyebrow.textContent = "Already a Supporter";
        title.textContent = "Your membership is already active.";
        copy.textContent = "This email is already associated with an active Supporter membership.";
        form.setAttribute("hidden", "");
        showResult("Membership already active", "No additional trial link is needed.");
        resultAction.href = "/points/add/";
        resultAction.textContent = "Manage membership";
        return;
      }
      form.setAttribute("hidden", "");
      eyebrow.textContent = "Check your inbox";
      title.textContent = "Your link is on the way.";
      copy.textContent = `We sent a one-time activation link to ${email}. Open it on this device to verify your email and start the 7-day membership automatically.`;
      showStatus("The link expires in 20 minutes. Check spam if it does not arrive.", "success");
    } catch (error) {
      showStatus(error.message || "Could not send the activation link.", "error");
      if (submit) submit.disabled = false;
    }
  });

  const token = new URLSearchParams(location.search).get("token") || "";
  if (token) {
    activate(token).catch((error) => {
      showStatus(error.message || "This activation link is invalid or expired.", "error");
      title.textContent = "This link is no longer active.";
      copy.textContent = "Request a new link to verify your email and start the membership.";
      if (activation) activation.hidden = true;
      if (form) form.hidden = false;
    });
  }
})();
