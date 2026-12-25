/** The dashboard's data: API keys, usage, sources, logins. The caller is already known to be a manager. */
import { SERVER_NAME } from "../constants.js";
import { TOOLS } from "../frontend/catalog.js";
import { adminEmails, emailLoginReady, sessionCookie } from "./auth.js";
import { HttpError, json, store, USAGE_DAYS, type WorkerEnv } from "./env.js";
import { keyRequired } from "./metering.js";
import { listSources, testSource } from "./sources.js";
import type { KeySettings } from "./store.js";

type Body = Record<string, unknown>;

const notFound = (what: string) => new HttpError(`${what} not found`, 404);

function needsEncryption(env: WorkerEnv) {
  if (!env.ENCRYPTION_KEY) throw new HttpError("set the ENCRYPTION_KEY secret first: nothing is stored unencrypted", 503);
}

/** Settings in a request: what is absent stays as it is. */
function readKey(body: Body): Partial<KeySettings> {
  const out: Partial<KeySettings> = {};
  if (body.name !== undefined) {
    out.name = typeof body.name === "string" ? body.name.trim() : "";
    if (!out.name) throw new HttpError("name cannot be empty");
    if (out.name.length > 60) throw new HttpError("name is too long (60 characters at most)");
  }
  if (body.expiresAt !== undefined) {
    const at = body.expiresAt === null ? null : new Date(String(body.expiresAt));
    if (at && !(at.getTime() > Date.now())) throw new HttpError("the expiry date must be in the future");
    out.expiresAt = at && at.toISOString();
  }
  if (typeof body.enabled === "boolean") out.enabled = body.enabled;
  return out;
}

async function handleKeys(method: string, env: WorkerEnv, id: string, action: string, body: Body): Promise<Response> {
  const s = store(env);
  const route = `${method} ${action}`.trim();
  if (!id) {
    if (route === "GET") return json({ keys: await s.keys() });
    if (route !== "POST") throw notFound("route");
    needsEncryption(env);
    const { name, expiresAt = null } = readKey(body);
    if (!name) throw new HttpError("name is required");
    return json(await s.addKey(name, expiresAt), 201);
  }
  if (route === "PATCH") {
    const key = await s.patchKey(id, readKey(body));
    if (!key) throw notFound("API key");
    return json({ key });
  }
  if (route === "DELETE") {
    if (!(await s.deleteKey(id))) throw notFound("API key");
    return json({ ok: true });
  }
  if (!(await s.keys()).some((k) => k.id === id)) throw notFound("API key");
  if (route === "GET token") {
    const token = await s.keyToken(id);
    if (!token) throw new HttpError("this key cannot be decrypted: ENCRYPTION_KEY was changed. Regenerate it", 409);
    return json({ token });
  }
  if (route === "POST regenerate") {
    needsEncryption(env);
    return json({ token: await s.regenerateKey(id) });
  }
  throw notFound("route");
}

/** `path` starts with /api/. */
export async function handleApi(request: Request, env: WorkerEnv, path: string): Promise<Response> {
  const [, , resource, id = "", action = "", ...rest] = path.split("/");
  if (rest.length) throw notFound("route");
  const { method } = request;
  const body = method === "GET" ? {} : (((await request.json().catch(() => null)) ?? {}) as Body);

  if (resource === "keys") return handleKeys(method, env, id, action, body);
  if (resource === "sources") {
    if (method === "GET" && !id) return json({ sources: listSources(env) });
    if (method === "POST" && action === "test") return json(await testSource(env, id));
    throw notFound("route");
  }
  const cookie = sessionCookie(request) ?? "";
  switch (`${method} ${path.slice(5)}`) {
    case "GET meta":
      return json({
        name: SERVER_NAME,
        emails: adminEmails(env),
        emailLogin: emailLoginReady(env),
        keyRequired: keyRequired(env),
        tools: TOOLS.map(({ name, description }) => ({ name, description })),
      });
    case "GET usage": {
      const q = new URL(request.url).searchParams;
      const days = Math.min(Math.max(Math.trunc(Number(q.get("days"))) || 30, 1), USAGE_DAYS);
      return json(await store(env).usage(days, q.get("key") || null));
    }
    case "GET sessions": {
      const sessions = await store(env).sessions(cookie);
      return json({ sessions: sessions.map((s) => ({ ...s, subject: s.subject.replace(/^email:|^token:.*/, "") || null })) });
    }
    case "DELETE sessions":
      await store(env).endOtherSessions(cookie);
      return json({ ok: true });
  }
  throw notFound("route");
}
