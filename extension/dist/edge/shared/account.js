// Account block shared by the side panel and Settings: connect (extension link), status, sign out.

import { ext, browserName } from "../lib/compat.js";
import { h, button, clear, notice } from "../lib/dom.js";
import { icon } from "../lib/icons.js";
import { INTEGRATION, getSession, signOut, startLink, waitForLink, describeError, probeBackend, describeProbe, SITE } from "../lib/api.js";

let probe = null;
let flow = null; // { link, controller, error }

export function renderAccount(container, { onSignedIn } = {}) {
  const draw = async () => {
    const session = await getSession();
    clear(container);
    if (session) {
      container.append(
        notice("info", "Connected to Vergil", `${session.user?.email || session.user?.name || "Signed in"}. Your plan syncs with antivergil.cc.`, "check"),
        h("div", { class: "actions" },
          button("Sign out", { icon: "x", onClick: async () => { await signOut(); draw(); } })));
    } else if (flow?.link) {
      const { link } = flow;
      container.append(h("div", { class: "card", style: "padding:var(--space-3);display:grid;gap:var(--space-2)" },
        h("strong", {}, "Confirm on antivergil.cc"),
        h("p", { class: "muted", style: "margin:0;font-size:var(--text-sm)" }, "Sign in on the Vergil tab that just opened and check that it shows this code:"),
        h("div", { class: "mono", style: "font-size:22px;font-weight:600;letter-spacing:.08em" }, link.userCode),
        h("div", { class: "actions" },
          h("a", { class: "btn btn-sm", href: link.verificationUrl, target: "_blank", rel: "noopener" }, icon("external-link", 14), h("span", {}, "Open again")),
          button("Cancel", { size: "sm", variant: "ghost", onClick: () => { flow.controller.abort(); flow = null; draw(); } }))));
    } else {
      if (flow?.error) container.append(notice("blocked", INTEGRATION.signIn.title, flow.error));
      else container.append(notice("blocked", INTEGRATION.signIn.title, INTEGRATION.signIn.detail));
      container.append(h("div", { class: "actions" },
        button("Connect account", { icon: "user", variant: "primary", onClick: connect }),
        h("a", { class: "btn", href: SITE, target: "_blank", rel: "noopener" }, icon("external-link", 14), h("span", {}, "Open antivergil.cc"))));
    }
    const probeBox = h("div", { class: "card", style: "padding:var(--space-3);display:grid;gap:var(--space-2)" },
      h("div", { class: "section-head" }, h("h2", { class: "section-title" }, "Backend connection"),
        button("Check", { size: "sm", icon: "refresh-cw", onClick: async (event) => {
          event.currentTarget.disabled = true;
          probe = await probeBackend();
          draw();
        } })),
      h("p", { style: "margin:0;font-size:var(--text-sm)" }, describeProbe(probe)),
      h("p", { class: "muted", style: "margin:0;font-size:var(--text-xs)" }, "Sends unauthenticated requests to antivergil-schedule.netlify.app. No personal data."));
    container.append(probeBox,
      notice("info", "Membership", "Membership and points are checked by the Vergil server after sign-in. The extension never unlocks features on its own."));
  };

  async function connect(event) {
    event.currentTarget.disabled = true;
    const controller = new AbortController();
    try {
      const link = await startLink(browserName());
      flow = { link, controller };
      await ext.tabs.create({ url: link.verificationUrl });
      draw();
      await waitForLink(link, { signal: controller.signal });
      flow = null;
      onSignedIn?.();
    } catch (error) {
      flow = controller.signal.aborted ? null : { error: describeError(error) };
    }
    draw();
  }

  draw();
}
