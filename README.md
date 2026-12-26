# design-mcp-server

A multi-provider **design-asset MCP server** on Cloudflare Workers. One MCP
endpoint serves icons, illustrations, stock photos, logos and emoji from
eleven sources, each hidden behind a single provider seam — adding a source
never touches the core.

The architecture is asset-finder-mcp's (MIT): one unified `Asset` shape and
a two-method `Provider` seam (`search` / `getById`), with cross-provider
tools on top. What stayed ours is the deployment shape — a stateless
Cloudflare Worker over Streamable HTTP, env-per-request configuration, PR
preview deployments — and three providers (Wikimedia Commons, Flaticon,
Storyset) ported from this project's previous root. See
[THIRD_PARTY.md](THIRD_PARTY.md) for attribution and the
Acknowledgements at the end of this file.

## Architecture

```
src/
  entry.ts               What Wrangler deploys: worker.ts + the dashboard's Durable Object
  worker.ts              HTTP entry: /, /health, /mcp (stateless Streamable HTTP), /api/providers
  server.ts              createDesignServer(env) — cross-provider tools + provider escape hatches
  config.ts              loadConfig(env) — provider keys from the Worker env, per request
  constants.ts           Server name + version (from package.json)
  types.ts               THE SEAM: unified Asset, SearchParams, Provider interface
  utils/
    cache.ts             LRU cache (from asset-finder-mcp)
    color.ts             colorFamily — any hex to a shared color name
    fetch.ts             globalFetch — every request goes through it, with a 10-second timeout; FetchDeps to inject a fake
    license-filter.ts    License / format / color filters
    normalize.ts         AI-friendly result formatting
  tools/                 Cross-provider tools (from asset-finder-mcp, adapted)
    provider-search.ts   searchProviders — parallel search, license filter, limit, failure reporting
    search-tools.ts      search_icons, search_logos, search_stock_photos, search_vectors, search_emoji
    suggest-asset.ts     suggest_asset — natural-language search across providers
    suggest-plan.ts      planSuggestion — sentence → asset types + wordings to try
    asset-lookup.ts      lookupAsset — resolve "<provider>:<id>" through the seam
    get-asset.ts         get_asset — full details and links
    get-svg.ts           get_svg — the SVG markup itself, optionally colored
    list-providers.ts    list_providers — every provider + availability + notes
  providers/
    registry.ts          createProviders(config) — the one list; one entry per provider
    iconify.ts           Iconify (from asset-finder-mcp)
    svgrepo.ts           SVG Repo (from asset-finder-mcp) — EXPERIMENTAL, see below
    openmoji.ts          OpenMoji adapter → openmoji-core.ts (bundled index of a pinned release)
    wikimedia.ts         Wikimedia Commons adapter → wikimedia-core.ts (MediaWiki API)
    flaticon.ts          Flaticon adapter → flaticon-core.ts (API v3 auth + downloads)
    storyset.ts          Storyset adapter → storyset-core.ts (scraping + SVG helpers)
    pexels.ts            Pexels (from asset-finder-mcp)
    unsplash.ts          Unsplash (from asset-finder-mcp)
    pixabay.ts           Pixabay (from asset-finder-mcp)
    logo-dev.ts          Logo.dev (from asset-finder-mcp)
  app/                   The web app: landing page, dashboard, docs and playground (see Web app)
    index.ts             handleApp + withApiKeys — all that worker.ts knows of it
    shell.ts             What every page shares: head, sidebar, security headers
    pages/               The pages
    catalog.ts           The tools as the docs show them
    store.ts             All the dashboard's data, in one SQLite Durable Object
    public/              Scripts and styles: plain JavaScript modules, no build step, all public
tests/                   bun test — seams: utils, provider cores, registry, MCP server,
                         and the bundled Worker over HTTP (tests/app/)
```

A **provider** is a deep module: an external source's whole contract
(auth, search, fetch, formats) behind the small `Provider` interface in
`src/types.ts`. Asset ids are namespaced (`iconify:mdi:home`,
`wikimedia:File:Arrow.svg`, `flaticon:2589192`), so `get_asset` can route
any id back to its provider. A provider whose required env keys are
missing reports itself *not configured* in `list_providers` and returns
empty results — never an error.

**The escape hatch.** One extension exists on the seam:
`Provider.registerTools?(server, env)`, for providers whose value does
not fit search/getById. Exactly one provider uses it — Storyset, whose
palette extraction and SVG recoloring are tools, not searches. Everything
else lives on the two-method seam.

## Providers

