import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { SERVER_NAME, VERSION } from "../constants.js";
import type { Asset, Provider } from "../types.js";
import { toHex } from "../utils/color.js";
import { globalFetch, type FetchDeps } from "../utils/fetch.js";
import { assetIdSchema, lookupAsset } from "./asset-lookup.js";
import { textResult } from "./provider-search.js";

/** A larger file would crowd out the conversation it is returned into. */
const MAX_CHARS = 50_000;

/** Some file hosts, Wikimedia among them, refuse requests that do not identify themselves. */
const USER_AGENT = `${SERVER_NAME}/${VERSION} (https://github.com/EngDawood/design-mcp-server)`;

/**
 * Markup that can execute once pasted into a page. Not a sanitizer: such a
 * file is refused, never cleaned up. The files come from public sources.
 */
const ACTIVE_CONTENT =
  /<script|<foreignObject|<iframe|<[^>]*[\s"'/]on[a-z]+\s*=|=\s*["']?\s*(?:javascript:|data:text\/html)/i;

/**
 * The get_svg tool — the markup of one SVG asset, ready to paste into HTML
 * or JSX. get_asset only gives links, and many clients cannot follow them.
 */
export function registerGetSvgTool(server: McpServer, providers: Provider[], deps: FetchDeps = {}) {
  const fetchFn = deps.fetchFn ?? globalFetch;
  server.tool(
    "get_svg",
    "Get the SVG markup of an asset by its ID, ready to paste into HTML or JSX. Best for icons, emoji and simple vectors; a file over 50,000 characters (many illustrations) returns its link instead. Use get_asset for links and metadata.",
    {
      id: assetIdSchema,
      color: z
        .string()
        .refine((c) => toHex(c) !== null, "Expected a hex color, e.g. '#3498db'")
        .optional()
        .describe(
          "Hex color for single-color icons (replaces currentColor). Files with fixed colors stay unchanged; recolor Storyset files with storyset_recolor_svg",
        ),
    },
    async ({ id, color }) => {
      const { asset, error } = await lookupAsset(providers, id);
      if (!asset) return textResult(error, true);

      const link = asset.downloadUrl ?? asset.url;
      if (asset.format !== "svg") return textResult(`${id} is a ${asset.format} file, not an SVG: ${link}`, true);

      let file: string;
      try {
        const res = await fetchFn(link, { headers: { "User-Agent": USER_AGENT } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        file = await res.text();
      } catch (e) {
        return textResult(`Could not download ${link}: ${e instanceof Error ? e.message : String(e)}`, true);
      }

      const svg = embeddable(file);
      if (!svg) return textResult(`${link} did not return an SVG that can be embedded. Use the link instead.`, true);
      if (svg.length > MAX_CHARS) {
        return textResult(`${id} is too large to return (${svg.length} characters). Use the file: ${link}`, true);
      }
      if (ACTIVE_CONTENT.test(svg)) {
        return textResult(`${id} contains markup that can run code, so it is not returned for pasting: ${link}`, true);
      }

      const hex = color ? toHex(color) : null;
      const colored = hex ? svg.replace(/currentColor/gi, hex) : svg;
      const notes = [credit(asset)];
      if (hex && colored === svg) notes.push("The color was not applied: this file has fixed colors.");
      return {
        content: [
          { type: "text", text: colored },
          { type: "text", text: notes.join("\n") },
        ],
      };
    },
  );
}

/** The bare <svg> element: a declaration or doctype is invalid inside HTML. */
function embeddable(file: string): string | null {
  // Entities are defined in the doctype, so the markup breaks without it.
  if (/<!ENTITY/i.test(file)) return null;
  const markup = file.replace(/<!--[\s\S]*?-->/g, "").replace(/^\s*(?:<\?[^>]*>|<!DOCTYPE[^>]*>|\s)*/i, "").trim();
  return /^<svg[\s/>]/i.test(markup) && /(?:<\/svg|\/)>$/i.test(markup) ? markup : null;
}

function credit(asset: Asset): string {
  return [
    `${asset.id} from ${asset.source}`,
    ...(asset.author ? [`Author: ${asset.author}`] : []),
    `License: ${asset.license}${asset.licenseUrl ? ` (${asset.licenseUrl})` : ""}`,
  ].join("\n");
}
