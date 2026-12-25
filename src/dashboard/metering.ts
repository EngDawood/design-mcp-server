/** API keys on /mcp: who may call, and one count per tool call. */
import { TOOLS } from "../frontend/catalog.js";
import { headerToken, isAdminToken } from "./auth.js";
import { type Background, json, KEY_PREFIX, store, type WorkerEnv } from "./env.js";
import type { UsageEvent } from "./store.js";

/** Only these are counted: a caller can send any name, and each would take a row. */
const TOOL_NAMES = new Set(TOOLS.map((t) => t.name));

/** Anything but an explicit "no" closes the server, so a typo never leaves it open. */
export const keyRequired = (env: WorkerEnv) => !["", "false", "0"].includes((env.REQUIRE_API_KEY ?? "").trim().toLowerCase());

/**
 * Whose call this is: a key's id, "admin", "anonymous", or null to refuse.
 *
 * A key of ours that no longer works is refused even while the server is
 * open: its owner disabled it and expects that to show. Any other token is
 * none of our business and counts as no key. ?token= is for clients that
 * cannot send headers; URLs end up in logs, so only an API key works there.
 */
async function identify(request: Request, env: WorkerEnv): Promise<string | null> {
  const header = headerToken(request);
  const token = header ?? new URL(request.url).searchParams.get("token");
  if (token?.startsWith(KEY_PREFIX)) return store(env).findKey(token);
  if (header && (await isAdminToken(header, env))) return "admin";
  return keyRequired(env) ? null : "anonymous";
}

interface RpcMessage {
  id?: unknown;
  method?: string;
  params?: { name?: string };
  error?: unknown;
  result?: { isError?: boolean };
}

async function messages(body: Request | Response): Promise<RpcMessage[]> {
  const data = await body.json().catch(() => null);
  return (Array.isArray(data) ? data : [data]).filter((m) => m && typeof m === "object");
}

/** The tool calls of a request, matched by id with their results. */
async function countCalls(request: Request, response: Response, keyId: string): Promise<UsageEvent[]> {
  const calls = (await messages(request)).filter((m) => m.method === "tools/call" && TOOL_NAMES.has(m.params?.name ?? ""));
  if (!calls.length) return [];
  const results = new Map((await messages(response)).map((m) => [m.id, m.result]));
  return calls.map((c) => {
    const result = results.get(c.id);
    return { keyId, tool: c.params!.name!, ok: Boolean(result) && !result!.isError };
  });
}

/** Lets `serve` answer when the caller may use the server, and counts its tool calls afterwards. */
export async function withApiKeys(
  request: Request,
  env: WorkerEnv,
  ctx: Background | undefined,
  serve: (request: Request) => Promise<Response>,
): Promise<Response> {
  let keyId: string | null;
  try {
    keyId = await identify(request, env);
  } catch (e) {
    console.error("API key not checked:", e);
    return json({ error: "API keys cannot be checked right now; try again" }, 503);
  }
  if (!keyId) {
    return json({ error: "send a working API key from the dashboard as Authorization: Bearer <key>" }, 401, { "www-authenticate": "Bearer" });
  }
  if (!env.STORE || request.method !== "POST") return serve(request);

  const copy = request.clone() as Request;
  const response = await serve(request);
  // After the answer, and never in its way: a lost count is not a failed call.
  const counted = countCalls(copy, response.clone() as Response, keyId)
    .then((events) => (events.length ? store(env).record(events) : undefined))
    .catch((e) => console.error("usage not recorded:", e));
  ctx?.waitUntil(counted);
  return response;
}
