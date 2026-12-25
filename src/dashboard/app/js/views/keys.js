import { api } from "../api.js";
import { render } from "../main.js";
import { ago, badge, button, card, codeBlock, confirmDialog, copy, count, date, dialog, empty, field, h, input, link, name, switchBox, table, toast } from "../ui.js";
import { mcpConfig } from "./connect.js";

export async function keys({ meta }) {
  const { keys: all } = await api("/api/keys");
  return {
    title: "API keys",
    text: meta.keyRequired
      ? "Only clients with one of these keys can use this server."
      : "Give each client a key to see its use apart. The server also answers clients without one.",
    actions: [button("New key", () => editKey(null, meta), "primary")],
    content: [card(all.length ? keyTable(all, meta) : empty("No API keys yet", "A key tells you which client made a call, and can be switched off by itself."))],
  };
}

function expiry(k) {
  if (!k.expiresAt) return h("span", { className: "muted" }, "Never");
  const days = (new Date(k.expiresAt) - Date.now()) / 86_400_000;
  return days <= 0 ? badge("Expired", "bad") : days < 7 ? badge(date(k.expiresAt), "warn") : date(k.expiresAt);
}

const keyTable = (keys, meta) => table(["Name", "Expires", "#Requests, 30 days", "Enabled", ""], keys.map((k) => [
  h("div", {}, name(k.name, "strong"), h("div", { className: "muted small" }, h("span", { className: "mono" }, k.token), h("br"), `Last used: ${ago(k.lastUsedAt).toLowerCase()}`)),
  expiry(k),
  link(`${count(k.requests30d)}${k.errors30d ? ` (${count(k.errors30d)} failed)` : ""}`, `#/usage?key=${k.id}`),
  switchBox(k.enabled, `Enable ${k.name}`, async (enabled) => { await api(`/api/keys/${k.id}`, "PATCH", { enabled }); }),
  h("div", { className: "row end" },
    button("Copy", () => copy(api(`/api/keys/${k.id}/token`).then((r) => r.token)), "small"),
    button("Edit", () => editKey(k, meta), "small")),
]));

/** The key itself and how to use it, after it was made. */
const showToken = (title, token, meta) => dialog(title, [
  field("API key", input({ value: token, readOnly: true, className: "mono" })),
  h("p", { className: "strong" }, "Config for MCP clients"),
  codeBlock(mcpConfig(meta, token)),
  h("p", { className: "muted small" }, "The Connect page has the steps for each client."),
]);

const endOfDay = (day) => (day ? new Date(`${day}T23:59:59`).toISOString() : null);
const localDay = (d) => new Date(d - new Date(d).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** Creates a key, or edits `key`. */
function editKey(key, meta) {
  const label = input({ value: key?.name ?? "", required: true, maxLength: 60, placeholder: "e.g. Claude on my phone", dir: "auto" });
  const expires = input({ type: "date", value: key?.expiresAt ? localDay(new Date(key.expiresAt)) : "" });
  const oldExpiry = expires.value;
  const content = [
    field("Name", label),
    field("Expires", expires, "Empty: never."),
    key && h("div", { className: "row danger-zone" },
      button("Regenerate", (b) => { b.closest("dialog").close(); return regenerate(key, meta); }),
      button("Delete key", (b) => { b.closest("dialog").close(); return remove(key); }, "danger-ghost")),
  ];
  return dialog(key ? `Edit ${key.name}` : "New API key", content, key ? "Save" : "Create key", async () => {
    const body = { name: label.value };
    // An unchanged date is left out: a key that has expired can still be renamed.
    if (!key || expires.value !== oldExpiry) body.expiresAt = endOfDay(expires.value);
    const made = await api(key ? `/api/keys/${key.id}` : "/api/keys", key ? "PATCH" : "POST", body);
    if (key) toast("Saved"); else showToken("API key created", made.token, meta);
    render();
  });
}

const regenerate = (key, meta) => confirmDialog(`Regenerate ${key.name}?`, "The current key stops working at once. Every app that uses it needs the new one.", "Regenerate", async () => {
  const { token } = await api(`/api/keys/${key.id}/regenerate`, "POST");
  showToken("New API key", token, meta);
  render();
});

const remove = (key) => confirmDialog(`Delete ${key.name}?`, "Apps that use this key stop working at once.", "Delete key", async () => {
  await api(`/api/keys/${key.id}`, "DELETE");
  toast("Key deleted");
  render();
});
