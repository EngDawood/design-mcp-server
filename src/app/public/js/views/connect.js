import { api } from "../api.js";
import { card, cardHead, codeBlock, empty, h, link, select, table } from "../ui.js";

const endpoint = () => `${location.origin}/mcp`;

export const mcpConfig = (meta, token) =>
  JSON.stringify({ mcpServers: { [meta.name]: { type: "http", url: endpoint(), headers: { Authorization: `Bearer ${token}` } } } }, null, 2);

export async function connect({ meta }) {
  const { keys } = await api("/api/keys");
  const usable = keys.filter((k) => k.enabled && !(k.expiresAt && new Date(k.expiresAt) < new Date()));
  const steps = h("div", { className: "stack" });
  const choice = select(usable.map((k) => [k.id, k.name]), usable[0]?.id, { "aria-label": "API key", onchange: () => draw() });
  // Shown with the masked key; Copy puts the real one in.
  const snippet = (make) => {
    const key = usable.find((k) => k.id === choice.value);
    return codeBlock(async () => make((await api(`/api/keys/${key.id}/token`)).token), make(key.token));
  };
  const step = (title, text, make) => h("div", {}, h("h3", {}, title), h("p", { className: "muted" }, text), snippet(make));
  const draw = () => steps.replaceChildren(
    step("Claude Code", "Run this once in a terminal.", (t) => `claude mcp add --transport http ${meta.name} ${endpoint()} --header "Authorization: Bearer ${t}"`),
    step("Claude apps and other clients that only take a URL", "Add a custom connector with this URL. It contains the key, and URLs can end up in logs: use a key made only for this client.", (t) => `${endpoint()}?token=${t}`),
    step("Clients with a config file", "For example Cursor or VS Code. Some of them name the outer property differently.", (t) => mcpConfig(meta, t)));
  if (usable.length) draw();
  return {
    title: "Connect",
    text: "Use this server from an MCP client.",
    content: [
      card(cardHead("With an API key", usable.length ? "Copy fills in the real key." : "", usable.length > 0 && choice),
        usable.length ? steps : empty("No usable API key", "Create one first.", link("Go to API keys", "#/keys", "btn primary"))),
      !meta.keyRequired && card(cardHead("Without a key", "Works too, as long as REQUIRE_API_KEY is off. These calls are counted together."), codeBlock(endpoint())),
      card(cardHead("Tools", "What a client can do."), table(["Tool"], meta.tools.map((t) => [
        h("div", {}, h("code", { className: "strong" }, t.name), h("p", { className: "muted" }, t.description))]), false)),
    ],
  };
}
