const STORAGE_KEY = "cu-auth-user";
const AUTH_COOKIE = "antivergil-auth";
const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
const NEXT_KEY = "antivergil-next";
const DEFAULT_NEXT = "/browse/";
const SCHEDULE_SESSION_KEY = "antivergil-schedule-session";
const $ = (selector) => document.querySelector(selector);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let statusTimer = 0;
let statusHideTimer = 0;
let googleButtonRendered = false;

function isValidEmail(value) {
  const email = String(value || "").trim();
  return email.length <= 254 && EMAIL_PATTERN.test(email);
}

function safeNextPath() {
  let raw = "";
  try { raw = sessionStorage.getItem(NEXT_KEY) || ""; } catch (_) {}
  if (!raw) raw = new URLSearchParams(location.search).get("next") || "";
  if (!raw) return DEFAULT_NEXT;
  try {
    const next = new URL(raw, location.href);
    if (next.origin === location.origin && !/^\/login\/?$/i.test(next.pathname)) {
      return `${next.pathname}${next.search}`;
    }
  } catch (_) {}
  return DEFAULT_NEXT;
}

function setStatus(message, type = "error") {
  const status = $("#login-status");
  if (!status) return;
  window.clearTimeout(statusTimer);
  window.clearTimeout(statusHideTimer);
  status.textContent = message;
  status.classList.toggle("is-error", type === "error");
  status.classList.toggle("is-info", type === "info");
  status.classList.remove("is-leaving");
  status.hidden = false;
  status.style.animation = "none";
  void status.offsetWidth;
  status.style.animation = "";
  if (type === "error" || type === "info") return;
  statusTimer = window.setTimeout(() => {
    status.classList.add("is-leaving");
    statusHideTimer = window.setTimeout(() => {
      status.hidden = true;
      status.classList.remove("is-leaving");
    }, 280);
  }, 2600);
}

function clearStatus() {
  const status = $("#login-status");
  if (!status) return;
  window.clearTimeout(statusTimer);
  window.clearTimeout(statusHideTimer);
  status.hidden = true;
  status.textContent = "";
  status.classList.remove("is-error", "is-info", "is-leaving");
}

function saveUser(user) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } catch (_) {}
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${AUTH_COOKIE}=${encodeURIComponent(JSON.stringify(user))}; Path=/; Max-Age=${AUTH_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
  } catch (_) {}
}

function restoreRemoteProfile(user) {
  if (user?.profile) window.AntivergilProfile?.rememberRemote?.(user.profile, user.email);
}

async function completeSignIn(user) {
  if (!isValidEmail(user.email)) {
    setStatus("Use a valid email address.", "error");
    return;
  }
  saveUser({ ...user, email: user.email.toLowerCase() });
  restoreRemoteProfile(user);
  const localProfile = window.AntivergilProfile?.read(user.email);
  if (localProfile && !user.profile && window.AntivergilScheduleCloud?.enabled && user.sub) {
    try {
      await window.AntivergilScheduleCloud.profile(user, window.AntivergilProfile?.cloudPayload?.(localProfile));
    } catch (error) {
      console.warn("Existing study profile could not be synced.", error);
    }
  }
  const next = safeNextPath();
  const profile = window.AntivergilProfile?.read(user.email);
  if (!profile) {
    try { sessionStorage.setItem(NEXT_KEY, next); } catch (_) {}
    location.replace("/onboarding/");
    return;
  }
  try { sessionStorage.removeItem(NEXT_KEY); } catch (_) {}
  location.replace(next);
}

function loadGoogleScript() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timeout = window.setTimeout(() => {
      script.remove();
      reject(new Error("Google Identity Services timed out"));
    }, 10000);
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      window.clearTimeout(timeout);
      resolve();
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error("Google Identity Services unavailable"));
    };
    document.head.appendChild(script);
  });
}

function setGoogleControlVisible(visible) {
  $("#google-login-mount").hidden = !(visible && googleButtonRendered);
  $("#google-login").hidden = visible && googleButtonRendered ? true : !visible;
}

$("#login-back").href = "/about/";
if (window.AntivergilScheduleCloud?.enabled) {
  const button = $("#google-login");
  const mount = $("#google-login-mount");
  button.disabled = true;
  loadGoogleScript().then(() => {
    // One Google screen signs the user in and grants calendar access, so the calendar
    // can sync with Google later without asking again.
    const codeClient = window.google.accounts.oauth2.initCodeClient({
      client_id: window.COLUMBIA_AUTH.googleClientId,
      scope: `openid email profile ${window.COLUMBIA_AUTH.googleCalendarScope || "https://www.googleapis.com/auth/calendar.events"}`,
      ux_mode: "popup",
      select_account: true,
      callback: async (response) => {
        if (response.error || !response.code) {
          setStatus("Google sign-in was cancelled. Try again.");
          return;
        }
        try {
          setStatus("Signing in…", "info");
          manualEmailMode = false;
          pendingGoogleAuthCode = response.code;
          await sendCode(); clearStatus();
        } catch (error) {
          setCaptchaView(false);
          setStatus(error.message || "Cloud sign-in failed. Try again.");
        }
      },
      error_callback: (error) => {
        if (error?.type !== "popup_closed") setStatus("Google sign-in could not open. Allow pop-ups and try again.");
      },
    });
    button.disabled = false;
    button.addEventListener("click", () => codeClient.requestCode());
  }).catch(() => setStatus("Google sign-in is temporarily unavailable. Reload to try again."));
} else {
  $("#google-login").disabled = true;
  setStatus("Google sign-in is not configured.");
}


