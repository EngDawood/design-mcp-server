/**
 * Live check: does the deployed server still get real answers from its
 * sources? The unit tests cannot tell — they never touch the network, and
 * the sources change without notice.
 *
 *   bun scripts/live-check.ts [origin]
 *
 * Set DESIGN_MCP_API_KEY to a key from the dashboard once the server requires
 * one; its calls then also show up there under that key.
 *
 * Exits 1 when something that should work does not. Sources known to refuse
 * requests at times are reported but do not fail the run. Needs no install:
 * it only speaks HTTP to the server.
 */
import { appendFileSync } from "node:fs";

const ORIGIN = (process.argv[2] || "https://design-mcp-server.dawod.workers.dev").replace(/\/+$/, "");
const API_KEY = process.env.DESIGN_MCP_API_KEY;
const RETRY_AFTER_MS = 5_000;

interface Check {
  name: string;
  /** Why a failure is expected at times; without it, a failure fails the run. */
  unreliable?: string;
  run(): Promise<string>;
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url.slice(0, 100)}`);
  return res;
}

/** The first text of a tool result; an error result throws. */
async function tool(name: string, args: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${ORIGIN}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(40_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from /mcp`);
  const { result, error } = (await res.json()) as {
    result?: { isError?: boolean; content: { text: string }[] };
    error?: { message: string };
  };
  const text = result?.content[0]?.text ?? "";
  if (!result || result.isError) throw new Error(error?.message ?? text);
  return text;
}

/** Search, and return the first id this provider answered with. */
async function searchId(toolName: string, provider: string, query: string): Promise<string> {
  let text: string;
  try {
    text = await tool(toolName, { query, limit: 1 });
  } catch (e) {
    text = String(e instanceof Error ? e.message : e);
  }
  const id = new RegExp(`^\\s*ID: (${provider}:.+)$`, "m").exec(text)?.[1];
  if (id) return id;
  throw new Error(new RegExp(`Provider "${provider}" failed: .*`).exec(text)?.[0] ?? `no ${provider} result for "${query}"`);
}

/** Look an asset up and open every link that comes back, as a user would. */
async function openAsset(id: string): Promise<void> {
  const links = [...(await tool("get_asset", { id })).matchAll(/^(?:URL|Preview|Download): (\S+)$/gm)].map((m) => m[1]!);
  if (links.length === 0) throw new Error(`get_asset gave no links for ${id}`);
  await Promise.all([...new Set(links)].map(get));
}

async function searchAndOpen(toolName: string, provider: string, query: string): Promise<string> {
  const id = await searchId(toolName, provider, query);
  await openAsset(id);
  return id;
}

async function searchAndGetSvg(toolName: string, provider: string, query: string): Promise<string> {
  const id = await searchId(toolName, provider, query);
  await openAsset(id);
  if (!(await tool("get_svg", { id })).startsWith("<svg")) throw new Error(`get_svg gave no markup for ${id}`);
  return id;
}

async function recolorStoryset(): Promise<string> {
  const { assets } = JSON.parse(await tool("storyset_search", { query: "team", limit: 1 }));
  const asset = assets[0];
  if (!asset) throw new Error('no storyset result for "team"');
  if (!(await tool("get_asset", { id: asset.id })).includes(asset.url)) {
    throw new Error(`get_asset returned another file than search for ${asset.id}`);
  }
  const { palette } = JSON.parse(await tool("storyset_extract_palette", { source: asset.url, top: 1 }));
  const mapping = { [palette[0].color]: "#012345" };
  const { url } = JSON.parse(await tool("storyset_recolor_svg", { source: asset.url, mapping }));
  if (!(await (await get(url)).text()).includes("#012345")) throw new Error(`the recolor link is not recolored: ${url}`);
  return asset.id;
}

const CHECKS: Check[] = [
  { name: "website", run: async () => `${(await (await get(`${ORIGIN}/tools`)).text()).length} characters` },
  { name: "iconify", run: () => searchAndGetSvg("search_icons", "iconify", "home") },
  { name: "openmoji", run: () => searchAndGetSvg("search_emoji", "openmoji", "rocket") },
  { name: "storyset", run: recolorStoryset },
  {
    name: "wikimedia lookup",
    run: async () => /^License: .*/m.exec(await tool("get_asset", { id: "wikimedia:File:Arrow.svg" }))?.[0] ?? "found",
  },
  {
    name: "wikimedia search",
    unreliable: "Commons search is often too busy",
    run: () => searchId("search_vectors", "wikimedia", "bicycle"),
  },
];

/** By provider name, and run only where the deployment has that provider ready. */
const WHEN_READY: Check[] = [
  { name: "flaticon", run: () => searchId("search_icons", "flaticon", "home") },
  { name: "pexels", run: () => searchAndOpen("search_stock_photos", "pexels", "mountain") },
  { name: "unsplash", run: () => searchAndOpen("search_stock_photos", "unsplash", "mountain") },
  { name: "pixabay", run: () => searchAndOpen("search_stock_photos", "pixabay", "mountain") },
  { name: "logo-dev", run: () => searchAndOpen("search_logos", "logo-dev", "stripe.com") },
  { name: "svgrepo", unreliable: "no official API", run: () => searchId("search_vectors", "svgrepo", "bicycle") },
  { name: "flaticon-web", unreliable: "blocks bots", run: () => searchId("search_icons", "flaticon-web", "home") },
];

/** Once more after a pause, so a single hiccup does not raise an alarm. */
async function runCheck({ name, unreliable, run }: Check) {
  let problem = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    try {
      return { name, status: "ok", detail: await run() };
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  return { name, status: unreliable ? "warning" : "FAILED", detail: unreliable ? `${problem} (${unreliable})` : problem };
}

const { providers } = (await (await get(`${ORIGIN}/api/providers`)).json()) as {
  providers: { name: string; available: boolean }[];
};
const ready = new Set(providers.filter((p) => p.available).map((p) => p.name));

const results = await Promise.all([...CHECKS, ...WHEN_READY.filter((c) => ready.has(c.name))].map(runCheck));

const oneLine = (text: string) => text.replace(/\s+/g, " ").replace(/\|/g, "\\|").slice(0, 200);
const report = [
  `Live check of ${ORIGIN}`,
  "",
  "| Check | Status | Detail |",
  "|---|---|---|",
  ...results.map((r) => `| ${r.name} | ${r.status} | ${oneLine(r.detail)} |`),
].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
process.exit(results.some((r) => r.status === "FAILED") ? 1 : 0);
