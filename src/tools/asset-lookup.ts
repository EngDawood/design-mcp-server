/**
 * Resolving "<provider>:<id>" to an asset — shared by every tool that takes
 * an asset ID. Whatever goes wrong comes back as one readable line.
 */
import { z } from "zod";
import type { Asset, Provider } from "../types.js";
import { providerFailure } from "./provider-search.js";

export const assetIdSchema = z
  .string()
  .describe("Asset ID from a search result (e.g. 'iconify:mdi:home', 'wikimedia:File:Arrow.svg')");

export type AssetLookup = { asset: Asset; error?: undefined } | { asset?: undefined; error: string };

export async function lookupAsset(providers: Provider[], id: string): Promise<AssetLookup> {
  const provider = providers.find((p) => id.startsWith(`${p.name}:`));
  if (!provider) {
    return { error: `Unknown asset ID format: ${id}. Expected format: <provider>:<asset-id>` };
  }
  if (!provider.available) {
    return { error: `Provider "${provider.name}" is not configured. See list_providers for setup.` };
  }
  if (!provider.getById) {
    return {
      error: `Provider "${provider.name}" does not support lookup by ID. Use the links in its search results instead.`,
    };
  }
  try {
    const asset = await provider.getById(id);
    return asset ? { asset } : { error: `Asset not found: ${id}` };
  } catch (e) {
    return { error: providerFailure(provider, e) };
  }
}
