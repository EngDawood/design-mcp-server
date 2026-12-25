/**
 * The landing page (/): what the server is, a sample of what it returns, what
 * this deployment can find, and how to connect. Everything it claims is
 * computed (the sources) or was answered by the real tools (the samples).
 */
import { SERVER_NAME } from "../../constants.js";
import { buildProviders } from "../../server.js";
import { PROVIDERS_BY_TYPE } from "../../tools/provider-search.js";
import type { AssetType, ProviderEnv } from "../../types.js";
import { TOOLS } from "../catalog.js";
import { esc, type Page, REPO_URL } from "../shell.js";
import { SAMPLE_ICONS, type SampleIcon } from "./landing-icons.js";
import { LIBRARIES } from "./landing-libraries.js";

const KINDS: { type: AssetType; name: string; text: string; tool: string }[] = [
  { type: "icon", name: "Icons", text: "Interface icons as SVG, from line to solid to pixel.", tool: "search_icons" },
  { type: "vector", name: "Vectors", text: "Open-licensed SVG drawings, symbols and diagrams.", tool: "search_vectors" },
  { type: "illustration", name: "Illustrations", text: "Scenes for empty states, onboarding and landing pages.", tool: "suggest_asset" },
  { type: "emoji", name: "Emoji", text: "One consistent emoji set, as SVG files.", tool: "search_emoji" },
  { type: "stock-photo", name: "Photos", text: "Free stock photos, searchable by color.", tool: "search_stock_photos" },
  { type: "logo", name: "Logos", text: "Company logos, by name or by domain.", tool: "search_logos" },
];

/** Readable on a light and on a dark page. The empty one leaves the color out of the call. */
const COLORS = [
  { value: "", name: "As drawn" },
  { value: "#d0246a", name: "Magenta" },
  { value: "#1f7ae0", name: "Blue" },
  { value: "#12875a", name: "Green" },
  { value: "#d9660a", name: "Orange" },
];
/** The sample shown first; landing.css has the same color in --pick. */
const FIRST = { icon: "iconify:withicons:camera-blueprint", color: "#d0246a" };

const svg = (icon: Pick<SampleIcon, "viewBox" | "body">) => `<svg viewBox="${icon.viewBox}" aria-hidden="true">${icon.body}</svg>`;

function sample(): string {
  const first = SAMPLE_ICONS.find((i) => i.id === FIRST.icon)!;
  const icons = SAMPLE_ICONS.map(
    (i) => `<label title="${esc(i.set)}"><input type="radio" name="icon" value="${esc(i.id)}"${i === first ? " checked" : ""} aria-label="${esc(i.set)}" data-set="${esc(i.set)}" data-license="${esc(i.license)}" data-license-url="${esc(i.licenseUrl)}">${svg(i)}</label>`,
  );
  const colors = COLORS.map(
    (c) => `<label title="${c.name}"><input type="radio" name="color" value="${c.value}"${c.value === FIRST.color ? " checked" : ""} aria-label="${c.name}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${c.value || "currentColor"}"/></svg></label>`,
  );
  return `<section class="sample" id="sample" aria-label="Sample">
<div class="stage" id="stage">${svg(first)}</div>
<form class="picker">
<p>“camera” in ${SAMPLE_ICONS.length} of the icon sets it searches. Pick one, and a color.</p>
<fieldset class="sheet"><legend class="sr">Icon</legend>${icons.join("")}</fieldset>
<fieldset class="colors"><legend class="sr">Color</legend>${colors.join("")}</fieldset>
<div class="call">
<p>What your agent sends</p>
<pre id="call"><b>get_svg</b> ${esc(JSON.stringify({ id: first.id, color: FIRST.color }, null, 2))}</pre>
<div class="row between"><p>Set: <span id="set">${esc(first.set)}</span>. License: <a id="license" href="${esc(first.licenseUrl)}">${esc(first.license)}</a></p>
<button class="btn small" id="copy-svg" type="button">Copy the SVG</button></div>
</div>
</form>
</section>`;
}

/** Two copies of the same list, moved by the width of one: that is what closes the loop. */
function libraries(env: ProviderEnv): string {
  const ready = new Set(buildProviders(env).filter((p) => p.available).map((p) => p.name));
  const items = LIBRARIES.filter((l) => ready.has(l.provider)).map((l) => `<li>${svg(l)}${esc(l.name)}</li>`).join("");
  return `<section class="libraries" aria-labelledby="libraries">
<div class="libraries-head"><p id="libraries">Libraries it searches</p><button class="btn ghost small" id="hold" type="button">Pause</button></div>
<div class="strip" id="strip"><ul>${items}</ul><ul aria-hidden="true">${items}</ul></div>
</section>`;
}

