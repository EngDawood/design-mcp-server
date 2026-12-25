import { describe, test, expect } from "bun:test";
import { PexelsProvider } from "../src/providers/pexels.js";
import { PixabayProvider } from "../src/providers/pixabay.js";
import { UnsplashProvider } from "../src/providers/unsplash.js";
import { registerSearchTools } from "../src/tools/search-tools.js";
import { call, connectTools, fakeFetch, stubProvider } from "./helpers.js";

/** Trimmed from each API's documented example response. */
const PEXELS_PHOTO = {
  id: 2014422, width: 3024, height: 3024,
  url: "https://www.pexels.com/photo/brown-rocks-2014422/",
  photographer: "Joey Farina", photographer_url: "https://www.pexels.com/@joey",
  src: { original: "o.jpeg", large: "l.jpeg", medium: "m.jpeg" },
  alt: "Brown Rocks",
};
const UNSPLASH_PHOTO = {
  id: "Dwu85P9SOIk", width: 2448, height: 3264, color: "#6E633A",
  description: "A man drinking a coffee.", alt_description: null,
  urls: { raw: "raw", full: "full", regular: "regular", small: "small", thumb: "thumb" },
  user: { name: "Jeff Sheldon", links: { html: "https://unsplash.com/@ugmonk" } },
  links: { html: "https://unsplash.com/photos/Dwu85P9SOIk", download: "d" },
};
const PIXABAY_HIT = {
  id: 195893, pageURL: "https://pixabay.com/en/blossom-195893/", type: "photo",
  tags: "blossom, bloom, flower", previewURL: "p.jpg", largeImageURL: "large.jpg",
  imageWidth: 4000, imageHeight: 2250, user: "Josch13",
};

const pexels = (fetchFn: any) => new PexelsProvider({ pexelsApiKey: "k-pexels" }, { fetchFn });
const unsplash = (fetchFn: any) => new UnsplashProvider({ unsplashApiKey: "k-unsplash" }, { fetchFn });
const pixabay = (fetchFn: any) => new PixabayProvider({ pixabayApiKey: "k-pixabay" }, { fetchFn });

describe("photo search: each API gets a color it accepts", () => {
  const sent = async (make: (f: any) => { search: Function }, param: string, color: string) => {
    const { fetchFn, calls } = fakeFetch(() => ({ photos: [], results: [], hits: [] }));
    await make(fetchFn).search({ query: "sky", color });
    return calls[0]!.url.searchParams.get(param);
  };

  test("Pexels takes a hex with its #, or its own names", async () => {
    expect(await sent(pexels, "color", "3498db")).toBe("#3498db");
    expect(await sent(pexels, "color", "purple")).toBe("violet");
    expect(await sent(pexels, "color", "teal")).toBe("turquoise");
  });

  test("Unsplash takes names from its fixed list", async () => {
    expect(await sent(unsplash, "color", "#3498db")).toBe("blue");
    expect(await sent(unsplash, "color", "#ff69b4")).toBe("magenta");
    expect(await sent(unsplash, "color", "gray")).toBe("black_and_white");
  });

  test("Pixabay takes names from its fixed list", async () => {
    expect(await sent(pixabay, "colors", "#3498db")).toBe("blue");
    expect(await sent(pixabay, "colors", "#9b59b6")).toBe("lilac");
  });
});

describe("photo search: page size stays inside each API's range", () => {
  test.each([
    ["pixabay", pixabay, 1, "3"],
    ["pexels", pexels, 100, "80"],
    ["unsplash", unsplash, 100, "30"],
  ] as const)("%s", async (_name, make, limit, expected) => {
    const { fetchFn, calls } = fakeFetch(() => ({ photos: [], results: [], hits: [] }));
    await make(fetchFn).search({ query: `size ${limit}`, limit });
    expect(calls[0]!.url.searchParams.get("per_page")).toBe(expected);
  });
});

describe("photo getById", () => {
  test("Pexels", async () => {
    const { fetchFn, calls } = fakeFetch(() => PEXELS_PHOTO);
    expect(await pexels(fetchFn).getById("pexels:2014422")).toMatchObject({
      id: "pexels:2014422", title: "Brown Rocks", author: "Joey Farina", downloadUrl: "l.jpeg",
    });
    expect(calls[0]!.url.href).toBe("https://api.pexels.com/v1/photos/2014422");
    expect(new Headers(calls[0]!.init?.headers).get("Authorization")).toBe("k-pexels");
  });

  test("Unsplash", async () => {
    const { fetchFn, calls } = fakeFetch(() => UNSPLASH_PHOTO);
    expect(await unsplash(fetchFn).getById("unsplash:Dwu85P9SOIk")).toMatchObject({
      id: "unsplash:Dwu85P9SOIk", title: "A man drinking a coffee.", author: "Jeff Sheldon",
    });
    expect(calls[0]!.url.href).toBe("https://api.unsplash.com/photos/Dwu85P9SOIk");
  });

  test("Pixabay", async () => {
    const { fetchFn, calls } = fakeFetch(() => ({ total: 1, totalHits: 1, hits: [PIXABAY_HIT] }));
    expect(await pixabay(fetchFn).getById("pixabay:195893")).toMatchObject({
      id: "pixabay:195893", author: "Josch13", downloadUrl: "large.jpg",
    });
    expect(calls[0]!.url.searchParams.get("id")).toBe("195893");
  });

  test("a photo that does not exist is null", async () => {
    const missing = fakeFetch(() => new Response("", { status: 404 })).fetchFn;
    expect(await pexels(missing).getById("pexels:1")).toBeNull();
    expect(await unsplash(missing).getById("unsplash:nope")).toBeNull();
    const noHits = fakeFetch(() => ({ total: 0, totalHits: 0, hits: [] })).fetchFn;
    expect(await pixabay(noHits).getById("pixabay:1")).toBeNull();
  });

  test("a malformed id is null without a request", async () => {
    const { fetchFn, calls } = fakeFetch(() => ({}));
    expect(await pexels(fetchFn).getById("pexels:../search")).toBeNull();
    expect(await unsplash(fetchFn).getById("unsplash:a/b")).toBeNull();
    expect(await pixabay(fetchFn).getById("pixabay:abc")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  test("an API failure is an error without the key in it", async () => {
    const { fetchFn } = fakeFetch(() => new Response("", { status: 429 }));
    for (const [provider, id] of [[pexels(fetchFn), "pexels:1"], [unsplash(fetchFn), "unsplash:a"], [pixabay(fetchFn), "pixabay:1"]] as const) {
      const error = await provider.getById(id).then(() => null, (e: Error) => e);
      expect(error?.message).toContain("429");
      expect(error?.message).not.toContain("k-");
    }
  });
});

describe("search_stock_photos color", () => {
  test("something that is not a color is an error, not an unfiltered search", async () => {
    const stub = stubProvider("pexels", () => []);
    const client = await connectTools((server) => registerSearchTools(server, [stub]));
    const { text, isError } = await call(client, "search_stock_photos", { query: "sky", color: "banana" });
    expect(isError).toBe(true);
    expect(text).toContain("hex");
    expect(stub.queries).toEqual([]);
  });
});
