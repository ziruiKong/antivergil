import { ext, browserName, setOpenPanelOnActionClick, hasSidePanel, hasColumbiaAccess, requestColumbiaAccess, removeColumbiaAccess } from "../lib/compat.js";
import { applyTheme, h, button, clear, notice } from "../lib/dom.js";
import { getSettings, saveSettings, TERMS, KEYS, clearKeys } from "../lib/store.js";
import { cacheInfo, clearCache, loadCourses, DATA_ORIGIN } from "../lib/courses.js";
import { API_ORIGIN, SITE } from "../lib/api.js";
import { renderAccount } from "../shared/account.js";
import { timeAgo } from "../lib/format.js";

applyTheme();
const root = document.getElementById("root");
const body = h("div", { style: "display:grid;gap:var(--space-5)" });
root.append(body);

const field = (label, help, control) => h("div", { class: "field" },
  h("div", {}, h("div", { class: "field-label" }, label), help ? h("div", { class: "field-help" }, help) : null), control);
const group = (title, ...fields) => h("section", { class: "group" }, h("h2", {}, title), h("div", { class: "card" }, ...fields));
const toggle = (checked, onChange, label) => {
  const input = h("input", { type: "checkbox", class: "switch", "aria-label": label });
  input.checked = checked;
  input.addEventListener("change", () => onChange(input.checked));
  return input;
};

// Built once so a sign-in in progress survives re-rendering the rest of the page.
const account = h("div", { style: "display:grid;gap:var(--space-2)" });
renderAccount(account);

