/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Provider } from "../types.js";
import { providerFailure, textResult } from "./provider-search.js";

/**
 * The get_asset tool — fetch a specific asset by its ID.
 * Useful when the AI has already found an asset and needs to get
 * its full details or download URL.
 */
export function registerGetAssetTool(server: McpServer, providers: Provider[]) {
  server.tool(
    "get_asset",
    "Get full details for a specific asset by the ID shown in search results (e.g. 'iconify:mdi:home'). Returns the asset URL, download URL, license info, and metadata.",
    {
      id: z.string().describe("Asset ID from a search result (e.g. 'iconify:mdi:home', 'wikimedia:File:Arrow.svg')"),
    },
    async ({ id }) => {
      const provider = providers.find((p) => id.startsWith(`${p.name}:`));
      if (!provider) {
        return textResult(`Unknown asset ID format: ${id}. Expected format: <provider>:<asset-id>`, true);
      }
      if (!provider.available) {
        return textResult(`Provider "${provider.name}" is not configured. See list_providers for setup.`, true);
      }
      if (!provider.getById) {
        return textResult(
          `Provider "${provider.name}" does not support lookup by ID. Use the links in its search results instead.`,
          true,
        );
      }

      let asset;
      try {
        asset = await provider.getById(id);
      } catch (e) {
        return textResult(providerFailure(provider, e), true);
      }
      if (!asset) return textResult(`Asset not found: ${id}`, true);

      const parts = [
        `Asset: ${asset.title}`,
        `ID: ${asset.id}`,
        `Type: ${asset.type}`,
        `URL: ${asset.url}`,
        `Format: ${asset.format}`,
        `License: ${asset.license}${asset.licenseUrl ? ` (${asset.licenseUrl})` : ""}`,
        `Source: ${asset.source}`,
      ];
      if (asset.previewUrl) parts.push(`Preview: ${asset.previewUrl}`);
      if (asset.downloadUrl) parts.push(`Download: ${asset.downloadUrl}`);
      if (asset.width && asset.height) parts.push(`Dimensions: ${asset.width}x${asset.height}`);
      if (asset.author) parts.push(`Author: ${asset.author}`);
      if (asset.description) parts.push(`Description: ${asset.description}`);

      return textResult(parts.join("\n"));
    },
  );
}