let verificationEmailAddress = "";
let verificationCredential = "";
let pendingGoogleAuthCode = "";
let manualEmailMode = false;
let resendAvailableAt = 0;
const emailAuthEndpoint = new URL("/api/email-auth", window.COLUMBIA_AUTH?.scheduleApi || location.origin).href;
const scheduleSessionCheckEndpoint = new URL("/api/schedule", window.COLUMBIA_AUTH?.scheduleApi || location.origin);
scheduleSessionCheckEndpoint.searchParams.set("points", "1");
let recaptchaScriptPromise = null;
let recaptchaWidgetId = null;
let recaptchaResolve = null;
let recaptchaReject = null;

function loadRecaptchaScript() {
  if (window.grecaptcha?.render) return Promise.resolve();
  if (recaptchaScriptPromise) return recaptchaScriptPromise;
  recaptchaScriptPromise = new Promise((resolve, reject) => {
    const callbackName = "__antivergilRecaptchaReady";
    const script = document.createElement("script");
    const cleanup = () => {
      window.clearTimeout(timeout);
      try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
    };
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("Security verification timed out. Reload and try again."));
    }, 12000);
    window[callbackName] = () => {
      cleanup();
      resolve();
    };
    script.src = `https://www.google.com/recaptcha/api.js?onload=${callbackName}&render=explicit`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      cleanup();
      reject(new Error("Security verification could not load. Check your connection and try again."));
    };
    document.head.appendChild(script);
  }).catch(error => {
    recaptchaScriptPromise = null;
    throw error;
  });
  return recaptchaScriptPromise;
}

function waitForRecaptchaReady() {
  return new Promise((resolve, reject) => {
    if (!window.grecaptcha?.ready) {
      reject(new Error("Security verification did not initialize. Reload and try again."));
      return;
    }
    const timeout = window.setTimeout(() => reject(new Error("Security verification timed out. Reload and try again.")), 8000);
    window.grecaptcha.ready(() => {
      window.clearTimeout(timeout);
      if (typeof window.grecaptcha.render === "function") resolve();
      else reject(new Error("Security verification did not initialize. Reload and try again."));
    });
  });
}

function setCaptchaView(visible, restoreAuth = true) {
  const panel = $("#login-panel");
  const auth = $(".login-auth");
  $("#login-captcha").hidden = !visible;
  panel.classList.toggle("is-captcha", visible);
  if (restoreAuth) auth.hidden = visible;
}

async function requestRecaptcha(siteKey) {
  if (!siteKey) throw new Error("Security verification is not configured.");
  await loadRecaptchaScript();
  await waitForRecaptchaReady();
  const mount = $("#login-captcha-widget");
  setCaptchaView(true);
  clearStatus();
  const token = new Promise((resolve, reject) => {
    recaptchaResolve = resolve;
    recaptchaReject = reject;
  });
  const onVerified = value => {
    const resolve = recaptchaResolve;
    recaptchaResolve = null;
    recaptchaReject = null;
    if (resolve) resolve(value);
  };
  const onError = () => {
    const reject = recaptchaReject;
    recaptchaResolve = null;
    recaptchaReject = null;
    setCaptchaView(false);
    if (reject) reject(new Error("Security verification failed to load. Try again."));
  };
  try {
    if (recaptchaWidgetId === null) {
      recaptchaWidgetId = window.grecaptcha.render(mount, {
        sitekey: siteKey,
        size: window.matchMedia("(max-width: 400px)").matches ? "compact" : "normal",
        callback: onVerified,
        "expired-callback": () => {},
        "error-callback": onError,
      });
    } else {
      window.grecaptcha.reset(recaptchaWidgetId);
    }
  } catch (error) {
    recaptchaResolve = null;
    recaptchaReject = null;
    setCaptchaView(false);
    setStatus(error.message || "Security verification could not be displayed. Reload and try again.");
    return Promise.reject(error);
  }
  return token;
}

