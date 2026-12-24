/**
 * OpenMoji provider — open-source emoji set, CC BY-SA 4.0, no API key.
 * https://openmoji.org/ — the data and matching live in ./openmoji-core.ts;
 * this class is the thin adapter onto the unified Provider seam.
 */
import type { Asset, Provider, SearchParams, SearchResult } from "../types.js";
import { findEmoji, searchEmoji, type Emoji } from "./openmoji-core.js";

function toAsset(emoji: Emoji): Asset {
  return {
    id: `openmoji:${emoji.hexcode}`,
    type: "emoji",
    title: emoji.name,
    url: emoji.svgUrl,
    downloadUrl: emoji.svgUrl,
    format: "svg",
    source: "OpenMoji",
    sourceUrl: "https://openmoji.org",
    license: "cc-by-sa",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    tags: emoji.tags,
  };
}

export class OpenMojiProvider implements Provider {
  name = "openmoji";
  available = true;

  async search({ query, limit = 20, offset = 0 }: SearchParams): Promise<SearchResult> {
    const matches = searchEmoji(query);
    return {
      assets: matches.slice(offset, offset + limit).map(toAsset),
      total: matches.length,
      provider: this.name,
      query,
    };
  }

  async getById(id: string): Promise<Asset | null> {
    const emoji = findEmoji(id.replace(/^openmoji:/, ""));
    return emoji ? toAsset(emoji) : null;
  }
}
