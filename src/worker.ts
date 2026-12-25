/**
 * design-mcp-server as a Cloudflare Worker: a remote MCP server over
 * Streamable HTTP, plus small REST endpoints for quick checks.
 *
 * Routes:
 *   GET  /                  Service info (JSON, incl. providers) — or the
 *                           HTML landing page for browsers (src/frontend/)
 *   GET  /health            Health check (JSON)
 *   ALL  /mcp               MCP Streamable HTTP endpoint (stateless)
 *   GET  /api/providers     Registered providers + availability (JSON)
 *   GET  /f/…               Files a provider serves itself (PROVIDER_ROUTES)
 *   GET  /providers, /tools, /playground, /docs
 *                           HTML frontend pages (src/frontend/)
 *        /dashboard/…       Login, API keys, usage, sources (src/dashboard/)
 *
 * MCP client config:
 *   { "mcpServers": { "design-mcp-server": { "url": "https://design-mcp-server.<account>.workers.dev/mcp" } } }
 *
 * All providers live behind the seam in src/types.ts; this file only
 * routes HTTP. Provider secrets come from Worker env (wrangler secret
 * put) — a provider whose keys are absent is reported as not configured,
 * never fatal.
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { SERVER_NAME, VERSION } from "./constants.js";
import { handleDashboard, withApiKeys } from "./dashboard/index.js";
import type { Background, WorkerEnv } from "./dashboard/env.js";
import { handleFrontend } from "./frontend/index.js";
import { PROVIDER_ROUTES } from "./providers/registry.js";
import { buildProviders, createDesignServer } from "./server.js";
import type { ProviderEnv } from "./types.js";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, X-API-Key, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
  });
}

function withCors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function providerSummaries(env: ProviderEnv) {
  return buildProviders(env).map((p) => ({
    name: p.name,
    available: p.available,
    ...(p.description ? { description: p.description } : {}),
    ...(p.note ? { note: p.note } : {}),
  }));
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx?: Background): Promise<Response> {
    // First, and outside the CORS handling below: other sites have no business there.
    const dashboard = handleDashboard(request, env, ctx);
    if (dashboard) return dashboard;

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // HTML frontend (src/frontend/): returns null for every non-frontend
    // path — and for "/" when the client asks for JSON — so the JSON and
    // MCP routing below keeps its exact behavior.
    const frontend = handleFrontend(
      path,
      env,
      url.origin,
      request.headers.get("Accept") ?? "",
    );
    if (frontend) return withCors(frontend);

    if (path === "/" || path === "/health") {
      return json({
        ok: true,
        name: SERVER_NAME,
        version: VERSION,
        description:
          "Multi-provider design-asset MCP server: icons, illustrations, photos and more behind one provider seam.",
        mcp_endpoint: `${url.origin}/mcp`,
        providers: providerSummaries(env),
        rest: {
          providers: `${url.origin}/api/providers`,
        },
      });
    }

    if (path === "/mcp") {
      const response = await withApiKeys(request, env, ctx, async (allowed) => {
        // Tools that link to files served here need to know where "here" is.
        const { STORE, EMAIL, ...vars } = env;
        const server = createDesignServer({ ...vars, PUBLIC_ORIGIN: env.PUBLIC_ORIGIN || url.origin });
        const transport = new WebStandardStreamableHTTPServerTransport({
          sessionIdGenerator: undefined, // stateless
          enableJsonResponse: true,
        });
        await server.connect(transport);
        return transport.handleRequest(allowed);
      });
      return withCors(response);
    }

    if (path === "/api/providers") {
      return json({ providers: providerSummaries(env) });
    }

    const providerRoute = PROVIDER_ROUTES[path];
    if (providerRoute && (request.method === "GET" || request.method === "HEAD")) {
      return withCors(await providerRoute(url));
    }

    return json({ error: "Not found", routes: ["/", "/health", "/mcp", "/api/providers"] }, 404);
  },
};
