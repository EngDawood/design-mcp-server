import { describe, test, expect } from "bun:test";
import { registerSearchTools } from "../src/tools/search-tools.js";
import { registerGetAssetTool } from "../src/tools/get-asset.js";
import type { Provider } from "../src/types.js";
import { asset, call, connectTools, failingProvider, stubProvider } from "./helpers.js";

const connect = (providers: Provider[]) =>
  connectTools((server) => {
    registerSearchTools(server, providers);
    registerGetAssetTool(server, providers);
  });

const countIds = (text: string) => text.match(/^\s*ID: /gm)?.length ?? 0;

describe("search tools: limit", () => {
  test("limit caps the results even when a source returns more than asked", async () => {
    // Iconify's API never returns fewer than 32 matches.
    const iconify = stubProvider("iconify", () =>
      Array.from({ length: 32 }, (_, i) => asset(`iconify:mdi:home-${i}`)),
    );
    const { text } = await call(await connect([iconify]), "search_icons", { query: "home", limit: 3 });
    expect(countIds(text)).toBe(3);
    expect(text).toContain("showing 3");
  });

  test("the license filter runs before the cap, so matches past the limit still count", async () => {
    const iconify = stubProvider("iconify", () => [
      asset("iconify:a:1", "cc-by-sa"),
      asset("iconify:a:2", "cc-by-sa"),
      asset("iconify:b:1", "mit"),
    ]);
    const { text } = await call(await connect([iconify]), "search_icons", {
      query: "home",
      limit: 1,
      license: "mit",
    });
    expect(text).toContain("iconify:b:1");
    expect(text).toContain("Found 1 iconify results");
  });

  test.each([0, -5, 2.5, 101])("limit %p is rejected", async (limit) => {
    const iconify = stubProvider("iconify", () => []);
    const { isError } = await call(await connect([iconify]), "search_icons", { query: "home", limit });
    expect(isError).toBe(true);
    expect(iconify.queries).toEqual([]);
  });

  test("a blank query is rejected", async () => {
    const { isError } = await call(await connect([stubProvider("iconify", () => [])]), "search_icons", {
      query: "  ",
    });
    expect(isError).toBe(true);
  });
});

describe("search tools: license", () => {
  test("license is case-insensitive", async () => {
    const iconify = stubProvider("iconify", () => [asset("iconify:mdi:home")]);
    const { text } = await call(await connect([iconify]), "search_icons", { query: "home", license: "MIT" });
    expect(text).toContain("iconify:mdi:home");
  });

  test("an unknown license is an error naming the valid ones, not an empty result", async () => {
    const iconify = stubProvider("iconify", () => [asset("iconify:mdi:home")]);
    const { text, isError } = await call(await connect([iconify]), "search_icons", {
      query: "home",
      license: "banana",
    });
    expect(isError).toBe(true);
    expect(text).toContain("cc-by-sa");
  });
});

describe("search tools: provider failures", () => {
  test("search_stock_photos names a failed provider beside the working one's results", async () => {
    const client = await connect([
      stubProvider("pexels", () => [asset("pexels:1")]),
      failingProvider("unsplash", "Unsplash API error: 400"),
    ]);
    const { text, isError } = await call(client, "search_stock_photos", { query: "sky" });
    expect(text).toContain("pexels:1");
    expect(text).toContain('Provider "unsplash" failed: Unsplash API error: 400');
    expect(isError).toBe(false);
  });

  test("it is an error result when every provider failed", async () => {
    const client = await connect([failingProvider("pexels", "Pexels API error: 429")]);
    const { text, isError } = await call(client, "search_stock_photos", { query: "sky" });
    // Nothing was searched, so "no results" would be a false claim.
    expect(text).toBe('Provider "pexels" failed: Pexels API error: 429');
    expect(isError).toBe(true);
  });

  test("no matches is stated plainly, next to any failure", async () => {
    const client = await connect([
      stubProvider("wikimedia", () => []),
      failingProvider("svgrepo", "SVG Repo API error: 429"),
    ]);
    const { text, isError } = await call(client, "search_vectors", { query: "zzz" });
    expect(text).toContain('No vector results found for "zzz".');
    expect(text).toContain('Provider "svgrepo" failed');
    expect(isError).toBe(false);
  });
});

describe("get_asset", () => {
  test("a provider failure is an error result naming the provider", async () => {
    const client = await connect([
      stubProvider("wikimedia", () => [], {
        getById: async () => {
          throw new Error("HTTP 429");
        },
      }),
    ]);
    const { text, isError } = await call(client, "get_asset", { id: "wikimedia:File:Arrow.svg" });
    expect(isError).toBe(true);
    expect(text).toBe('Provider "wikimedia" failed: HTTP 429');
  });

  test("a provider without id lookup says so instead of claiming the asset is missing", async () => {
    const client = await connect([stubProvider("pexels", () => [])]);
    const { text, isError } = await call(client, "get_asset", { id: "pexels:1" });
    expect(isError).toBe(true);
    expect(text).toContain('"pexels" does not support lookup by ID');
  });

  test("an unconfigured provider is named as such, not as a missing asset", async () => {
    const client = await connect([
      stubProvider("pexels", () => [], { available: false, getById: async () => null }),
    ]);
    const { text, isError } = await call(client, "get_asset", { id: "pexels:1" });
    expect(isError).toBe(true);
    expect(text).toContain('Provider "pexels" is not configured');
  });

  test("shows the description, where a source names its exact license", async () => {
    const client = await connect([
      stubProvider("iconify", () => [], {
        getById: async (id) => ({ ...asset(id), description: "Lucide icon set (ISC)" }),
      }),
    ]);
    const { text } = await call(client, "get_asset", { id: "iconify:lucide:home" });
    expect(text).toContain("Description: Lucide icon set (ISC)");
  });
});
