/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 */
import type { Asset, LicenseType, Provider, SearchParams, SearchResult } from "../types.js";
import { LRUCache } from "../utils/cache.js";
import { globalFetch, type FetchDeps, type FetchLike } from "../utils/fetch.js";

/**
 * Iconify provider — 200,000+ icons across 150+ icon sets.
 * Free, no API key required.
 * API docs: https://iconify.design/docs/api/
 */

const API_BASE = "https://api.iconify.design";
const CACHE = new LRUCache<SearchResult>(300, 30 * 60 * 1000); // 30 min cache

/** "prefix:name", the only shape Iconify gives an icon. */
const ICON_NAME = /^([a-z0-9]+(?:-[a-z0-9]+)*):([a-z0-9]+(?:-[a-z0-9]+)*)$/;

interface IconifyCollection {
  name: string;
  total: number;
  license?: { title: string; spdx?: string; url?: string };
}

type IconifyCollections = Record<string, IconifyCollection | undefined>;

interface IconifySearchResponse {
  icons: string[];
  total: number;
  collections?: IconifyCollections;
}

interface IconifyIconData {
  icons?: Record<string, unknown>;
  aliases?: Record<string, unknown>;
}

/**
 * SPDX id → unified license, first match wins. Open-source licenses without
 * an enum value of their own permit commercial use, as on Wikimedia; the
 * exact name stays in the asset's description.
 */
const LICENSES: [RegExp, LicenseType][] = [
  [/^mit/i, "mit"],
  [/^(cc0|unlicense)/i, "cc0"],
  [/^cc-by-nc/i, "cc-by-nc"],
  [/^cc-by-sa/i, "cc-by-sa"],
  [/^cc-by/i, "cc-by"],
  [/^(apache|isc|bsd|mpl|ofl|l?gpl)/i, "free-for-commercial"],
];

function toAsset(iconName: string, collection: IconifyCollection | undefined): Asset {
  // "/mdi/home.svg": the "mdi:home" form is a 404 here.
  const url = `${API_BASE}/${iconName.replace(":", "/")}.svg`;
  const prefix = iconName.split(":")[0]!;
  const license = collection?.license;
  return {
    id: `iconify:${iconName}`,
    type: "icon",
    title: iconName,
    description: collection
      ? `${collection.name} icon set${license ? ` (${license.title})` : ""}`
      : undefined,
    url,
    previewUrl: `${url}?color=%236667eb`,
    downloadUrl: url,
    format: "svg",
    source: "Iconify",
    sourceUrl: `https://icon-sets.iconify.design/${prefix}/`,
    license: LICENSES.find(([spdx]) => spdx.test(license?.spdx ?? ""))?.[1] ?? "unknown",
    licenseUrl: license?.url,
    tags: [prefix],
  };
}

export class IconifyProvider implements Provider {
  name = "iconify";
  available = true;
  private fetchFn: FetchLike;

  constructor(deps: FetchDeps = {}) {
    this.fetchFn = deps.fetchFn ?? globalFetch;
  }

  async search(params: SearchParams): Promise<SearchResult> {
    const { query, limit = 20, offset = 0 } = params;
    const cacheKey = `iconify:${query}:${limit}:${offset}`;

    const cached = CACHE.get(cacheKey);
    if (cached) return cached;

    const data = await this.getJson<IconifySearchResponse>("/search", {
      query,
      limit: String(limit),
      start: String(offset),
    });
    if (!data) throw new Error("Iconify API error: 404");

    const result: SearchResult = {
      assets: data.icons.map((icon) => toAsset(icon, data.collections?.[icon.split(":")[0]!])),
      total: data.total,
      provider: this.name,
      query,
    };

    CACHE.set(cacheKey, result);
    return result;
  }

  async getById(id: string): Promise<Asset | null> {
    const iconName = id.replace(/^iconify:/, "");
    const [, prefix, name] = ICON_NAME.exec(iconName) ?? [];
    if (!prefix || !name) return null;

    const [data, collections] = await Promise.all([
      this.getJson<IconifyIconData>(`/${prefix}.json`, { icons: name }),
      this.getJson<IconifyCollections>("/collections", { prefixes: prefix }),
    ]);
    if (!data?.icons?.[name] && !data?.aliases?.[name]) return null;
    return toAsset(iconName, collections?.[prefix]);
  }

  /** Null on 404: that is how Iconify says an icon set does not exist. */
  private async getJson<T>(path: string, params: Record<string, string>): Promise<T | null> {
    const res = await this.fetchFn(`${API_BASE}${path}?${new URLSearchParams(params)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Iconify API error: ${res.status} ${res.statusText}`);
    return (await res.json()) as T;
  }
}
