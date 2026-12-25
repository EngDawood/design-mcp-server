/**
 * Providers page (/docs/providers): live cards built from the registry for THIS
 * request's env. The Provider seam (src/types.ts) exposes exactly `name`,
 * `available`, optional `description` and optional `note` — the page shows
 * what the seam exposes and nothing more: providers that do not set a
 * description simply have no description line (the richer per-provider
 * blurbs live inside the list_providers tool, not on the seam).
 */
import { buildProviders } from "../../server.js";
import type { ProviderEnv } from "../../types.js";
import { esc, type Page, pageHead } from "../shell.js";

export function providersPage(env: ProviderEnv): Page {
  const providers = buildProviders(env);
  const ready = providers.filter((p) => p.available).length;

  const cards = providers
    .map((p) => {
      const badge = p.available
        ? '<span class="badge good">Ready</span>'
        : '<span class="badge">Not configured</span>';
      const description = p.description ? `<p>${esc(p.description)}</p>` : "";
      const note = p.note ? `<p class="muted">Note: ${esc(p.note)}</p>` : "";
      return `<article class="card"><div class="row between"><h3><code>${esc(p.name)}</code></h3>${badge}</div>${description}${note}</article>`;
    })
    .join("\n");

  return {
    path: "/docs/providers",
    title: "Providers",
    body: `
${pageHead("Providers", `${ready} of ${providers.length} providers are ready on this deployment.`)}
<p>A provider whose required Worker secret is missing, or that is off by default,
reports <em>Not configured</em> and returns empty results: it never takes the server
down. Configuration is per deployment: see the <a href="/docs">Guide</a> for the
secret list.</p>
<div class="cards">
${cards}
</div>`,
  };
}
