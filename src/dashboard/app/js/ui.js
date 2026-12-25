// Building blocks of the pages.

/** Builds an element. Text is always set as text, never parsed as HTML. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== "list") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}
export const svg = (tag, attrs, ...children) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
};

const ICONS = {
  keys: "M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11 12l9-9M16.500 6.500l3 3",
  usage: "M4 20h16M7 16v-5M12 16V5M17 16V9",
  sources: "M12 3l9 5-9 5-9-5zM3 12.500l9 5 9-5M3 17l9 5 9-5",
  connect: "M9 7V3M15 7V3M6 7h12v4a6 6 0 0 1-12 0zM12 17v4",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  logout: "M14 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2M9 12h12M18 9l3 3-3 3",
  theme: "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M6 6l12 12M18 6L6 18",
  back: "M15 6l-6 6 6 6",
};
export const icon = (name) =>
  svg("svg", { viewBox: "0 0 24 24", class: "icon", "aria-hidden": "true" }, svg("path", { d: ICONS[name] }));

export function toast(text, kind = "ok") {
  const el = h("div", { className: `toast ${kind}` }, text);
  const box = document.getElementById("toasts");
  box.append(el);
  // Shown again each time, to be above a dialog that opened since.
  box.hidePopover();
  box.showPopover();
  setTimeout(() => el.remove(), kind === "err" ? 8000 : 4000);
}

/** Runs a click handler with the button disabled, showing any error. */
export const button = (label, onclick, kind = "") =>
  h("button", {
    className: `btn ${kind}`,
    type: "button",
    onclick: async (ev) => {
      const b = ev.currentTarget;
      b.disabled = true;
      try { await onclick(b); } catch (e) { toast(e.message, "err"); } finally { b.disabled = false; }
    },
  }, label);

export const link = (label, href, className = "") => h("a", { href, className }, label);
export const card = (...children) => h("section", { className: "card" }, ...children);
export const cardHead = (title, text, ...actions) =>
  h("div", { className: "card-head" }, h("div", {}, h("h2", {}, title), text && h("p", { className: "muted" }, text)),
    actions.some(Boolean) && h("div", { className: "row" }, ...actions));
export const badge = (label, kind = "") => h("span", { className: `badge ${kind}` }, label);
/** Text typed by people: may be written right to left. */
export const name = (text, className = "") => h("bdi", { className }, text);
export const empty = (title, text, action) =>
  h("div", { className: "empty" }, h("strong", {}, title), text && h("p", {}, text), action);

export const field = (label, input, help) => {
  input.id ||= `f-${crypto.randomUUID()}`;
  return h("div", { className: "field" }, h("label", { htmlFor: input.id }, label), input, help && h("p", { className: "muted small" }, help));
};
export const input = (props = {}) => h("input", { type: "text", autocomplete: "off", spellcheck: false, ...props });
export const select = (options, value, props = {}) => {
  const s = h("select", props, options.map(([v, label]) => h("option", { value: v }, label)));
  s.value = value ?? options[0]?.[0];
  return s;
};

export const count = (n) => n.toLocaleString("en-US");
export const date = (iso) => new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
export function ago(iso) {
  if (!iso) return "Never";
  const s = (Date.now() - new Date(iso)) / 1000;
  for (const [unit, size] of [["day", 86400], ["hour", 3600], ["minute", 60]]) {
    if (s >= size) return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-Math.floor(s / size), unit);
  }
  return "Just now";
}

export function switchBox(checked, label, onchange) {
  return h("label", { className: "switch", title: label },
    h("input", { type: "checkbox", role: "switch", checked, "aria-label": label, onchange: async (ev) => {
      const box = ev.currentTarget;
      try { await onchange(box.checked); } catch (e) { box.checked = !box.checked; toast(e.message, "err"); }
    } }), h("span", { className: "track" }));
}

/** `text` may be a promise. Pass it on without awaiting it: Safari only copies right after a click. */
export async function copy(text) {
  const value = Promise.resolve(text);
  const blob = value.then((t) => new Blob([t], { type: "text/plain" }));
  try {
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
  } catch (e) {
    await value; // when the text itself failed to load, say that instead
    throw e;
  }
  toast("Copied");
}

export const codeBlock = (text, shown = text) =>
  h("div", { className: "code" }, h("pre", {}, shown), button("Copy", () => copy(typeof text === "function" ? text() : text), "small"));

/** Cells of a column whose head starts with "#" are numbers. `rows` are arrays of cells. */
export function table(heads, rows, stacked = true) {
  const labels = heads.map((t) => t.replace(/^#/, ""));
  const cls = (i) => (heads[i].startsWith("#") ? "num" : "");
  return h("div", { className: "table-wrap" }, h("table", { className: stacked ? "stacks" : "" },
    h("thead", {}, h("tr", {}, labels.map((t, i) => h("th", { className: cls(i), scope: "col" }, t || h("span", { className: "sr" }, "Actions"))))),
    h("tbody", {}, rows.map((r) => h("tr", {}, r.map((c, i) => h("td", { className: cls(i), "data-label": labels[i] }, c)))))));
}

/**
 * A dialog around `content`. `submit` returns false to stay open; an error is
 * shown inside it. Resolves when it closes.
 */
export function dialog(title, content, submitLabel, submit, kind = "primary") {
  return new Promise((resolve) => {
    const error = h("p", { className: "form-error", role: "alert", hidden: true });
    const ok = submitLabel && h("button", { className: `btn ${kind}`, type: "submit" }, submitLabel);
    const el = h("dialog", { "aria-label": title, onclose: () => { el.remove(); resolve(); } },
      h("form", { method: "dialog", onsubmit: async (ev) => {
        ev.preventDefault();
        if (!submit) return el.close();
        ok.disabled = true;
        error.hidden = true;
        try { if ((await submit()) !== false) el.close(); } catch (e) { error.textContent = e.message; error.hidden = false; }
        ok.disabled = false;
      } },
      h("header", {}, h("h2", {}, title), h("button", { className: "icon-btn", type: "button", "aria-label": "Close", onclick: () => el.close() }, icon("close"))),
      h("div", { className: "dialog-body" }, content, error),
      h("footer", {}, h("button", { className: "btn", type: "button", onclick: () => el.close() }, submit ? "Cancel" : "Done"), ok)));
    document.body.append(el);
    el.showModal();
    el.querySelector("[autofocus], .dialog-body input, .dialog-body select")?.focus();
  });
}

export const confirmDialog = (title, text, label, run) => dialog(title, h("p", {}, text), label, run, "danger");
