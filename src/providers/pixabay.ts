/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 */
import type { Asset, Provider, ProviderConfig, SearchParams, SearchResult } from "../types.js";
import { LRUCache } from "../utils/cache.js";
import { colorFamily, type ColorFamily } from "../utils/color.js";
import { globalFetch, type FetchDeps, type FetchLike } from "../utils/fetch.js";

/**
 * Pixabay provider — free photos, vectors, and illustrations.
 * Requires API key. Free tier: 100 requests/min.
 * API docs: https://pixabay.com/api/docs/
 */

const API_BASE = "https://pixabay.com/api";
const CACHE = new LRUCache<SearchResult>(200, 15 * 60 * 1000);

interface PixabayHit {
  id: number;
  pageURL: string;
  type: string;
  tags: string;
  previewURL: string;
  previewWidth: number;
  previewHeight: number;
  webformatURL: string;
  webformatWidth: number;
  webformatHeight: number;
  largeImageURL: string;
  fullHDURL: string;
  imageURL: string;
  imageWidth: number;
  imageHeight: number;
  imageSize: number;
  views: number;
  downloads: number;
  favorites: number;
  likes: number;
  comments: number;
  user_id: number;
  user: string;
  userImageURL: string;
}

interface PixabayResponse {
  total: number;
  totalHits: number;
  hits: PixabayHit[];
}

/** The values Pixabay accepts for our color names. */
const COLORS: Record<ColorFamily, string> = {
  red: "red", orange: "orange", yellow: "yellow", green: "green", teal: "turquoise", blue: "blue",
  purple: "lilac", pink: "pink", brown: "brown", black: "black", gray: "gray", white: "white",
};

function toAsset(hit: PixabayHit): Asset {
  const type = hit.type === "vector" ? "vector" as const
    : hit.type === "illustration" ? "illustration" as const
    : "stock-photo" as const;

  return {
    id: `pixabay:${hit.id}`,
    type,
    title: hit.tags.split(",").slice(0, 3).join(", "),
    description: hit.tags,
    url: hit.pageURL,
    previewUrl: hit.previewURL,
    downloadUrl: hit.largeImageURL,
    format: "jpg",
    width: hit.imageWidth,
    height: hit.imageHeight,
    author: hit.user,
    source: "Pixabay",
    sourceUrl: "https://pixabay.com",
    license: "free-for-commercial",
    licenseUrl: "https://pixabay.com/service/license/",
    tags: hit.tags.split(",").map((t) => t.trim()),
  };
}

export class PixabayProvider implements Provider {
  name = "pixabay";
  available = false;
  private apiKey: string;
  private fetchFn: FetchLike;

  constructor(config: ProviderConfig, deps: FetchDeps = {}) {
    this.apiKey = config.pixabayApiKey ?? "";
    this.available = !!this.apiKey;
    this.fetchFn = deps.fetchFn ?? globalFetch;
  }

  async search(params: SearchParams): Promise<SearchResult> {
    if (!this.available) {
      return { assets: [], total: 0, provider: this.name, query: params.query };
    }

    const { query, limit = 20, offset = 0, color } = params;
    const perPage = Math.min(Math.max(limit, 3), 200); // the API's range
    const page = Math.floor(offset / perPage) + 1;
    const cacheKey = `pixabay:${query}:${limit}:${page}:${color ?? "any"}`;

    const cached = CACHE.get(cacheKey);
    if (cached) return cached;

    const family = color ? colorFamily(color) : null;
    const data = await this.request({
      q: query,
      per_page: String(perPage),
      page: String(page),
      ...(family ? { colors: COLORS[family] } : {}),
      image_type: "all",
    });

    const assets = data.hits.map(toAsset);

    const result: SearchResult = {
      assets,
      total: data.totalHits,
      provider: this.name,
      query,
    };

    CACHE.set(cacheKey, result);
    return result;
  }

  async getById(id: string): Promise<Asset | null> {
    const native = id.replace(/^pixabay:/, "");
    if (!this.available || !/^\d+$/.test(native)) return null;
    const { hits } = await this.request({ id: native });
    return hits[0] ? toAsset(hits[0]) : null;
  }

  private async request(params: Record<string, string>): Promise<PixabayResponse> {
    const res = await this.fetchFn(`${API_BASE}/?${new URLSearchParams({ key: this.apiKey, ...params })}`);
    // The URL carries the key, so it stays out of the message.
    if (!res.ok) throw new Error(`Pixabay API error: ${res.status} ${res.statusText}`);
    return (await res.json()) as PixabayResponse;
  }
}
