import { describe, test, expect } from "bun:test";
import { LogoDevProvider } from "../src/providers/logo-dev.js";
import { fakeFetch } from "./helpers.js";

const png = () => new Response("png", { headers: { "Content-Type": "image/png" } });
const TOKEN = { logoDevToken: "pk_test" };
const BOTH = { ...TOKEN, logoDevSecretKey: "sk_test" };

describe("LogoDevProvider without a secret key", () => {
  test("a domain is looked up as it is, and the url is the logo image", async () => {
    const { fetchFn, calls } = fakeFetch(png);
    const { assets } = await new LogoDevProvider(TOKEN, { fetchFn }).search({ query: "Stripe.com" });
    expect(calls.map((c) => c.url.pathname)).toEqual(["/stripe.com"]);
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({
      id: "logo-dev:stripe.com",
      type: "logo",
      format: "png",
      sourceUrl: "https://stripe.com",
    });
    const url = new URL(assets[0]!.url);
    expect(url.origin + url.pathname).toBe("https://img.logo.dev/stripe.com");
    expect(url.searchParams.get("token")).toBe("pk_test");
    // Logo.dev serves JPG unless asked, and a made-up monogram for unknown brands.
    expect(url.searchParams.get("format")).toBe("png");
    expect(url.searchParams.get("fallback")).toBe("404");
  });

  test("a brand name is looked up by name, never guessed as a domain", async () => {
    const { fetchFn, calls } = fakeFetch(png);
    const { assets } = await new LogoDevProvider(TOKEN, { fetchFn }).search({ query: "Coca Cola", limit: 5 });
    expect(calls.map((c) => c.url.pathname)).toEqual(["/name/coca%20cola"]);
    expect(assets.map((a) => a.id)).toEqual(["logo-dev:name/coca cola"]);
    expect(assets[0]!.title).toBe("Coca Cola");
  });

  test("an unknown brand has no results", async () => {
    const { fetchFn } = fakeFetch(() => new Response("", { status: 404 }));
    const result = await new LogoDevProvider(TOKEN, { fetchFn }).search({ query: "zzz unknown" });
    expect(result).toMatchObject({ assets: [], total: 0 });
  });

  test("a rejected token is an error that does not leak the token", async () => {
    const { fetchFn } = fakeFetch(() => new Response("", { status: 401 }));
    const search = new LogoDevProvider(TOKEN, { fetchFn }).search({ query: "rejected token" });
    await expect(search).rejects.toThrow("401");
    await expect(search).rejects.not.toThrow("pk_test");
  });
});

describe("LogoDevProvider with a secret key", () => {
  const search = () =>
    fakeFetch(() => ({
      data: [
        { object: "search_result", name: "Target", domain: "target.com", logo_url: "https://img.logo.dev/target.com?token=x" },
        { object: "search_result", name: "Target Australia", domain: "target.com.au", logo_url: "https://img.logo.dev/target.com.au?token=x" },
      ],
      metadata: { request_id: "r" },
    }));

  test("a brand name uses real search, with the secret only in the header", async () => {
    const { fetchFn, calls } = search();
    const { assets } = await new LogoDevProvider(BOTH, { fetchFn }).search({ query: "target", limit: 40 });
    expect(assets.map((a) => [a.id, a.title])).toEqual([
      ["logo-dev:target.com", "Target"],
      ["logo-dev:target.com.au", "Target Australia"],
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.origin + calls[0]!.url.pathname).toBe("https://api.logo.dev/v2/search");
    expect(calls[0]!.url.searchParams.get("limit")).toBe("25"); // the API's maximum
    expect(new Headers(calls[0]!.init?.headers).get("Authorization")).toBe("Bearer sk_test");
    expect(JSON.stringify([calls[0]!.url, assets])).not.toContain("sk_test");
  });

  test("a domain needs no search", async () => {
    const { fetchFn, calls } = fakeFetch(png);
    await new LogoDevProvider(BOTH, { fetchFn }).search({ query: "figma.com" });
    expect(calls.map((c) => c.url.hostname)).toEqual(["img.logo.dev"]);
  });
});

describe("LogoDevProvider.getById", () => {
  test.each(["logo-dev:shopify.com", "logo-dev:name/coca cola"])("%s resolves", async (id) => {
    const { fetchFn } = fakeFetch(png);
    expect((await new LogoDevProvider(TOKEN, { fetchFn }).getById(id))?.id).toBe(id);
  });

  test("unknown and malformed ids are null", async () => {
    const { fetchFn, calls } = fakeFetch(() => new Response("", { status: 404 }));
    const provider = new LogoDevProvider(TOKEN, { fetchFn });
    expect(await provider.getById("logo-dev:nosuch.example")).toBeNull();
    expect(await provider.getById("logo-dev:ticker/AAPL?x=1")).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

test("without a token the provider is unavailable and quiet", async () => {
  const provider = new LogoDevProvider({ logoDevSecretKey: "sk_test" });
  expect(provider.available).toBe(false);
  expect((await provider.search({ query: "stripe" })).assets).toEqual([]);
  expect(await provider.getById("logo-dev:stripe.com")).toBeNull();
});
