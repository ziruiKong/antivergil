// Tiny DOM builder. Text is always set with textContent / createTextNode (no innerHTML).

import { icon } from "./icons.js";
import { onStorageChange } from "./compat.js";
import { getSettings } from "./store.js";

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === "class") el.className = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "text") el.textContent = value;
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function button(label, { icon: iconName, variant = "secondary", size, title, onClick, ...rest } = {}) {
  return h("button", {
    type: "button",
    class: ["btn", `btn-${variant}`, size ? `btn-${size}` : "", label ? "" : "btn-icon"].filter(Boolean).join(" "),
    title: title || (label ? null : rest["aria-label"]),
    onclick: onClick,
    ...rest,
  }, iconName ? icon(iconName, size === "sm" ? 14 : 16) : null, label ? h("span", {}, label) : null);
}

export function clear(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

/** Applies the Light / Dark / System preference and keeps it in sync across pages. */
export async function applyTheme() {
  const set = (theme) => { document.documentElement.dataset.theme = theme; };
  set((await getSettings()).theme);
  onStorageChange((changes, area) => {
    if (area === "local" && changes.settings?.newValue) set(changes.settings.newValue.theme || "system");
  });
}

export function notice(kind, title, detail, iconName = kind === "blocked" ? "lock" : kind === "warn" ? "triangle-alert" : "info") {
  return h("div", { class: `notice notice-${kind}`, role: kind === "warn" ? "alert" : "note" },
    icon(iconName, 16),
    h("div", {}, h("strong", {}, title), detail ? h("p", {}, detail) : null));
}
