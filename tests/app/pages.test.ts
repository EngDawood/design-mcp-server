/** The pages of the site. Seam: the Worker's fetch, as a browser or an API client calls it. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, test } from "bun:test";
import { TOOLS } from "../../src/app/catalog.js";
import { createDesignServer } from "../../src/server.js";
import worker from "../../src/worker.js";

const ORIGIN = "https://design-mcp-server.example.workers.dev";
const BROWSER_ACCEPT = "text/html,application/xhtml+xml";

const get = (path: string, env = {}, accept = BROWSER_ACCEPT) =>
  worker.fetch(new Request(ORIGIN + path, { headers: { Accept: accept } }), env);
const html = async (path: string, env = {}) => (await get(path, env)).text();
const sidebar = (page: string) => page.match(/<nav aria-label="Main">(.*?)<\/nav>/s)?.[1] ?? "";

/** The pages with the menu; the landing page has a frame of its own. */
const PAGES = ["/dashboard", "/playground", "/docs", "/docs/providers", "/docs/tools"];

describe("every page", () => {
  for (const path of ["/", ...PAGES]) {
    test(`${path} is HTML, locked down to its own files`, async () => {
      const res = await get(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toContain("text/html");
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
      const csp = res.headers.get("Content-Security-Policy");
      expect(csp).toContain("default-src 'none'");
      expect(csp).toContain("script-src 'self';");
      expect(csp).toContain("frame-ancestors 'none'");

      const page = await res.text();
      expect(page).toContain('href="/app/styles.css"');
      // The policy above blocks inline scripts and styles, so there may be none.
      expect(page).not.toMatch(/<script>|<style|\sstyle=|\son\w+=/);
    });
  }

  for (const path of PAGES) {
    test(`${path} has the whole menu`, async () => {
      const menu = sidebar(await html(path));
      for (const link of ["/dashboard#/usage", "/dashboard#/keys", "/dashboard#/sources", "/dashboard#/connect", "/dashboard#/settings", "/docs", "/docs/providers", "/docs/tools", "/playground"]) {
        expect(menu).toContain(`href="${link}"`);
      }
    });
  }

  for (const path of PAGES.slice(1)) { // the browser marks the dashboard's pages
    test(`${path} is marked in the menu, and nothing else is`, async () => {
      const menu = sidebar(await html(path));
      expect(menu.match(/aria-current/g)).toHaveLength(1);
      expect(menu).toContain(`href="${path}" aria-current="page"`);
    });
  }

  test("only the playground may reach another site, and only Iconify", async () => {
    for (const path of ["/", ...PAGES]) {
      const csp = (await get(path)).headers.get("Content-Security-Policy")!;
      const hosts = [...new Set(csp.match(/https?:[^\s;]+/g) ?? [])];
      expect(hosts).toEqual(path === "/playground" ? ["https://api.iconify.design"] : []);
    }
  });
});

describe("/", () => {
  test("is the landing page in a browser, and leads to the rest", async () => {
    const res = await get("/");
    // The same address also answers JSON.
    expect(res.headers.get("Vary")).toBe("Accept");
    const page = await res.text();
    for (const link of ["/docs", "/playground", "/dashboard"]) expect(page).toContain(`href="${link}"`);
    expect(page).toContain(`${ORIGIN}/mcp`);
    expect(page).toContain(`claude mcp add --transport http design-mcp-server ${ORIGIN}/mcp`);
  });

  test("says which kinds of asset this deployment can find", async () => {
    const status = (page: string, kind: string) => page.match(new RegExp(`data-kind="${kind}" data-ready="(\\w+)"`))?.[1];
    const bare = await html("/");
    expect(["icon", "vector", "emoji", "illustration", "stock-photo", "logo"].map((k) => [k, status(bare, k)])).toEqual([
      ["icon", "true"], ["vector", "true"], ["emoji", "true"], ["illustration", "true"], ["stock-photo", "false"], ["logo", "false"],
    ]);
    expect(status(await html("/", { PEXELS_API_KEY: "test-key" }), "stock-photo")).toBe("true");
  });

  test("loops the libraries it searches: read out once, and only what is ready here", async () => {
    const strip = (page: string) => page.match(/<div class="strip"[^>]*>(.*?)<\/div>/s)?.[1] ?? "";
    const names = (list: string) => [...list.matchAll(/<\/svg>([^<]+)<\/li>/g)].map((m) => m[1]);
    const [read, copy, ...more] = strip(await html("/")).match(/<ul.*?<\/ul>/gs) ?? [];
    expect(more).toEqual([]);
    expect(names(read!)).toEqual(expect.arrayContaining(["Lucide", "Tabler Icons", "Wikimedia Commons"]));
    expect(names(copy!)).toEqual(names(read!));
    expect([read!.includes("aria-hidden=\"true\"><li"), copy!.includes("aria-hidden=\"true\"><li")]).toEqual([false, true]);
    expect(names(read!)).not.toContain("Pexels");
    expect(names(strip(await html("/", { PEXELS_API_KEY: "test-key" })))).toContain("Pexels");
  });

  test("asks for a key only where one is required", async () => {
    expect(await html("/")).not.toContain("needs an API key");
    expect(await html("/", { REQUIRE_API_KEY: "true" })).toContain("needs an API key");
  });

  test("is still the service info for a client that asks for JSON", async () => {
    const res = await get("/", {}, "application/json");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("application/json");
    expect(((await res.json()) as { mcp_endpoint?: string }).mcp_endpoint).toBe(`${ORIGIN}/mcp`);
  });
});

describe("/dashboard", () => {
  test("is the page that draws the dashboard", async () => {
    expect(await html("/dashboard")).toContain('src="/app/js/main.js"');
    expect((await get("/dashboard/")).status).toBe(200);
  });
});

describe("other addresses", () => {
  for (const [from, to] of [["/providers", "/docs/providers"], ["/tools", "/docs/tools"], ["/app", "/dashboard"], ["/app/", "/dashboard"]]) {
    test(`${from} redirects to ${to}`, async () => {
      const res = await get(from!);
      expect(res.status).toBe(301);
      expect(res.headers.get("Location")).toBe(to!);
    });
  }

  test("/health and /api/providers still answer JSON", async () => {
    expect(((await (await get("/health")).json()) as { ok?: boolean }).ok).toBe(true);
    expect((await (await get("/api/providers")).json()) as object).toHaveProperty("providers");
  });

  test("/mcp and unknown paths are not taken by the pages", async () => {
    expect((await get("/mcp")).headers.get("Content-Type") ?? "").not.toContain("text/html");
    expect((await get("/no-such-page")).status).toBe(404);
    expect((await get("/docs/no-such-page")).status).toBe(404);
  });
});

describe("providers page", () => {
  test("lists every registered provider", async () => {
    const page = await html("/docs/providers");
    for (const name of [
      "iconify", "svgrepo", "openmoji", "wikimedia", "storyset",
      "flaticon", "pexels", "unsplash", "pixabay", "logo-dev",
    ]) {
      expect(page).toContain(name);
    }
  });

  test("availability follows env: flaticon is Not configured without a key, Ready with one", async () => {
    const noKey = await html("/docs/providers");
    expect(noKey).toContain("Not configured");
    expect(noKey).toContain("4 of 11 providers are ready");
    expect(await html("/docs/providers", { FLATICON_API_KEY: "test-key" })).toContain("5 of 11 providers are ready");
  });

  test("seam metadata shows: svgrepo carries its experimental note", async () => {
    expect(await html("/docs/providers")).toContain("Experimental: SVG Repo exposes no official API");
  });
});

describe("tools page", () => {
  test("shows every tool with its real parameters", async () => {
    const page = await html("/docs/tools");
    for (const name of [
      "search_icons", "search_vectors", "search_stock_photos", "search_emoji",
      "search_logos", "suggest_asset", "get_asset", "get_svg", "list_providers",
      "storyset_search", "storyset_get_illustration", "storyset_download",
      "storyset_extract_palette", "storyset_recolor_svg",
    ]) {
      expect(page).toContain(name);
    }
    expect(page).toContain("preferred_type");
    expect(page).toContain("asset_url");
  });

  test("catalog names match the live MCP server's tool list exactly", async () => {
    const server = createDesignServer({});
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    const client = new Client({ name: "pages-test", version: "0.0.0" });
    await client.connect(clientTransport);
    const { tools } = await client.listTools();
    expect(TOOLS.map((t) => t.name).sort()).toEqual(tools.map((t) => t.name).sort());
    await client.close();
  });
});

describe("playground page", () => {
  test("searches the public Iconify endpoint and copies real get_asset ids", async () => {
    const page = await html("/playground");
    expect(page).toContain('src="/app/js/playground.js"');
    // The id format get_asset takes: iconify:<prefix>:<name>.
    expect(page).toContain("iconify:mdi:home");
    const script = await Bun.file(`${import.meta.dir}/../../src/app/public/js/playground.js`).text();
    expect(script).toContain("https://api.iconify.design");
    expect(script).toContain("encodeURIComponent");
    // No HTML injection of results or the query.
    expect(script).not.toContain("innerHTML");
  });
});

describe("docs page", () => {
  test("has the connect guide and the secret list from src/config.ts", async () => {
    const page = await html("/docs");
    for (const envName of [
      "FLATICON_API_KEY", "PEXELS_API_KEY", "UNSPLASH_ACCESS_KEY",
      "PIXABAY_API_KEY", "LOGO_DEV_TOKEN",
    ]) {
      expect(page).toContain(`wrangler secret put ${envName}`);
    }
    expect(page).toContain(`${ORIGIN}/mcp`);
    expect(page).toContain(".cursor/mcp.json");
    expect(page).toContain("Acknowledgements");
    expect(page).toContain("THIRD_PARTY.md");
  });
});