| Provider | Assets | Keys | Notes |
|---|---|---|---|
| `iconify` | icons | — | 200+ open icon libraries via the Iconify API |
| `svgrepo` | vectors, illustrations | — | **Experimental, off by default**: SVG Repo has no official API; this uses its undocumented endpoint (see below) |
| `openmoji` | emoji | — | CC BY-SA 4.0 emoji set |
| `wikimedia` | icons, illustrations | — | Open-licensed SVGs from Wikimedia Commons, official MediaWiki API |
| `storyset` | illustrations | — | storyset.com illustrations + native `storyset_*` tools |
| `flaticon` | icons | `FLATICON_API_KEY` | Flaticon API v3; attribution required, author kept on every asset |
| `flaticon-web` | icons | — | **Experimental, off by default**: parses flaticon.com's public pages (PNG only); its bot filter blocks many networks |
| `pexels` | stock photos | `PEXELS_API_KEY` | |
| `unsplash` | stock photos | `UNSPLASH_ACCESS_KEY` | |
| `pixabay` | photos, vectors, illustrations | `PIXABAY_API_KEY` | |
| `logo-dev` | logos | `LOGO_DEV_TOKEN` | Brand logos by domain or name; optional `LOGO_DEV_SECRET_KEY` adds search with several candidates |

**SVG Repo is experimental.** Our own research found no official SVG
Repo API: no developer documentation, the site behind a Vercel
checkpoint, and its `/api/v1/search` endpoint undocumented (a live check
during this migration returned HTTP 429). The provider is carried over
from upstream because it works when the endpoint cooperates, and
`list_providers` flags it verbatim. Wikimedia Commons is the official
keyless SVG source on this server.

**Off by default.** `svgrepo` and `flaticon-web` refused every request
sent from production in December 2026, so they only added error messages
to results. To turn them on, name them in `wrangler.jsonc` (a variable set
only in the dashboard is lost on the next deploy):

```jsonc
"vars": { "EXPERIMENTAL_PROVIDERS": "svgrepo,flaticon-web" }
```

## Tools

Cross-provider: `search_icons` (Iconify + Flaticon), `search_vectors`
(Wikimedia Commons), `search_emoji`, `search_logos`,
`search_stock_photos`, `suggest_asset`, `get_asset`, `get_svg`,
`list_providers`.

Storyset native (via the escape hatch): `storyset_search`,
`storyset_get_illustration`, `storyset_download`,
`storyset_extract_palette`, `storyset_recolor_svg`.

Tool results follow each tool's convention: cross-provider tools return
AI-formatted text — each result with the `ID` that `get_asset` accepts,
each failed provider named, and an error result only when every provider
searched failed; Storyset's tools return JSON payloads, with failures
as error results carrying `{ "error": string }`. A recolored Storyset file is
linked as `/f/recolor.svg?src=…&map=…` on this deployment, which rebuilds it
on request (`PROVIDER_ROUTES` in `src/providers/registry.ts`).

`get_svg` returns the markup as its first text and the license as its
second. It refuses files over 50,000 characters and files with markup that
can run code (scripts, event handlers, embedded HTML).

## Dashboard

`/dashboard` shows and manages the running server:

| Page | What it does |
|---|---|
| Usage | Tool calls per day, by tool and by client; kept for 90 days |
| API keys | Create, disable, expire, regenerate and delete keys |
| Sources | Every provider, what turns it on, and a live test of each |
| Connect | Setup for each kind of client, with the key filled in |
| Settings | Who can use the server, who can log in, logged-in browsers |

It needs two secrets. Without them the rest of the server works as before
and the login page says what is missing:

```bash
openssl rand -base64 32 | wrangler secret put ENCRYPTION_KEY
wrangler secret put ADMIN_TOKEN   # at least 24 random characters; you log in with it
```

Changing `ENCRYPTION_KEY` later makes the stored keys unreadable: they keep
working, but have to be regenerated to be shown again.

**Keys are optional until you say otherwise.** Clients without one keep
working and are counted together as "Without a key". Setting
`REQUIRE_API_KEY` to `"true"` in `wrangler.jsonc` closes `/mcp` to them; the
daily live check then needs a key of its own in the GitHub secret
`DESIGN_MCP_API_KEY`. A disabled, expired or deleted key is always refused.

