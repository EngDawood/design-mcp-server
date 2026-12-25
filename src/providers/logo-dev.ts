/**
 * Adapted from asset-finder-mcp (MIT, Erfangit23) — see THIRD_PARTY.md.
 */
import type { Asset, Provider, ProviderConfig, SearchParams, SearchResult } from "../types.js";
import { LRUCache } from "../utils/cache.js";
import { globalFetch, type FetchDeps, type FetchLike } from "../utils/fetch.js";

/**
 * Logo.dev provider — brand logos. Docs: https://www.logo.dev/docs
 *
 * Logo.dev has two keys. The publishable token serves images: by domain, or
 * by name for the single best match. The optional secret key adds real name
 * search with several candidates. The token is part of every image URL by
 * design; the secret only ever travels in a header.
 *
 * An unknown brand normally gets a made-up monogram; `fallback=404` turns
 * that off, so every logo returned here is a real one.
 */

const CDN_BASE = "https://img.logo.dev";
const SEARCH_URL = "https://api.logo.dev/v2/search";
const SEARCH_MAX = 25;
const CACHE = new LRUCache<SearchResult>(200, 60 * 60 * 1000); // 1 hour

const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
/** Native id of a logo found by brand name rather than by domain. */
const NAME_PREFIX = "name/";

interface SearchResponse {
  data?: { name: string; domain: string }[];
}

export class LogoDevProvider implements Provider {
  name = "logo-dev";
  available = false;
  note =
    "Logos are trademarks of their owners. Logo.dev's free plan requires a visible \"Logos provided by Logo.dev\" link in commercial projects. Set LOGO_DEV_SECRET_KEY as well to get several candidates per brand name instead of one.";
  private token: string;
  private secretKey?: string;
  private fetchFn: FetchLike;

  constructor(config: ProviderConfig, deps: FetchDeps = {}) {
    this.token = config.logoDevToken ?? "";
    this.secretKey = config.logoDevSecretKey;
    this.available = !!this.token;
    this.fetchFn = deps.fetchFn ?? globalFetch;
  }

  async search({ query, limit = 10 }: SearchParams): Promise<SearchResult> {
    const result: SearchResult = { assets: [], total: 0, provider: this.name, query };
    if (!this.available) return result;

    const cacheKey = `logo-dev:${query}:${limit}`;
    const cached = CACHE.get(cacheKey);
    if (cached) return cached;

    const wanted = query.trim().toLowerCase();
    if (DOMAIN.test(wanted)) {
      result.assets = await this.lookUp(wanted, query);
    } else if (this.secretKey) {
      result.assets = await this.searchByName(query, limit, this.secretKey);
    } else {
      result.assets = await this.lookUp(NAME_PREFIX + wanted, query);
    }
    result.total = result.assets.length;

    CACHE.set(cacheKey, result);
    return result;
  }

  async getById(id: string): Promise<Asset | null> {
    if (!this.available) return null;
    const native = id.replace(/^logo-dev:/, "");
    const isName = native.startsWith(NAME_PREFIX) && native.length > NAME_PREFIX.length;
    if (!isName && !DOMAIN.test(native)) return null;
    const title = isName ? native.slice(NAME_PREFIX.length) : native;
    return (await this.lookUp(native, title))[0] ?? null;
  }

  private async searchByName(query: string, limit: number, secretKey: string): Promise<Asset[]> {
    const params = new URLSearchParams({ q: query, limit: String(Math.min(limit, SEARCH_MAX)) });
    const res = await this.fetchFn(`${SEARCH_URL}?${params}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    if (!res.ok) throw new Error(`Logo.dev search error: ${res.status}`);
    const { data = [] } = (await res.json()) as SearchResponse;
    return data.map((brand) => this.toAsset(brand.domain, brand.name));
  }

  /** The logo at a native id, checked to exist: one asset, or none. */
  private async lookUp(native: string, title: string): Promise<Asset[]> {
    const asset = this.toAsset(native, title);
    const res = await this.fetchFn(asset.url);
    await res.body?.cancel();
    if (res.status === 404) return [];
    // The URL carries the token, so it stays out of the message.
    if (!res.ok) throw new Error(`Logo.dev error: ${res.status}`);
    return [asset];
  }

  private toAsset(native: string, title: string): Asset {
    const isName = native.startsWith(NAME_PREFIX);
    const url = this.imageUrl(native, 512);
    return {
      id: `logo-dev:${native}`,
      type: "logo",
      title,
      description: isName ? `Best match for the name "${title}"; check it is the right brand` : `Logo of ${native}`,
      url,
      previewUrl: this.imageUrl(native, 128),
      downloadUrl: url,
      format: "png",
      source: "Logo.dev",
      sourceUrl: isName ? "https://logo.dev" : `https://${native}`,
      license: "free-for-commercial",
      licenseUrl: "https://logo.dev/terms",
    };
  }

  private imageUrl(native: string, size: number): string {
    const path = native.split("/").map(encodeURIComponent).join("/");
    const params = new URLSearchParams({ token: this.token, size: String(size), format: "png", fallback: "404" });
    return `${CDN_BASE}/${path}?${params}`;
  }
}
