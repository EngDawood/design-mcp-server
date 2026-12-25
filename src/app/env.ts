import type { ProviderEnv } from "../types.js";
import type { Store } from "./store.js";

/** Name of the server's keys, so a leaked one can be recognised. */
export const KEY_PREFIX = "design_";
/** How long usage counts are kept. */
export const USAGE_DAYS = 90;

/** Calls to a Durable Object are remote: every method answers with a promise. */
type Remote<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => infer R ? (...args: A) => Promise<Awaited<R>> : never;
};

interface EmailMessage {
  to: string;
  from: { email: string; name: string };
  subject: string;
  text: string;
  html: string;
}

/**
 * The Worker's env as the dashboard sees it: ADMIN_TOKEN, ENCRYPTION_KEY,
 * ADMIN_EMAILS, LOGIN_FROM and REQUIRE_API_KEY among the plain strings, and
 * two bindings. All of it is optional: without it the server works as before.
 */
export type WorkerEnv = ProviderEnv & {
  STORE?: { getByName(name: string): Remote<Store> };
  EMAIL?: { send(message: EmailMessage): Promise<unknown> };
};

/** The part of the execution context used here; absent in tests that call the Worker directly. */
export interface Background {
  waitUntil(work: Promise<unknown>): void;
}

export function store(env: WorkerEnv): Remote<Store> {
  if (!env.STORE) throw new HttpError("the STORE binding is missing from wrangler.jsonc", 503);
  return env.STORE.getByName("main");
}

/** The request is refused; the message is meant for whoever sent it. */
export class HttpError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Never cached: these answers can hold secrets. */
export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
