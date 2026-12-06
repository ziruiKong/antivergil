// Confirms a Antivergil extension sign-in request (/extension-link/?code=XXXX-XXXX).
// Uses the site's own bearer session; the extension only gets its own new session after "Connect".
(() => {
  const SESSION_KEY = "antivergil-schedule-session";
  const USER_KEY = "cu-auth-user";
  const ALPHABET = "BCDFGHJKLMNPQRSTVWXZ23456789";
  const endpoint = new URL("/api/extension-auth", window.COLUMBIA_AUTH?.scheduleApi || location.origin);
  const $ = (id) => document.getElementById(id);

  const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };
  const normalize = (value) => {
    const code = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    return code.length === 8 && [...code].every((c) => ALPHABET.includes(c)) ? `${code.slice(0, 4)}-${code.slice(4)}` : null;
  };

  function show(title, message, isError = false) {
    $("title").textContent = title;
    $("message").textContent = message;
    $("message").className = isError ? "error" : "muted";
    $("message").hidden = false;
    $("confirm").hidden = true;
  }

  function toLogin() {
    const next = `/extension-link/${location.search}`;
    location.replace(`/login/?next=${encodeURIComponent(next)}`);
  }

  async function call(action, body, token) {
    const url = new URL(endpoint);
    url.searchParams.set(action, "1");
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new Error("Could not reach Antivergil. Check your connection and try again.");
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || "Something went wrong. Try again."), { status: response.status });
    return data;
  }

  async function start() {
    const userCode = normalize(new URLSearchParams(location.search).get("code"));
    if (!userCode) {
      show("Code missing", "Open this page from the Antivergil extension: choose Account → Connect account.", true);
      return;
    }
    const user = read(USER_KEY);
    const session = read(SESSION_KEY);
    if (!user?.sub || session?.sub !== user.sub || !/^[\w-]{43}$/.test(String(session?.token || ""))) {
      toLogin();
      return;
    }
    let link;
    try {
      link = await call("lookup", { userCode }, session.token);
    } catch (error) {
      if (error.status === 401) { toLogin(); return; }
      show("Can't connect", error.message, true);
      return;
    }
    const browser = link.browser === "edge" ? "Microsoft Edge" : "Google Chrome";
    $("code").textContent = link.userCode;
    $("details").textContent = `Connect the Antivergil extension in ${browser} to ${user.email || "your account"}.`;
    $("message").hidden = true;
    $("confirm").hidden = false;

    const decide = async (approve) => {
      $("approve").disabled = true;
      $("deny").disabled = true;
      try {
        await call("approve", { userCode, approve }, session.token);
        show(approve ? "Extension connected" : "Request cancelled",
          approve ? "Go back to the Antivergil extension. It finishes signing in by itself; you can close this tab."
            : "The extension was not connected. You can close this tab.");
      } catch (error) {
        if (error.status === 401) { toLogin(); return; }
        show("Can't connect", error.message, true);
      }
    };
    $("approve").addEventListener("click", () => decide(true));
    $("deny").addEventListener("click", () => decide(false));
  }

  start();
})();
