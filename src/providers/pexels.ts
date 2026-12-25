/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 */
import type { Asset, Provider, ProviderConfig, SearchParams, SearchResult } from "../types.js";
import { LRUCache } from "../utils/cache.js";
import { colorFamily, toHex, type ColorFamily } from "../utils/color.js";
import { globalFetch, type FetchDeps, type FetchLike } from "../utils/fetch.js";

/**
 * Pexels provider — free stock photos and videos.
 * Requires API key. Free tier: 200 requests/hour, 20,000/month.
 * API docs: https://www.pexels.com/api/
 */

const API_BASE = "https://api.pexels.com/v1";
const CACHE = new LRUCache<SearchResult>(200, 15 * 60 * 1000); // 15 min

interface PexelsPhoto {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer: string;
  photographer_url: string;
  src: {
    original: string;
    large: string;
    medium: string;
    small: string;
    portrait: string;
    landscape: string;
    tiny: string;
  };
  alt: string;
}

interface PexelsResponse {
  page: number;
  per_page: number;
  photos: PexelsPhoto[];
  total_results: number;
}

/** Pexels also takes any hex; these are its words for our color names. */
const COLORS: Record<ColorFamily, string> = {
  red: "red", orange: "orange", yellow: "yellow", green: "green", teal: "turquoise", blue: "blue",
  purple: "violet", pink: "pink", brown: "brown", black: "black", gray: "gray", white: "white",
};

function toAsset(photo: PexelsPhoto): Asset {
  return {
    id: `pexels:${photo.id}`,
    type: "stock-photo",
    title: photo.alt || `Photo by ${photo.photographer}`,
    description: photo.alt,
    url: photo.url,
    previewUrl: photo.src.medium,
    downloadUrl: photo.src.large,
    format: "jpg",
    width: photo.width,
    height: photo.height,
    author: photo.photographer,
    authorUrl: photo.photographer_url,
    source: "Pexels",
    sourceUrl: "https://www.pexels.com",
    license: "free-for-commercial",
    licenseUrl: "https://www.pexels.com/license/",
  };
}

export class PexelsProvider implements Provider {
  name = "pexels";
  available = false;
  private apiKey: string;
  private fetchFn: FetchLike;

  constructor(config: ProviderConfig, deps: FetchDeps = {}) {
    this.apiKey = config.pexelsApiKey ?? "";
    this.available = !!this.apiKey;
    this.fetchFn = deps.fetchFn ?? globalFetch;
  }

  async search(params: SearchParams): Promise<SearchResult> {
    if (!this.available) {
      return { assets: [], total: 0, provider: this.name, query: params.query };
    }

    const { query, limit = 20, offset = 0, color } = params;
    const perPage = Math.min(limit, 80);
    const page = Math.floor(offset / perPage) + 1;
    const cacheKey = `pexels:${query}:${limit}:${page}:${color ?? "any"}`;

    const cached = CACHE.get(cacheKey);
    if (cached) return cached;

    const url = new URL(`${API_BASE}/search`);
    url.searchParams.set("query", query);
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("page", String(page));
    const family = color ? colorFamily(color) : null;
    if (family) url.searchParams.set("color", toHex(color!) ?? COLORS[family]);

    const data = await this.getJson<PexelsResponse>(url.toString());
    if (!data) throw new Error("Pexels API error: 404");

    const assets = data.photos.map(toAsset);

    const result: SearchResult = {
      assets,
      total: data.total_results,
      provider: this.name,
      query,
    };

    CACHE.set(cacheKey, result);
    return result;
  }

  async getById(id: string): Promise<Asset | null> {
    const native = id.replace(/^pexels:/, "");
    if (!this.available || !/^\d+$/.test(native)) return null;
    const photo = await this.getJson<PexelsPhoto>(`${API_BASE}/photos/${native}`);
    return photo ? toAsset(photo) : null;
  }

  /** Null on 404. */
  private async getJson<T>(url: string): Promise<T | null> {
    const res = await this.fetchFn(url, { headers: { Authorization: this.apiKey } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Pexels API error: ${res.status} ${res.statusText}`);
    return (await res.json()) as T;
  }
}