async function render() {
  const settings = await getSettings();
  const columbia = await hasColumbiaAccess().catch(() => false);
  const caches = await cacheInfo();
  clear(body);

  const segmented = h("div", { class: "segmented", role: "group", "aria-label": "Theme" },
    ["light", "dark", "system"].map((value) => h("button", {
      type: "button", "aria-pressed": String(settings.theme === value),
      onclick: async () => { await saveSettings({ theme: value }); render(); },
    }, value[0].toUpperCase() + value.slice(1))));

  const termSelect = h("select", { "aria-label": "Term" }, TERMS.map((term) => h("option", { value: term, selected: term === settings.term }, term)));
  termSelect.addEventListener("change", async () => { await saveSettings({ term: termSelect.value }); render(); });

  const cacheText = caches.length
    ? caches.map((c) => `${c.term}: ${c.sections} sections, updated ${timeAgo(c.fetchedAt)}`).join(" · ")
    : "No course data saved yet.";

  body.append(
    group("Appearance",
      field("Theme", "System follows your operating system.", segmented)),

    group("Academic",
      field("Term", "Used for search, plans and today's classes. Each term has its own plan.", termSelect),
      field("Course data", `Real catalog data from ${DATA_ORIGIN}/data/. ${cacheText}`,
        button("Refresh now", { icon: "refresh-cw", size: "sm", onClick: async (event) => {
          event.currentTarget.disabled = true;
          await loadCourses(settings.term, { force: true }).catch((e) => alert(e.message));
          render();
        } }))),

    group("Browser integration",
      field("Open side panel from toolbar", hasSidePanel()
        ? "When on, the toolbar icon opens the side panel instead of the popup."
        : "This browser does not support the side panel API; the panel opens in a tab instead.",
        toggle(settings.openPanelOnActionClick, async (on) => { await saveSettings({ openPanelOnActionClick: on }); await setOpenPanelOnActionClick(on); }, "Open side panel from toolbar")),
      field("Right-click menu", "“Search Antivergil for …” and “Find course codes on this page”.",
        toggle(settings.contextMenus, async (on) => { await saveSettings({ contextMenus: on }); ext.runtime.sendMessage({ type: "sync-context-menus" }); }, "Right-click menu")),
      field("Show page context", "Shows the current page's title in the side panel, only for tabs Vergil has access to.",
        toggle(settings.pageContext, (on) => saveSettings({ pageContext: on }), "Show page context")),
      field("Columbia websites (optional)", columbia
        ? "Granted for *.columbia.edu. The side panel can read those pages' titles without a click, and can follow the course you open on vergil.columbia.edu. Course-code scanning on other pages still runs only when you ask."
        : "Not granted. Grant access to *.columbia.edu so the side panel shows context on university pages and can follow the course you open on vergil.columbia.edu.",
        columbia
          ? button("Remove access", { size: "sm", variant: "danger", onClick: async () => { await removeColumbiaAccess(); ext.runtime.sendMessage({ type: "sync-vergil-watcher" }); render(); } })
          : button("Allow", { size: "sm", variant: "primary", onClick: async () => { await requestColumbiaAccess(); ext.runtime.sendMessage({ type: "sync-vergil-watcher" }); render(); } })),
      field("Follow Vergil pages", "On vergil.columbia.edu, the side panel opens the course you expand there and shows the section's time, conflicts with your plan and data from Antivergil. Only course codes, section and call numbers are read; nothing is sent to a server. Needs Columbia website access.",
        toggle(settings.followVergil, async (on) => { await saveSettings({ followVergil: on }); ext.runtime.sendMessage({ type: "sync-vergil-watcher" }); }, "Follow Vergil pages")),
      field("Information on Vergil pages", "Shown right on vergil.columbia.edu: seats, the 7-day enrollment change and CULPA ratings next to each course, section and My Planner class; conflicts with your schedule; a course card when you rest the pointer on a course; and a “+ Antivergil plan” button. That button only adds to your personal Antivergil plan, never to Vergil's planner or registration.",
        toggle(settings.vergilHints, (on) => saveSettings({ vergilHints: on }), "Information on Vergil pages")),
      field("Floating window on Vergil", "A small “Vergil” tab on the right edge of vergil.columbia.edu that opens the whole extension (search, course details, plan, My Planner) in a window. It starts closed; drag it by its title bar, resize it from the corner.",
        toggle(settings.vergilHud, (on) => saveSettings({ vergilHud: on }), "Floating window on Vergil")),
      field("Use my plan from antivergil.cc", "While an antivergil.cc tab is open and you are signed in there, read the courses you saved on the website, from your schedule and from Planner semesters (each section's class ID and course code only), so they can be added to Vergil's My Planner. Nothing else on the site is read and nothing is sent anywhere.",
        toggle(settings.sitePlan, async (on) => { await saveSettings({ sitePlan: on }); ext.runtime.sendMessage({ type: "sync-vergil-watcher" }); }, "Use my plan from antivergil.cc")),
      field("Seat alerts", "Shows the seat alerts you set on antivergil.cc (“Alert me about seats”) as notifications from this browser, checked every 15 minutes. Needs a linked account; the browser asks once for permission to show notifications.",
        toggle(settings.seatAlerts, async (on) => {
          // permissions.request must run inside this click.
          const allowed = on ? await ext.permissions.request({ permissions: ["notifications"] }).catch(() => false) : true;
          await saveSettings({ seatAlerts: on && allowed });
          if (!on) await ext.permissions.remove({ permissions: ["notifications"] }).catch(() => {});
          await ext.runtime.sendMessage({ type: "seat-alerts-sync", poll: true }).catch(() => {});
          render();
        }, "Seat alerts")),
      field("Offer to add to My Planner", "On vergil.columbia.edu, a small card lists plan courses that My Planner doesn't have. After you confirm, the extension opens each course on Vergil and presses Vergil's own “Add to Plan”. It only adds to My Planner and never registers you.",
        toggle(settings.plannerSync, (on) => saveSettings({ plannerSync: on }), "Offer to add to My Planner"))),

    group("Privacy",
      h("div", { class: "field", style: "grid-template-columns:1fr" }, h("div", { class: "field-label" }, "What is stored"), h("ul", { class: "stored" },
        h("li", {}, "In this browser only: settings, plan, favorites, recently viewed, cached course catalog."),
        h("li", {}, "Sent over the network: requests for public course data to antivergil.cc. Nothing about you."),
        h("li", {}, "With a linked account and Seat alerts on: every 15 minutes the extension asks antivergil.cc for your own seat alerts, using your account token."),
        h("li", {}, "Page content is read only when you choose “Find course codes on this page”, and never leaves your browser."))),
      field("Clear recently viewed", null, button("Clear", { size: "sm", icon: "trash", onClick: async () => { await clearKeys([KEYS.recent]); render(); } })),
      field("Clear favorites", null, button("Clear", { size: "sm", icon: "trash", onClick: async () => { if (confirm("Remove all favorites?")) { await clearKeys([KEYS.favorites]); render(); } } })),
      field("Clear plans", "Removes every term's plan from this browser.", button("Clear", { size: "sm", icon: "trash", variant: "danger", onClick: async () => { if (confirm("Remove all plans from this browser? This cannot be undone.")) { await clearKeys([KEYS.plans]); render(); } } })),
      field("Clear cached course data", null, button("Clear", { size: "sm", icon: "trash", onClick: async () => { await clearCache(); render(); } })),
      field("Privacy policy", null, h("a", { class: "btn btn-sm", href: `${SITE}/privacy/`, target: "_blank", rel: "noopener" }, "Open"))),

    h("section", { class: "group" }, h("h2", {}, "Account"), account),

    h("p", { class: "footer" }, `Antivergil ${ext.runtime.getManifest().version} · ${browserName() === "edge" ? "Microsoft Edge" : "Google Chrome"} · API ${API_ORIGIN} · Icons: Lucide (ISC)`),
  );
}

render();
