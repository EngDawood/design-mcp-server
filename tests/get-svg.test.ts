import { describe, expect, test } from "bun:test";
import { registerGetSvgTool } from "../src/tools/get-svg.js";
import type { Asset, Provider } from "../src/types.js";
import { asset, connectTools, failingProvider, fakeFetch, stubProvider } from "./helpers.js";

const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="currentColor" d="M0 0"/></svg>`;

async function getSvg(file: string | Response, args: Record<string, unknown> = {}, overrides: Partial<Asset> = {}) {
  const provider = stubProvider("stub", () => [], {
    getById: async (id) => (id === "stub:gone" ? null : { ...asset(id), ...overrides }),
  });
  const { fetchFn, calls } = fakeFetch(() => (typeof file === "string" ? new Response(file) : file));
  return { ...(await run([provider], { id: "stub:a", ...args }, fetchFn)), calls };
}

async function run(providers: Provider[], args: Record<string, unknown>, fetchFn = fakeFetch(() => ICON).fetchFn) {
  const client = await connectTools((server) => registerGetSvgTool(server, providers, { fetchFn }));
  const result = await client.callTool({ name: "get_svg", arguments: args });
  const texts = (result.content as { text: string }[]).map((c) => c.text);
  return { svg: texts[0]!, credit: texts[1], isError: result.isError === true };
}

describe("get_svg", () => {
  test("returns the markup alone, and the license separately", async () => {
    const { svg, credit, isError } = await getSvg(ICON, {}, {
      author: "Ann", license: "cc-by", licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    });
    expect(isError).toBe(false);
    expect(svg).toBe(ICON);
    expect(credit).toContain("cc-by (https://creativecommons.org/licenses/by/4.0/)");
    expect(credit).toContain("Ann");
  });

  test("downloads the asset's file, preferring its download link", async () => {
    const { calls } = await getSvg(ICON, {}, { downloadUrl: "https://example.com/file.svg" });
    expect(calls.map((c) => c.url.href)).toEqual(["https://example.com/file.svg"]);
  });

  test("drops what cannot be pasted into HTML: declaration, doctype, comments", async () => {
    const file = `<?xml version="1.0"?>\n<!-- Made with <svg> tool -->\n<!DOCTYPE svg PUBLIC "x" "y">\n${ICON}\n`;
    expect((await getSvg(file)).svg).toBe(ICON);
  });

  test("color fills in currentColor", async () => {
    expect((await getSvg(ICON, { color: "#E91E63" })).svg).toBe(ICON.replace("currentColor", "#e91e63"));
    expect((await getSvg(ICON, { color: "#abc" })).svg).toContain('fill="#aabbcc"');
  });

  test("says so when the color had nothing to apply to", async () => {
    const fixed = ICON.replace("currentColor", "#123456");
    const { svg, credit, isError } = await getSvg(fixed, { color: "#e91e63" });
    expect(isError).toBe(false);
    expect(svg).toBe(fixed);
    expect(credit).toContain("fixed colors");
  });

  test("an invalid color is refused", async () => {
    expect((await getSvg(ICON, { color: 'red" onload="x' })).isError).toBe(true);
  });

  test.each([
    ["a script", `<svg><script>alert(1)</script></svg>`],
    ["an event handler", `<svg onload="alert(1)"></svg>`],
    ["an event handler after a slash", `<svg/onload=alert(1)></svg>`],
    ["a javascript link", `<svg><a href="javascript:alert(1)"/></svg>`],
    ["embedded html", `<svg><foreignObject><iframe src="x"/></foreignObject></svg>`],
  ])("refuses a file with %s, since it would run where it is pasted", async (_case, file) => {
    const { svg, isError } = await getSvg(file);
    expect(isError).toBe(true);
    expect(svg).toContain("can run code");
    expect(svg).not.toContain("alert");
  });

  test("a file that only mentions code in its text is fine", async () => {
    const logo = `<svg><title>JavaScript logo, on = off</title><path d="M0 0"/></svg>`;
    expect((await getSvg(logo)).svg).toBe(logo);
  });

  test("a file too large for a tool result is an error with the link", async () => {
    const { svg, isError } = await getSvg(`<svg>${"<g/>".repeat(30_000)}</svg>`);
    expect(isError).toBe(true);
    expect(svg).toContain("too large");
    expect(svg).toContain("https://example.com/stub:a");
    expect(svg.length).toBeLessThan(400);
  });

  test("a file with entities is refused rather than returned broken", async () => {
    const { isError } = await getSvg(`<!DOCTYPE svg [<!ENTITY ns "http://x">]><svg xmlns="&ns;"/>`);
    expect(isError).toBe(true);
  });

  test("an asset that is not an SVG is an error with its link", async () => {
    const { svg, isError, calls } = await getSvg(ICON, {}, { format: "png" });
    expect(isError).toBe(true);
    expect(svg).toContain("png");
    expect(svg).toContain("https://example.com/stub:a");
    expect(calls).toEqual([]);
  });

  test("a failed download, and a page instead of a file, are errors", async () => {
    const failed = await getSvg(new Response("no", { status: 403 }));
    expect(failed.isError).toBe(true);
    expect(failed.svg).toContain("403");
    expect((await getSvg("<html><body>Blocked</body></html>")).isError).toBe(true);
  });

  test("unknown ids, missing assets and failing providers are errors", async () => {
    expect((await getSvg(ICON, { id: "stub:gone" })).svg).toBe("Asset not found: stub:gone");
    expect((await getSvg(ICON, { id: "nope:1" })).isError).toBe(true);
    const failing = { ...failingProvider("bad", ""), getById: async () => { throw new Error("boom"); } };
    expect((await run([failing], { id: "bad:1" })).svg).toBe('Provider "bad" failed: boom');
  });
});