**Login by email** is built in but off: it needs a domain enabled for
[Cloudflare Email Sending](https://developers.cloudflare.com/email-service/)
in the account that runs this Worker. The settings are described in
`wrangler.jsonc`.

## Develop

Requires Node ≥ 20 (`.nvmrc` pins 22; Wrangler 4 needs it) and Bun.

```bash
bun install
bun test              # full suite
bun run typecheck     # tsc --noEmit
bun run dev           # wrangler dev (local Worker); the dashboard needs ADMIN_TOKEN and ENCRYPTION_KEY in .dev.vars
bun run check:live [origin]  # ask the deployed server for real assets
bun run build:openmoji  # regenerate the bundled emoji index after bumping its version
```

## Deploy

```bash
bun run deploy        # wrangler deploy → Worker named "design-mcp-server"
```

Provider secrets are set per provider, never committed:

```bash
wrangler secret put FLATICON_API_KEY   # and/or PEXELS_API_KEY,
                                       # UNSPLASH_ACCESS_KEY, PIXABAY_API_KEY,
                                       # LOGO_DEV_TOKEN, LOGO_DEV_SECRET_KEY
```

MCP client config once deployed:

```json
{ "mcpServers": { "design-mcp-server": { "url": "https://design-mcp-server.<account>.workers.dev/mcp" } } }
```

### Daily live check

`.github/workflows/live-check.yml` runs `scripts/live-check.ts` against
production every day at 03:23 UTC (or by hand from the Actions tab) and
fails when a source that should work does not. Sources that refuse requests
at times (Wikimedia search, SVG Repo, flaticon-web) only show as warnings.
Providers that need a key or are off by default are included once the
deployment has them ready.

## Previews

Every pull request runs `.github/workflows/preview.yml`: install, `bun
test`, and typecheck — then a **non-production preview** of the Worker is
deployed with `wrangler preview` and the workflow comments the
preview URL on the PR, updating that same comment on every push. A
preview has its own dashboard data and never touches production, which changes only on
merge + deploy. Previews deploy only once the owner adds
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub repo
secrets; until then the deploy step skips gracefully and tests still
gate the PR.

## Adding a provider

1. Implement `Provider` (`name`, `available`, `search`, optional
   `getById`) in `src/providers/<name>.ts`; put the source's contract in
   `src/providers/<name>-core.ts` when it is more than a thin call.
2. Map results onto the unified `Asset` — ids namespaced as
   `<name>:<native id>`, license as the `LicenseType` enum (map the
   source's label; don't invent precision), author preserved when the
   source provides one.
3. Add one entry in `src/providers/registry.ts`; if the provider needs
   a key, read it in `src/config.ts` and let `available` follow it.
4. Tests at the seams: the core's contract with a fake fetch, and the
   provider's availability/mapping. `bun test` green + typecheck clean.

## What changed in the migration (0.2.0)

The previous root had its own unified shape (`src/core/assets.ts`) and a
registration-style seam (each provider registered its own tools). The
asset-finder shape won; the mapping for anyone diffing old payloads:

| Previous root | This root |
|---|---|
| `kind: "icon" \| "illustration" \| …` | `type: "icon" \| "illustration" \| …` (plus `vector`, `emoji`, `stock-photo`) |
| `license: string` (free text, e.g. `"LGPL"`) | `license: LicenseType` enum (`"lgpl"` → `"free-for-commercial"`); raw labels do not survive |
| `provider: "wikimedia"` + bare native `id` | `source: "Wikimedia Commons"` + namespaced `id` (`"wikimedia:File:…"`) |
| `assetUrl` / `pageUrl` | `url` / `downloadUrl` / `sourceUrl` |
| Per-provider tools only (`iconify_search_icons`, …) | Cross-provider tools (`search_icons`, `get_asset`, …); per-provider tools survive only via the escape hatch (Storyset) |

## Web app

`src/app/` serves one web app, with one menu on every page but the landing page, behind
`handleApp(request, env, ctx)`. That function returns `null` for every path
that is not its own, so the JSON routes (`/health`, `/api/providers`), `/mcp`
and the 404 are untouched by it. There is no build step and nothing is loaded
from other sites, except the playground's calls to Iconify.

| Route | Page |
|---|---|
| `/` | Landing: a sample of what the tools return, what this deployment can find, and how to connect (`Accept: application/json` still gets the JSON service info) |
| `/dashboard` | The [Dashboard](#dashboard), behind a login |
| `/docs` | Guide: connecting a client, the `wrangler secret put` list from `src/config.ts`, architecture, adding a provider |
| `/docs/providers` | Live provider cards from the registry for the request's env (name, ready/not-configured, description and note where the provider seam exposes them) |
| `/docs/tools` | The real tool catalog — the cross-provider tools plus Storyset's native tools, with parameters from their zod schemas and an example call each |
| `/playground` | Live Iconify search in the browser against the public Iconify API; each result can be copied as its `get_asset` id (`iconify:<prefix>:<name>`) or its SVG |

The old addresses `/providers` and `/tools` redirect to the pages under
`/docs`. The app's files, login and API are under `/app/`.

## Acknowledgements

This codebase was built based on / derived from the following upstream
repositories:

- **Erfangit23/asset-finder-mcp** (MIT) — the architectural base of this
  root: the unified Asset model, the Provider seam, the utility modules,
  the cross-provider tools, and seven of the eleven providers.
- **better-auth/better-icons** (MIT) — the original Iconify Worker code
  this project was first seeded from; its Cloudflare Worker MCP pattern
  (Streamable HTTP transport, Iconify tooling) underlies `src/worker.ts`.
- **EngDawood/MCP-STORYSET** — the source of the Storyset logic
  (storyset.com parsing, palette extraction, SVG recoloring) ported into
  `src/providers/storyset-core.ts`.

And it stands on these data sources, whose content remains under their
own licenses and terms: the **Iconify API**, the **Flaticon API**,
**Storyset**, and **Wikimedia Commons** — alongside OpenMoji, SVG Repo,
Pexels, Unsplash, Pixabay and Logo.dev. Full attribution details are in
[THIRD_PARTY.md](THIRD_PARTY.md).
