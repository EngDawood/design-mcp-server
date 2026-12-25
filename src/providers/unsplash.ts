/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 */
import type { Asset, Provider, ProviderConfig, SearchParams, SearchResult } from "../types.js";
import { LRUCache } from "../utils/cache.js";
import { colorFamily, type ColorFamily } from "../utils/color.js";
import { globalFetch, type FetchDeps, type FetchLike } from "../utils/fetch.js";

/**
 * Unsplash provider — free stock photos.
 * Requires API key (Access Key). Free tier: 50 requests/hour.
 * API docs: https://unsplash.com/developers
 */

const API_BASE = "https://api.unsplash.com";
const CACHE = new LRUCache<SearchResult>(150, 15 * 60 * 1000);

interface UnsplashPhoto {
  id: string;
  width: number;
  height: number;
  description: string | null;
  alt_description: string | null;
  urls: {
    raw: string;
    full: string;
    regular: string;
    small: string;
    thumb: string;
  };
  user: {
    name: string;
    links: { html: string };
  };
  links: {
    html: string;
    download: string;
  };
  color: string | null;
  tags?: { title: string }[];
}

interface UnsplashResponse {
  total: number;
  total_pages: number;
  results: UnsplashPhoto[];
}

/** The only values Unsplash accepts; pink, brown and gray take the nearest. */
const COLORS: Record<ColorFamily, string> = {
  red: "red", orange: "orange", yellow: "yellow", green: "green", teal: "teal", blue: "blue",
  purple: "purple", pink: "magenta", brown: "orange", black: "black", gray: "black_and_white", white: "white",
};

function toAsset(photo: UnsplashPhoto): Asset {
  return {
    id: `unsplash:${photo.id}`,
    type: "stock-photo",
    title: photo.alt_description || photo.description || `Photo by ${photo.user.name}`,
    description: photo.alt_description ?? photo.description ?? undefined,
    url: photo.links.html,
    previewUrl: photo.urls.small,
    downloadUrl: photo.urls.full,
    format: "jpg",
    width: photo.width,
    height: photo.height,
    author: photo.user.name,
    authorUrl: photo.user.links.html,
    source: "Unsplash",
    sourceUrl: "https://unsplash.com",
    license: "free-for-commercial",
    licenseUrl: "https://unsplash.com/license",
    tags: photo.tags?.map((t) => t.title),
    colorPalette: photo.color ? [photo.color] : undefined,
  };
}

export class UnsplashProvider implements Provider {
  name = "unsplash";
  available = false;
  private apiKey: string;
  private fetchFn: FetchLike;

  constructor(config: ProviderConfig, deps: FetchDeps = {}) {
    this.apiKey = config.unsplashApiKey ?? "";
    this.available = !!this.apiKey;
    this.fetchFn = deps.fetchFn ?? globalFetch;
  }

  async search(params: SearchParams): Promise<SearchResult> {
    if (!this.available) {
      return { assets: [], total: 0, provider: this.name, query: params.query };
    }

    const { query, limit = 20, offset = 0, color } = params;
    const perPage = Math.min(limit, 30);
    const page = Math.floor(offset / perPage) + 1;
    const cacheKey = `unsplash:${query}:${limit}:${page}:${color ?? "any"}`;

    const cached = CACHE.get(cacheKey);
    if (cached) return cached;

    const url = new URL(`${API_BASE}/search/photos`);
    url.searchParams.set("query", query);
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("page", String(page));
    const family = color ? colorFamily(color) : null;
    if (family) url.searchParams.set("color", COLORS[family]);

    const data = await this.getJson<UnsplashResponse>(url.toString());
    if (!data) throw new Error("Unsplash API error: 404");

    const assets = data.results.map(toAsset);

    const result: SearchResult = {
      assets,
      total: data.total,
      provider: this.name,
      query,
    };

    CACHE.set(cacheKey, result);
    return result;
  }

  async getById(id: string): Promise<Asset | null> {
    const native = id.replace(/^unsplash:/, "");
    if (!this.available || !/^[\w-]+$/.test(native)) return null;
    const photo = await this.getJson<UnsplashPhoto>(`${API_BASE}/photos/${native}`);
    return photo ? toAsset(photo) : null;
  }

  /** Null on 404. */
  private async getJson<T>(url: string): Promise<T | null> {
    const res = await this.fetchFn(url, { headers: { Authorization: `Client-ID ${this.apiKey}` } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Unsplash API error: ${res.status} ${res.statusText}`);
    return (await res.json()) as T;
  }
}
