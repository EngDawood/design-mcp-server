/**
 * The dashboard module: login, API keys, usage and the state of the sources,
 * behind two functions that src/worker.ts calls.
 *
 *   handleDashboard(request, env, ctx) -> Promise<Response> | null
 *   withApiKeys(request, env, ctx, serve) -> Promise<Response>
 *
 * Its page is the static files in ./app, which Cloudflare serves under
 * /dashboard/ before this code runs (`assets` in wrangler.jsonc). Its data is
 * one SQLite Durable Object (./store.ts). No provider is known here: the
 * Sources page goes through the Provider seam like every other caller.
 *
 * Adapted from the owner's mcp-dashboard template, without its connected
 * accounts and read-only keys: this server has no accounts, and all of its
 * tools only read.
 */
import { handleApi } from "./api.js";
import { handleAuth, isManager } from "./auth.js";
import { type Background, errorMessage, HttpError, json, type WorkerEnv } from "./env.js";

export { withApiKeys } from "./metering.js";

const ROOT = "/dashboard";

async function route(request: Request, env: WorkerEnv, ctx: Background | undefined, path: string): Promise<Response> {
  if (path.startsWith("/auth/")) return handleAuth(request, env, ctx, path);
  if (path.startsWith("/api/")) {
    if (!(await isManager(request, env))) throw new HttpError("unauthorized", 401);
    return handleApi(request, env, path);
  }
  throw new HttpError("not found", 404);
}

/** Null for every path outside /dashboard. Its answers never carry CORS headers. */
export function handleDashboard(request: Request, env: WorkerEnv, ctx?: Background): Promise<Response> | null {
  const { pathname } = new URL(request.url);
  if (pathname !== ROOT && !pathname.startsWith(`${ROOT}/`)) return null;
  return route(request, env, ctx, pathname.slice(ROOT.length).replace(/\/$/, "")).catch((e) => {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error("dashboard:", e);
    return json({ error: errorMessage(e) }, 500);
  });
}