async function emailAuth(body) {
  const request = payload => fetch(emailAuthEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  let response = await request(body);
  let result = await response.json();
  if (response.status === 428 && result.captchaRequired) {
    const recaptchaToken = await requestRecaptcha(result.siteKey);
    response = await request({ ...body, recaptchaToken });
    result = await response.json();
  }
  if (!response.ok) {
    const error = new Error(result.error || "Please try again.");
    error.payload = result;
    throw error;
  }
  return result;
}
async function sendCode() {
  let result;
  const body = pendingGoogleAuthCode ? { authCode: pendingGoogleAuthCode } : { credential: verificationCredential };
  pendingGoogleAuthCode = "";
  try {
    result = await emailAuth(body);
    if (result.credential) verificationCredential = result.credential;
  } catch (error) {
    if (error.payload?.credential) verificationCredential = error.payload.credential;
    if (!/Wait 60 seconds/.test(error.message) || !verificationCredential) throw error;
    const payload = JSON.parse(atob(verificationCredential.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    result = { email: payload.email };
  }
  if (result.token && result.user) {
    localStorage.setItem("antivergil-schedule-session", JSON.stringify({ sub: result.user.sub, token: result.token }));
    completeSignIn(result.user);
    return;
  }
  showCodeEntry(result.email);
}

function showCodeEntry(email) {
  setCaptchaView(false);
  verificationEmailAddress = email;
  $("#code-destination").textContent = email;
  lastSubmittedCode = "";
  codeInput.value = "";
  codeInput.dispatchEvent(new Event("input"));
  resendAvailableAt = Date.now() + 60000;
  setGoogleControlVisible(false);
  $("#show-email-register").hidden = true;
  $("#email-register-form").hidden = true;
  $("#code-form").hidden = false;
  codeInput.focus();
}

async function requestEmailCode() {
  const email = $("#registration-email").value.trim().toLowerCase();
  if (!isValidEmail(email)) {
    setStatus("Use a valid email address.");
    return;
  }
  manualEmailMode = true;
  verificationCredential = "";
  verificationEmailAddress = email;
  setStatus("Sending a verification code…", "info");
  try {
    const result = await emailAuth({ provider: "email", email });
    clearStatus();
    if (result.token && result.user) {
      localStorage.setItem("antivergil-schedule-session", JSON.stringify({ sub: result.user.sub, token: result.token }));
      completeSignIn(result.user);
      return;
    }
    showCodeEntry(result.email || email);
  } catch (error) {
    setCaptchaView(false);
    setStatus(error.message || "Could not send a code. Try again.");
  }
}

let verifyingCode = false;
let verifiedCode = false;
let lastSubmittedCode = "";
const codeInput = $("#verification-code");
const codeForm = $("#code-form");
const feedback = $("#verification-feedback");
const localCodePreview = ["localhost", "127.0.0.1"].includes(location.hostname)
  && new URLSearchParams(location.search).get("preview") === "code";

function savedUser() {
  let user = null;
  try { user = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch {}
  if (!user?.email) {
    try {
      const entry = document.cookie.split("; ").find((item) => item.startsWith(`${AUTH_COOKIE}=`));
      user = entry ? JSON.parse(decodeURIComponent(entry.slice(AUTH_COOKIE.length + 1))) : null;
    } catch {}
  }
  return isValidEmail(user?.email) ? user : null;
}

let authRedirectStarted = false;
function clearSavedAuthentication() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(SCHEDULE_SESSION_KEY);
  } catch (_) {}
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${AUTH_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  } catch (_) {}
}

async function redirectSavedUser() {
  if (localCodePreview || authRedirectStarted) return;
  const user = savedUser();
  if (!user) return;

  authRedirectStarted = true;
  const localPreviewHost = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (user.provider !== "local" && !localPreviewHost) {
    let session = null;
    try { session = JSON.parse(localStorage.getItem(SCHEDULE_SESSION_KEY) || "null"); } catch (_) {}
    if (!user.sub || session?.sub !== user.sub || !/^[\w-]{43}$/.test(String(session?.token || ""))) {
      clearSavedAuthentication();
      authRedirectStarted = false;
      setStatus("Your saved sign-in expired. Verify your email to sign in again.", "info");
      return;
    }
    try {
      const response = await fetch(scheduleSessionCheckEndpoint, {
        headers: { Authorization: `Bearer ${session.token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (response.status === 401) {
        clearSavedAuthentication();
        authRedirectStarted = false;
        setStatus("Your saved sign-in expired. Verify your email to sign in again.", "info");
        return;
      }
      if (!response.ok) throw new Error("Could not verify the saved sign-in.");
    } catch (_) {
      authRedirectStarted = false;
      setStatus("Could not verify your saved sign-in. Check your connection and try again.", "error");
      return;
    }
  }

  restoreRemoteProfile(user);
  const next = safeNextPath();
  if (!window.AntivergilProfile?.read(user.email)) {
    try {
      if (!sessionStorage.getItem(NEXT_KEY)) sessionStorage.setItem(NEXT_KEY, next);
    } catch {}
    location.replace("/onboarding/");
    return;
  }
  try { sessionStorage.removeItem(NEXT_KEY); } catch {}
  location.replace(next);
}

function clearRestoredVerification() {
  codeInput.value = "";
  codeInput.readOnly = false;
  codeForm.hidden = true;
  codeForm.removeAttribute("aria-busy");
  codeForm.classList.remove("verification-error", "verification-success");
  feedback.textContent = "";
  $("#code-destination").textContent = "";
  verificationEmailAddress = "";
  verificationCredential = "";
  manualEmailMode = false;
  lastSubmittedCode = "";
  verifyingCode = false;
  verifiedCode = false;
  $("#registration-email").value = "";
  $("#email-register-form").hidden = true;
  $("#show-email-register").hidden = false;
  setGoogleControlVisible(true);
  clearStatus();
}

function restoreLoginPage() {
  if (localCodePreview) return;
  if (!codeForm.hidden || codeInput.value) clearRestoredVerification();
  redirectSavedUser();
}
window.addEventListener("pageshow", restoreLoginPage);
restoreLoginPage();

if (localCodePreview) {
  requestAnimationFrame(() => showCodeEntry("student@student.ubc.ca"));
}

async function verifyEnteredCode() {
  const code = codeInput.value;
  if (!/^\d{6}$/.test(code) || verifyingCode || verifiedCode || code === lastSubmittedCode) return;
  verifyingCode = true;
  lastSubmittedCode = code;
  codeInput.readOnly = true;
  codeForm.setAttribute("aria-busy", "true");
  codeForm.classList.remove("verification-error");
  feedback.textContent = "Verifying…";
  try {
    const payload = manualEmailMode
      ? { provider: "email", email: verificationEmailAddress, code }
      : { credential: verificationCredential, code };
    const { token, user } = await emailAuth(payload);
    localStorage.setItem("antivergil-schedule-session", JSON.stringify({ sub: user.sub, token }));
    verifiedCode = true;
    codeForm.classList.add("verification-success");
    feedback.textContent = "";
    window.setTimeout(() => {
      codeInput.value = "";
      codeInput.dispatchEvent(new Event("input", { bubbles: true }));
      completeSignIn(user);
    }, 350);
  } catch (error) {
    codeForm.classList.remove("verification-error");
    void codeForm.offsetWidth;
    codeForm.classList.add("verification-error");
    feedback.textContent = "";
    codeInput.readOnly = false;
    codeInput.focus();
    codeInput.select();
  } finally {
    verifyingCode = false;
    codeForm.removeAttribute("aria-busy");
  }
}
codeForm.addEventListener("submit", event => { event.preventDefault(); verifyEnteredCode(); });
codeInput.addEventListener("input", () => {
  codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 6);
  codeForm.classList.remove("verification-error");
  feedback.textContent = "";
  if (codeInput.value !== lastSubmittedCode) lastSubmittedCode = "";
  verifyEnteredCode();
});
$("#show-email-register").addEventListener("click", () => {
  manualEmailMode = true;
  setGoogleControlVisible(false);
  $("#show-email-register").hidden = true;
  $("#email-register-form").hidden = false;
  $("#registration-email").focus();
});
$("#back-to-google").addEventListener("click", () => {
  manualEmailMode = false;
  $("#email-register-form").hidden = true;
  $("#show-email-register").hidden = false;
  setGoogleControlVisible(true);
  clearStatus();
});
$("#email-register-form").addEventListener("submit", event => { event.preventDefault(); requestEmailCode(); });
$("#change-email").addEventListener("click", () => {
  $("#code-form").hidden = true;
  codeInput.value = "";
  codeInput.readOnly = false;
  if (manualEmailMode) {
    $("#email-register-form").hidden = false;
    $("#registration-email").focus();
  } else {
    setGoogleControlVisible(true);
    $("#show-email-register").hidden = false;
  }
  verificationCredential = "";
});
$("#resend-code").addEventListener("click", async event => {
  event.target.disabled = true;
  try {
    if (manualEmailMode) {
      const result = await emailAuth({ provider: "email", email: verificationEmailAddress });
      if (result.token && result.user) {
        localStorage.setItem("antivergil-schedule-session", JSON.stringify({ sub: result.user.sub, token: result.token }));
        completeSignIn(result.user);
      } else {
        resendAvailableAt = Date.now() + 60000;
      }
    } else {
      await sendCode();
    }
  } catch (error) { setStatus(error.message); }
  finally { event.target.disabled = false; }
});
setInterval(() => {
  const seconds = Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000));
  $("#resend-code").disabled = seconds > 0;
  $("#resend-code").textContent = seconds ? "Resend in " + seconds + "s" : "Resend code";
}, 1000);
