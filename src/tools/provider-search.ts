/**
 * Searching several providers at once — the one place that knows how.
 *
 * Every cross-provider search tool needs the same behaviour: query each
 * provider in parallel, isolate failures, apply the license filter, honour
 * the caller's limit (some sources return more than asked: Iconify never
 * fewer than 32), and say plainly what was found and what failed.
 * `searchProviders` hides all of it; tools only choose providers and words.
 */
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { AssetType, LicenseType, Provider, SearchResult } from "../types.js";
import { COLOR_FAMILIES, colorFamily } from "../utils/color.js";
import { filterByLicense } from "../utils/license-filter.js";
import { formatSearchResultsForAI } from "../utils/normalize.js";

/** Which providers can answer for each asset type. */
export const PROVIDERS_BY_TYPE: Record<AssetType, string[]> = {
  icon: ["iconify", "flaticon", "flaticon-web"],
  logo: ["logo-dev"],
  "stock-photo": ["pexels", "unsplash", "pixabay"],
  vector: ["wikimedia", "svgrepo"],
  emoji: ["openmoji"],
  illustration: ["storyset", "wikimedia", "svgrepo"],
};

const MAX_LIMIT = 100;

const LICENSES = [
  "mit",
  "cc0",
  "cc-by",
  "cc-by-sa",
  "cc-by-nc",
  "free-for-commercial",
  "personal-only",
] as const satisfies readonly LicenseType[];

export const querySchema = z.string().trim().min(1);

export const limitSchema = (defaultLimit: number) =>
  z
    .number()
    .int()
    .min(1)
    .max(MAX_LIMIT)
    .optional()
    .default(defaultLimit)
    .describe(`Max results per provider (default ${defaultLimit}, max ${MAX_LIMIT})`);

export const licenseSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.enum(LICENSES))
  .optional()
  .describe(
    `Filter by license: ${LICENSES.join(", ")}. free-for-commercial also matches mit, cc0 and cc-by`,
  );

const COLOR_HELP = `a hex color (e.g. '#3498db') or one of ${COLOR_FAMILIES.join(", ")}`;

export const colorSchema = z
  .string()
  .refine((c) => colorFamily(c) !== null, `Expected ${COLOR_HELP}`)
  .optional()
  .describe(`Filter by color: ${COLOR_HELP}. Sources that only know color names get the nearest one`);

export interface ProviderSearch {
  query: string;
  /** Wordings to try, in order, for a provider the query finds nothing in. */
  fallbacks?: string[];
  limit: number;
  license?: LicenseType;
  color?: string;
}

export interface ProviderSearchOutcome {
  /** One entry per provider that matched, already filtered and capped. */
  results: SearchResult[];
  /** One readable line per provider that failed. */
  failures: string[];
}

export async function searchProviders(
  providers: Provider[],
  search: ProviderSearch,
): Promise<ProviderSearchOutcome> {
  const settled = await Promise.allSettled(providers.map((p) => searchOne(p, search)));

  const outcome: ProviderSearchOutcome = { results: [], failures: [] };
  settled.forEach((s, i) => {
    if (s.status === "rejected") outcome.failures.push(providerFailure(providers[i]!, s.reason));
    else if (s.value) outcome.results.push(s.value);
  });
  return outcome;
}

/** The first wording with matches left after the license filter, or null. */
async function searchOne(
  provider: Provider,
  { query, fallbacks = [], limit, license, color }: ProviderSearch,
): Promise<SearchResult | null> {
  for (const wording of [query, ...fallbacks]) {
    const result = await provider.search({ query: wording, limit, ...(color ? { color } : {}) });
    const matching = filterByLicense(result.assets, license);
    if (matching.length === 0) continue;
    return {
      ...result,
      // The source's own total counts matches the license filter removed.
      total: license ? matching.length : result.total,
      assets: matching.slice(0, limit),
    };
  }
  return null;
}

export function providerFailure(provider: Provider, reason: unknown): string {
  const message = reason instanceof Error ? reason.message : String(reason);
  return `Provider "${provider.name}" failed: ${message}`;
}

/**
 * Render an outcome: results first, failures after. It is an error result
 * only when nothing could be searched, i.e. every provider failed.
 */
export function searchResponse(
  { results, failures }: ProviderSearchOutcome,
  opts: { empty: string; header?: string; searched: number; notes?: string[] },
): CallToolResult {
  const sections = results.map(formatSearchResultsForAI);
  const allFailed = failures.length > 0 && failures.length === opts.searched;
  if (sections.length === 0 && !allFailed) sections.push(opts.empty);
  else if (sections.length > 0 && opts.header) sections[0] = `${opts.header}\n\n${sections[0]}`;
  return {
    content: [{ type: "text", text: [...sections, ...(opts.notes ?? []), ...failures].join("\n\n---\n\n") }],
    ...(allFailed ? { isError: true } : {}),
  };
}

export function textResult(text: string, isError = false): CallToolResult {
  return { content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) };
}
