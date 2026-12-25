import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { StorysetProvider } from "../src/providers/storyset.js";
import type { ProviderEnv } from "../src/types.js";
import worker from "../src/worker.js";
import { call, connectTools } from "./helpers.js";

const SVG_URL = "https://stories.freepiklabs.com/storage/11961/Team-goals.svg";
const SVG = `<svg><path fill="#407bff"/><path fill="#407BFF"/><path fill="#263238"/></svg>`;
const ORIGIN = "https://design.example";

const page = (slug: string, style: string) =>
  `<meta property="og:image" content="https://stories.freepiklabs.com/storage/1/${slug}-${style}.png"/>
   <img src="https://stories.freepiklabs.com/storage/2/${slug}-${style}.svg"/>`;

const realFetch = globalThis.fetch;
let requested: string[];
let svgBody: string;

beforeEach(() => {
  requested = [];
  svgBody = SVG;
  globalThis.fetch = (async (input: unknown) => {
    const url = String(input);
    requested.push(url);
    if (url === SVG_URL) return new Response(svgBody, { headers: { "Content-Type": "image/svg+xml" } });
    const [, slug, style] = /\/illustration\/([^/]+)\/([^/]+)$/.exec(url) ?? [];
    if (slug === "team-goals") return new Response(page(slug, style!));
    return new Response("missing", { status: 404 });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

async function tool(name: string, args: Record<string, unknown>, env: ProviderEnv = {}) {
  const client = await connectTools((server) => new StorysetProvider().registerTools(server, env));
  const { text, isError } = await call(client, name, args);
  return { data: JSON.parse(text), isError };
}

describe("StorysetProvider.getById", () => {
  test("returns the style named in the id", async () => {
    const asset = await new StorysetProvider().getById("storyset:team-goals/rafiki");
    expect(asset).toMatchObject({
      id: "storyset:team-goals/rafiki",
      description: "rafiki style",
      url: "https://stories.freepiklabs.com/storage/2/team-goals-rafiki.svg",
      sourceUrl: "https://storyset.com/illustration/team-goals/rafiki",
    });
  });

  test("an id without a style, as older results had, is amico", async () => {
    expect((await new StorysetProvider().getById("storyset:team-goals"))?.id).toBe("storyset:team-goals/amico");
  });

  test("unknown and malformed ids are null", async () => {
    expect(await new StorysetProvider().getById("storyset:nope/bro")).toBeNull();
    requested = [];
    expect(await new StorysetProvider().getById("storyset:../../terms")).toBeNull();
    expect(requested).toEqual([]);
  });
});

describe("recoloring through the tools", () => {
  const blueToRed = { "#407bff": "#e91e63" };

  test.each([
    ["storyset_recolor_svg", { source: SVG_URL, mapping: blueToRed }],
    ["storyset_download", { asset_url: SVG_URL, recolor: blueToRed }],
  ])("%s returns a link to the recolored file", async (name, args) => {
    const { data } = await tool(name, args, { PUBLIC_ORIGIN: ORIGIN });
    expect(data.recolor_stats).toEqual({ "#407bff": 2 });
    const res = await worker.fetch(new Request(data.url), {});
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("image/svg+xml");
    expect(await res.text()).toBe(SVG.replace(/#407bff/gi, "#e91e63"));
  });

  test("without an origin, a recolored download is inline and never the original's link", async () => {
    const { data } = await tool("storyset_download", { asset_url: SVG_URL, recolor: blueToRed });
    expect(data.content).toContain("#e91e63");
    expect(data.url).toBeUndefined();
  });

  test("colors that are not in the file are named, with the ones that are", async () => {
    const { data } = await tool("storyset_recolor_svg", { source: SVG_URL, mapping: { "#ba68c8": "#000" } });
    expect(data.unmatched_colors).toEqual(["#ba68c8"]);
    expect(data.colors_in_file).toEqual(["#407bff", "#263238"]);
  });

  test("a complete match has no such note", async () => {
    const { data } = await tool("storyset_recolor_svg", { source: SVG_URL, mapping: blueToRed });
    expect(data.unmatched_colors).toBeUndefined();
  });
});

describe("failures are error results", () => {
  test.each([
    ["an invalid color", "storyset_recolor_svg", { source: SVG_URL, mapping: { "#fff": "notahex" } }, "notahex"],
    ["a foreign url", "storyset_download", { asset_url: "https://example.com/a.svg" }, "invalid_url"],
    ["a missing illustration", "storyset_get_illustration", { slug: "nope" }, "not_found"],
    ["an unusable source", "storyset_extract_palette", { source: "hello" }, "invalid_source"],
  ])("%s", async (_case, name, args, error) => {
    const { data, isError } = await tool(name, args);
    expect(isError).toBe(true);
    expect(data.error).toContain(error);
  });
});

describe("GET /f/recolor.svg", () => {
  const get = (src: string, map: string, method = "GET") =>
    worker.fetch(new Request(`${ORIGIN}/f/recolor.svg?${new URLSearchParams({ src, map })}`, { method }), {});

  test("cannot run scripts, even if the source file contains one", async () => {
    const res = await get(SVG_URL, '{"#407bff":"#000"}');
    expect(res.headers.get("Content-Security-Policy")).toContain("sandbox");
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  test("only serves Storyset files", async () => {
    expect((await get("https://example.com/a.svg", '{"#fff":"#000"}')).status).toBe(400);
    expect(requested).toEqual([]);
  });

  test.each(["", "[]", "{}", '{"#fff":"\\"><script>"}', '{"#fff":5}'])("refuses the mapping %p", async (map) => {
    const res = await get(SVG_URL, map);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBeString();
  });

  test("a missing source file is 502", async () => {
    expect((await get("https://stories.freepiklabs.com/storage/0/gone.svg", '{"#fff":"#000"}')).status).toBe(502);
  });
});

test("the worker gives the tools its own origin, so links work without configuration", async () => {
  const res = await worker.fetch(
    new Request(`${ORIGIN}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "tools/call",
        params: { name: "storyset_recolor_svg", arguments: { source: SVG_URL, mapping: { "#407bff": "#000" } } },
      }),
    }),
    {},
  );
  const body = (await res.json()) as { result: { content: { text: string }[] } };
  expect(JSON.parse(body.result.content[0]!.text).url).toStartWith(`${ORIGIN}/f/recolor.svg?`);
});
