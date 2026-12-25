import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createProviders } from "../src/providers/registry.js";
import { fetchWithin } from "../src/utils/fetch.js";

describe("fetchWithin", () => {
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      if (path === "/fast") return new Response("ok");
      if (path === "/slow") await Bun.sleep(2_000);
      // Headers at once, then a body that never ends.
      return new Response(new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode("…")) }));
    },
  });
  afterAll(() => server.stop(true));
  const url = (path: string) => new URL(path, server.url).href;

  test("passes an answer through", async () => {
    expect(await (await fetchWithin(1_000)(url("/fast"))).text()).toBe("ok");
  });

  test("a source that does not answer is an error that says so", async () => {
    await expect(fetchWithin(50)(url("/slow"))).rejects.toThrow("no answer within 0.05 seconds");
  });

  test("a body that stalls is cut off too", async () => {
    const res = await fetchWithin(80)(url("/stalls"));
    await expect(res.text()).rejects.toThrow();
  });
});

describe("every provider", () => {
  const realFetch = globalThis.fetch;
  let signals: unknown[];
  beforeEach(() => {
    signals = [];
    globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
      signals.push(init?.signal);
      return new Response("{}", { status: 503 });
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const keys = {
    pexelsApiKey: "k", unsplashApiKey: "k", pixabayApiKey: "k",
    logoDevToken: "k", logoDevSecretKey: "k", flaticonApiKey: "k",
  };
  const offline = ["openmoji"]; // searches its bundled index

  test.each(createProviders(keys).map((p) => [p.name, p] as const))("%s requests can time out", async (name, provider) => {
    await provider.search({ query: "timeout check" }).catch(() => {});
    expect(signals.length > 0).toBe(!offline.includes(name));
    for (const signal of signals) expect(signal).toBeInstanceOf(AbortSignal);
  });
});
