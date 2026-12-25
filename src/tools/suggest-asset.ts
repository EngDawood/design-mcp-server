/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AssetType, Provider } from "../types.js";
import {
  PROVIDERS_BY_TYPE,
  licenseSchema,
  limitSchema,
  querySchema,
  searchProviders,
  searchResponse,
  textResult,
} from "./provider-search.js";
import { planSuggestion } from "./suggest-plan.js";

const ASSET_TYPES = Object.keys(PROVIDERS_BY_TYPE) as [AssetType, ...AssetType[]];

/** Logo search guesses brand names, so it runs only when a logo is asked for. */
const DEFAULT_TYPES = ASSET_TYPES.filter((t) => t !== "logo");

/**
 * The suggest_asset tool: the AI describes what it needs in a sentence;
 * ./suggest-plan.ts reads the sentence, ./provider-search.ts runs the plan.
 */
export function registerSuggestTool(server: McpServer, providers: Provider[]) {
  server.tool(
    "suggest_asset",
    "Smart asset suggestion — describe what you need in natural language and get matching assets across all sources (icons, logos, stock photos, vectors, emoji, illustrations). Picks the provider(s) from your wording and simplifies the search until something matches. Use this when you're not sure which specific asset type to search for.",
    {
      description: querySchema.describe("Description of what you need, in English for best results. Name the subject and, if you know it, the asset type. Examples: 'modern minimalist icon for a settings menu in blue', 'professional headshot photo for a team page', 'Stripe company logo', 'cute cat emoji'"),
      limit: limitSchema(5),
      license: licenseSchema,
      preferred_type: z.enum(ASSET_TYPES).optional().describe("Asset type to search. If omitted, it is read from the description; if the description names none, every type except logo is searched."),
    },
    async ({ description, limit, license, preferred_type }) => {
      const plan = planSuggestion(description);
      const asked = preferred_type ? [preferred_type] : plan.types;
      const types = asked.length > 0 ? asked : DEFAULT_TYPES;

      const serving = (type: AssetType) => providers.filter((p) => PROVIDERS_BY_TYPE[type].includes(p.name));
      const ready = providers.filter((p) => p.available && types.some((t) => serving(t).includes(p)));
      // Only a type someone asked for is worth a note; the defaults are our choice.
      const notes = asked
        .filter((t) => !serving(t).some((p) => p.available))
        .map(
          (t) =>
            `No ${t} provider is configured (${serving(t).map((p) => p.name).join(", ")}). See list_providers for setup, or set preferred_type to search another type.`,
        );
      if (ready.length === 0) return textResult(notes.join("\n"));

      const [query, ...fallbacks] = plan.queries;
      const outcome = await searchProviders(ready, { query: query!, fallbacks, limit, license });
      return searchResponse(outcome, {
        header: `Suggestions for: "${description}"\nSearched: ${ready.map((p) => p.name).join(", ")}`,
        empty: `No assets found for "${description}" (tried: ${plan.queries.map((q) => `"${q}"`).join(", ")}). Try a simpler description.`,
        searched: ready.length,
        notes,
      });
    },
  );
}
