/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Provider } from "../types.js";
import { assetIdSchema, lookupAsset } from "./asset-lookup.js";
import { textResult } from "./provider-search.js";

/**
 * The get_asset tool — fetch a specific asset by its ID.
 * Useful when the AI has already found an asset and needs to get
 * its full details or download URL.
 */
export function registerGetAssetTool(server: McpServer, providers: Provider[]) {
  server.tool(
    "get_asset",
    "Get full details for a specific asset by the ID shown in search results (e.g. 'iconify:mdi:home'). Returns the asset URL, download URL, license info, and metadata.",
    { id: assetIdSchema },
    async ({ id }) => {
      const { asset, error } = await lookupAsset(providers, id);
      if (!asset) return textResult(error, true);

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
