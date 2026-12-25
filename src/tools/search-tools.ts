/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 *
 * Each tool here is a choice of providers plus its own wording; how a
 * search runs lives in ./provider-search.ts.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Provider } from "../types.js";
import {
  PROVIDERS_BY_TYPE,
  licenseSchema,
  limitSchema,
  querySchema,
  searchProviders,
  searchResponse,
  textResult,
  type ProviderSearch,
} from "./provider-search.js";

/**
 * Registers all search tools on the MCP server.
 */
export function registerSearchTools(server: McpServer, providers: Provider[]) {
  /** Search the named providers, or explain that none of them is usable. */
  async function run(
    names: string[],
    search: ProviderSearch,
    wording: { kind: string; unavailable: string },
  ) {
    const ready = providers.filter((p) => names.includes(p.name) && p.available);
    if (ready.length === 0) return textResult(wording.unavailable);
    return searchResponse(await searchProviders(ready, search), {
      empty: `No ${wording.kind} results found for "${search.query}".`,
      searched: ready.length,
    });
  }

  // [design-mcp-server] Upstream searched Iconify only; on this root the
  // icon tool also queries Flaticon (when configured) and the keyless but
  // experimental flaticon-web.
  server.tool(
    "search_icons",
    "Search for icons from 200,000+ icons across 150+ icon sets (Iconify), plus Flaticon when configured (official API, or the experimental keyless flaticon-web provider). Returns SVG/PNG icons with their ID and license info. Perfect for finding UI icons, app icons, and symbols.",
    {
      query: querySchema.describe("Search term for icons (e.g. 'settings gear', 'home', 'user avatar')"),
      limit: limitSchema(10),
      license: licenseSchema,
    },
    (search) =>
      run(PROVIDERS_BY_TYPE.icon, search, {
        kind: "icon",
        unavailable: "No icon providers available.",
      }),
  );

  server.tool(
    "search_logos",
    "Search for brand and company logos by brand name or domain. Returns PNG logo links that can be used directly. A domain (e.g. 'stripe.com') is the most precise query. Requires LOGO_DEV_TOKEN.",
    {
      query: querySchema.describe("Brand name or domain (e.g. 'Stripe', 'Coca Cola', 'stripe.com')"),
      limit: limitSchema(5),
    },
    (search) =>
      run(PROVIDERS_BY_TYPE.logo, search, {
        kind: "logo",
        unavailable:
          "Logo provider not available. Set LOGO_DEV_TOKEN environment variable to enable brand logo search. Get a free token at https://logo.dev",
      }),
  );

  server.tool(
    "search_stock_photos",
    "Search for free stock photos from Pexels, Unsplash, and Pixabay. Photos are free for commercial use. Set PEXELS_API_KEY, UNSPLASH_ACCESS_KEY, or PIXABAY_API_KEY env vars to enable respective providers.",
    {
      query: querySchema.describe("Search term (e.g. 'mountain landscape', 'office workspace', 'team meeting')"),
      limit: limitSchema(10),
      color: z.string().optional().describe("Filter by hex color (e.g. '#3498db' or '3498db')"),
      license: licenseSchema,
    },
    (search) =>
      run(PROVIDERS_BY_TYPE["stock-photo"], search, {
        kind: "stock photo",
        unavailable:
          "No stock photo providers available. Set one of: PEXELS_API_KEY, UNSPLASH_ACCESS_KEY, or PIXABAY_API_KEY environment variables.\n\nGet free API keys at:\n- Pexels: https://www.pexels.com/api/\n- Unsplash: https://unsplash.com/developers\n- Pixabay: https://pixabay.com/api/docs/",
      }),
  );

  // [design-mcp-server] Upstream searched SVG Repo only; on this root
  // Wikimedia Commons (official API, stable) is searched alongside it.
  // SVG Repo itself is experimental — see the provider's note.
  server.tool(
    "search_vectors",
    "Search for SVG vectors and illustrations from Wikimedia Commons (open-licensed, official API) and SVG Repo (experimental, undocumented endpoint). Returns downloadable SVG files with their ID and license information.",
    {
      query: querySchema.describe("Search term (e.g. 'arrow', 'chart graph', 'phone mobile')"),
      limit: limitSchema(15),
      license: licenseSchema,
    },
    (search) =>
      run(PROVIDERS_BY_TYPE.vector, search, {
        kind: "vector",
        unavailable: "No vector providers available.",
      }),
  );

  server.tool(
    "search_emoji",
    "Search for open-source emoji from OpenMoji. Returns SVG emoji files. All emoji are CC BY-SA 4.0 licensed.",
    {
      query: querySchema.describe("Search term (e.g. 'happy face', 'rocket', 'heart love')"),
      limit: limitSchema(10),
    },
    (search) =>
      run(PROVIDERS_BY_TYPE.emoji, search, {
        kind: "emoji",
        unavailable: "OpenMoji provider not available.",
      }),
  );
}