function kinds(env: ProviderEnv): string {
  const providers = buildProviders(env);
  return KINDS.map(({ type, name, text, tool }) => {
    const serving = providers.filter((p) => PROVIDERS_BY_TYPE[type].includes(p.name));
    const names = (available: boolean) => serving.filter((p) => p.available === available).map((p) => esc(p.name));
    const [ready, off] = [names(true), names(false)];
    const from = [
      ready.length > 0 && `From ${ready.join(", ")}.`,
      off.length > 0 && `<span class="muted">Not set up here: ${off.join(", ")}.</span>`,
    ].filter(Boolean);
    return `<li data-kind="${type}" data-ready="${ready.length > 0}"><h3>${name}</h3><p>${text}</p><p class="from">${from.join(" ")}</p><code>${tool}</code></li>`;
  }).join("\n");
}

const snippet = (title: string, text: string, code: string) => `<div><h3>${title}</h3><p class="muted">${text}</p>
<div class="code"><pre>${esc(code)}</pre><button class="btn small" type="button" data-copy="${esc(code)}">Copy</button></div></div>`;

export function landingPage(env: ProviderEnv, origin: string, keyRequired: boolean): Page {
  const name = esc(SERVER_NAME);
  const endpoint = `${origin}/mcp`;
  const config = JSON.stringify({ mcpServers: { [SERVER_NAME]: { type: "http", url: endpoint } } }, null, 2);
  return {
    path: "/",
    frame: "none",
    styles: "landing.css",
    script: "landing.js",
    body: `<header class="site-head">
<a class="brand" href="/"><img src="/app/icon.svg" alt="" width="24" height="24">${name}</a>
<nav aria-label="Main"><a href="/docs">Docs</a><a href="/playground">Playground</a><a class="btn" href="/dashboard">Dashboard</a></nav>
</header>
<main class="landing">
<section class="hero">
<h1>Give your AI agent real icons and illustrations</h1>
<div>
<p>Connect this MCP server and your agent can search open asset libraries, take the file it needs and know its license, instead of drawing its own.</p>
<div class="row"><a class="btn primary" href="#connect">Connect your client</a><a class="btn" href="/playground">Try a search</a></div>
</div>
</section>
${sample()}
${libraries(env)}
<section>
<h2>What it can find</h2>
<ul class="kinds">
${kinds(env)}
</ul>
<p class="muted">${TOOLS.length} tools in all. <a href="/docs/tools">See each one</a>, with its parameters and an example.</p>
</section>
<section class="split">
<div><h2>The license comes with the file</h2>
<p>Each result carries the license its source gives, and a link to the text where there is one. Your agent can also ask for a single license, such as <code>mit</code> or <code>cc0</code>, and get only that.</p></div>
<pre><b>search_icons</b> { "query": "camera", "license": "mit" }

1. [ICON] tabler:camera
  ID: iconify:tabler:camera
  URL: https://api.iconify.design/tabler/camera.svg
  Format: svg
  <mark>License: mit (https://github.com/tabler/tabler-icons/blob/master/LICENSE)</mark>
  Source: Iconify</pre>
</section>
<section id="connect">
<h2>Connect your client</h2>
<p>${
      keyRequired
        ? `This server needs an API key. Ask its owner for one and send it as <code>Authorization: Bearer &lt;key&gt;</code>; the <a href="/docs">guide</a> shows how.`
        : "No account and no key needed."
    }</p>
<div class="clients">
${snippet("Claude Code", "Run this once in a terminal.", `claude mcp add --transport http ${SERVER_NAME} ${endpoint}`)}
${snippet("Claude apps", "Add a custom connector with this URL. The same goes for any client that takes one.", endpoint)}
${snippet("Cursor and others", "Put this in the client’s MCP config file.", config)}
</div>
</section>
</main>
<footer class="site-foot"><p><a href="/docs">Docs</a><a href="/docs/providers">Providers</a><a href="${REPO_URL}">Source code</a></p>
<p class="muted">Icons and logos belong to their owners: <a href="${REPO_URL}/blob/main/THIRD_PARTY.md">credits</a>.</p></footer>`,
  };
}
