/**
 * Runs the bundled Worker, Durable Object included, in Miniflare. Tests speak
 * HTTP to it, as browsers and MCP clients do. Nothing reaches the network:
 * the sources and the mail binding are answered here.
 */
import { convertV4MiniflareOptions, Miniflare, Response as MfResponse } from "miniflare";

export const ADMIN = "admin-token-for-the-tests-0123456789";

/** The Worker as one module, bundled once per test run. */
let bundled: Promise<string> | undefined;
const bundle = () =>
  (bundled ??= Bun.build({
    entrypoints: [`${import.meta.dir}/../../src/entry.ts`],
    external: ["cloudflare:workers", "node:*"],
    target: "browser",
    conditions: ["workerd", "worker"],
  }).then(async ({ outputs }) => outputs[0]!.text()));

const mailWorker = `import { WorkerEntrypoint } from "cloudflare:workers";
  export default class extends WorkerEntrypoint {
    async send(m) { await fetch("https://mail.test/", { method: "POST", body: JSON.stringify(m) }); }
  }`;

export interface Options {
  bindings?: Record<string, string>;
  /** Keeps the stored data in this directory, to restart the Worker on it. */
  persist?: string;
}

export async function startWorker({ bindings, persist }: Options = {}) {
  const mails: { to: string; subject: string; text: string }[] = [];
  const state = {
    /** Every source: by default Iconify finds one icon and the rest are down. */
    upstream: (url: URL): { status?: number; body: unknown } =>
      url.pathname === "/search"
        ? { body: { icons: ["mdi:home"], total: 1, collections: { mdi: { name: "MDI", license: { title: "MIT" } } } } }
        : { status: 503, body: "down" },
  };
  const outboundService = async (req: { url: string; json(): Promise<unknown> }) => {
    const url = new URL(req.url);
    if (url.hostname === "mail.test") {
      mails.push((await req.json()) as (typeof mails)[number]);
      return new MfResponse();
    }
    const { status = 200, body } = state.upstream(url);
    return new MfResponse(typeof body === "string" ? body : JSON.stringify(body), { status });
  };
  const compatibilityDate = "2025-11-01";
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: "worker",
          modules: [{ type: "ESModule", path: "entry.js", contents: await bundle() }],
          modulesRoot: ".",
          compatibilityDate,
          compatibilityFlags: ["nodejs_compat"],
          bindings: {
            ADMIN_TOKEN: ADMIN,
            ENCRYPTION_KEY: "test-key",
            ADMIN_EMAILS: "Boss@Example.com, second@example.com",
            LOGIN_FROM: "login@example.com",
            ...bindings,
          },
          durableObjects: { STORE: { className: "Store", useSQLite: true } },
          serviceBindings: { EMAIL: "mail" },
          outboundService,
        },
        { name: "mail", modules: true, compatibilityDate, script: mailWorker, outboundService },
      ],
      ...(persist ? { resourcePersistencePath: persist } : {}),
    } as never),
  );
  const origin = (await mf.ready).origin;

  /** One request; `headers` replace the admin token when they name authorization. */
  const request = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(origin + path, {
      method,
      headers: { authorization: `Bearer ${ADMIN}`, "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      // not JSON
    }
    return { status: res.status, headers: res.headers, text, json };
  };

  /** One MCP tool call; without a token it is a client that sends none. */
  const call = (name: string, args: unknown = {}, token?: string, path = "/mcp") =>
    request(
      "POST",
      path,
      { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
      { authorization: token ? `Bearer ${token}` : "", accept: "application/json, text/event-stream" },
    );

  const addKey = async (settings: object): Promise<{ id: string; token: string }> => {
    const { key, token } = (await request("POST", "/dashboard/api/keys", settings)).json;
    return { id: key.id, token };
  };

  /** Usage is written after the answer is sent, so it is asked for until it arrives. */
  const usage = async (expected: number, query = "") => {
    for (let i = 0; ; i++) {
      const u = (await request("GET", `/dashboard/api/usage?days=7${query}`)).json;
      const total = u.days.reduce((n: number, d: { ok: number; errors: number }) => n + d.ok + d.errors, 0);
      if (total >= expected || i === 100) return u;
      await Bun.sleep(20);
    }
  };

  return { origin, mails, state, request, call, addKey, usage, stop: () => mf.dispose() };
}

export type TestWorker = Awaited<ReturnType<typeof startWorker>>;
