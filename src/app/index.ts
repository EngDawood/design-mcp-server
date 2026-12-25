/**
 * The web app: the landing page, the dashboard (login, API keys, usage, the state of the
 * sources), the docs and the playground, behind two functions that
 * src/worker.ts calls.
 *
 *   handleApp(request, env, ctx) -> Promise<Response> | null
 *   withApiKeys(request, env, ctx, serve) -> Promise<Response>
 *
 * Every page is made here (./pages in the frame of ./shell.ts). Their scripts
 * and styles are the static files in ./public, which Cloudflare serves under
 * /app/ before this code runs (`assets` in wrangler.jsonc). The dashboard's
 * data is one SQLite Durable Object (./store.ts), behind /app/auth and
 * /app/api. No provider is known here: the pages go through the Provider seam
 * like every other caller.
 *
 * The dashboard is adapted from the owner's mcp-dashboard template, without
 * its connected accounts and read-only keys: this server has no accounts, and
 * all of its tools only read.
 */
import { handleApi } from "./api.js";
import { handleAuth, isManager } from "./auth.js";
import { type Background, errorMessage, HttpError, json, type WorkerEnv } from "./env.js";
import { keyRequired } from "./metering.js";
import { dashboardPage } from "./pages/dashboard.js";
import { docsPage } from "./pages/docs.js";
import { landingPage } from "./pages/landing.js";
import { playgroundPage } from "./pages/playground.js";
import { providersPage } from "./pages/providers.js";
import { toolsPage } from "./pages/tools.js";
import { movedTo, pageResponse } from "./shell.js";

export { withApiKeys } from "./metering.js";

/** "/" has two answers: the service info of src/worker.ts is for clients that want JSON and not HTML. */
function wantsJson(request: Request): boolean {
  const accept = request.headers.get("Accept") ?? "";
  return accept.includes("application/json") && !accept.includes("text/html");
}

function servePage(request: Request, env: WorkerEnv, path: string, origin: string): Response | null {
  switch (path) {
    case "":
      return wantsJson(request) ? null : pageResponse(landingPage(env, origin, keyRequired(env)));
    case "/dashboard":
      return pageResponse(dashboardPage());
    case "/docs":
      return pageResponse(docsPage(origin));
    case "/docs/providers":
      return pageResponse(providersPage(env));
    case "/docs/tools":
      return pageResponse(toolsPage());
    case "/playground":
      return pageResponse(playgroundPage());
    // The addresses of these two before they moved under the docs.
    case "/providers":
      return movedTo("/docs/providers");
    case "/tools":
      return movedTo("/docs/tools");
    case "/app":
      return movedTo("/dashboard");
    default:
      return null;
  }
}

async function serveData(request: Request, env: WorkerEnv, ctx: Background | undefined, path: string): Promise<Response> {
  if (path.startsWith("/auth/")) return handleAuth(request, env, ctx, path);
  if (path.startsWith("/api/")) {
    if (!(await isManager(request, env))) throw new HttpError("unauthorized", 401);
    return handleApi(request, env, path);
  }
  throw new HttpError("not found", 404);
}

/** Null for every request that is not the app's. Its answers never carry CORS headers. */
export function handleApp(request: Request, env: WorkerEnv, ctx?: Background): Promise<Response> | null {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  if (path.startsWith("/app/")) {
    return serveData(request, env, ctx, path.slice("/app".length)).catch((e) => {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error("app:", e);
      return json({ error: errorMessage(e) }, 500);
    });
  }
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const page = servePage(request, env, path, url.origin);
  return page && Promise.resolve(page);
}
